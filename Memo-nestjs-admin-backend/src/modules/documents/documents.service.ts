import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'crypto';
import { DocumentRepository, FiltreVisibilite } from './repositories/document.repository';
import { StockageDocumentsService } from './services/stockage-documents.service';
import {
  FichierTeleverse,
  titreDepuisNom,
  verifierFichier,
} from './services/fichier.validation';
import { DocumentEntity } from './entities/document.entity';
import { DocumentVersion } from './entities/document-version.entity';
import {
  StatutPublication,
  StatutTraitement,
  etatAffiche,
} from './entities/statuts-document.enum';
import {
  DeposerDocumentDto,
  ModifierDocumentDto,
  NouvelleVersionDto,
} from './dto/deposer-document.dto';
import { QueryDocumentDto } from './dto/query-document.dto';
import {
  DocumentResponseDto,
  PaginatedDocumentsResponseDto,
  StatistiquesDocumentsDto,
  UrlSigneeDto,
  VersionResponseDto,
} from './dto/document-response.dto';
import { AccesService } from '../affectations';
import { EspacesDocumentairesService, ResumeEspace } from '../espaces-documentaires';
import { PerimetreAppelant, ecolesVisibles } from '../../shared/acces/perimetre';
import { Permission, PERMISSIONS_ADMINISTRATION } from '../../shared/enums/permission.enum';
import { EVENEMENTS, EvenementDocument } from '../../shared/events/noms-evenements';

const MESSAGE_INTROUVABLE = 'Document introuvable';
/** Durée de vie des URL signées : courte, car une URL émise reste valable même si le droit est retiré. */
const DUREE_URL_SIGNEE_SECONDES = 300;
const STATUTS_NON_TRAITES = [
  StatutTraitement.EN_ATTENTE,
  StatutTraitement.ERREUR,
  StatutTraitement.ERREUR_DEFINITIVE,
];

/**
 * Gestion des documents du corpus depuis le portail : dépôt, versions, métadonnées,
 * publication, déplacement, suppression logique.
 *
 * Règles (README RAG et Espaces) :
 * - un document appartient à UN espace ;
 * - déposer ou modifier exige `alimenter` sur l'espace lui-même (cette permission ne se
 *   propage pas aux espaces parents) ;
 * - Documents ne connaît pas le RAG : il annonce ses changements par des événements, et le
 *   Worker du RAG lit la file de traitement.
 */
@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    private readonly repository: DocumentRepository,
    private readonly stockage: StockageDocumentsService,
    private readonly espacesService: EspacesDocumentairesService,
    private readonly accesService: AccesService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ---------------------------------------------------------------------------
  // Lecture
  // ---------------------------------------------------------------------------

  async lister(query: QueryDocumentDto, perimetre: PerimetreAppelant): Promise<PaginatedDocumentsResponseDto> {
    const filtre = await this.visibilite(perimetre);
    const [documents, total] = await this.repository.rechercher(query, filtre);
    const page = query.page || 1;
    const limit = query.limit || 10;
    return {
      data: await this.versReponses(documents, perimetre, false),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async statistiques(perimetre: PerimetreAppelant): Promise<StatistiquesDocumentsDto> {
    const s = await this.repository.statistiques(await this.visibilite(perimetre));
    return {
      total: s.total,
      disponibles: s.disponibles,
      en_traitement: s.en_traitement,
      en_erreur: s.en_erreur,
      taille_totale_octets: s.taille,
    };
  }

  async trouverParId(id: string, perimetre: PerimetreAppelant): Promise<DocumentResponseDto> {
    const document = await this.chargerVisible(id, perimetre);
    const [reponse] = await this.versReponses([document], perimetre, true);
    return reponse;
  }

  /** URL de téléchargement de courte durée, délivrée après vérification de la visibilité. */
  async urlVersion(id: string, versionId: string, perimetre: PerimetreAppelant): Promise<UrlSigneeDto> {
    const document = await this.chargerVisible(id, perimetre);
    const version = document.versions.find((v) => v.id === versionId);
    if (!version) throw new NotFoundException('Version introuvable');
    return {
      url: await this.stockage.urlSignee(version.chemin_stockage, DUREE_URL_SIGNEE_SECONDES),
      expire_dans: DUREE_URL_SIGNEE_SECONDES,
      nom_fichier: version.nom_fichier,
    };
  }

  // ---------------------------------------------------------------------------
  // Dépôt et versions
  // ---------------------------------------------------------------------------

  async deposer(
    fichier: FichierTeleverse | undefined,
    dto: DeposerDocumentDto,
    perimetre: PerimetreAppelant,
  ): Promise<DocumentResponseDto> {
    const verifie = verifierFichier(fichier);
    const espace = await this.espaceAlimentable(dto.espace_id, perimetre);

    const documentId = randomUUID();
    const versionId = randomUUID();
    const chemin = this.stockage.chemin(
      espace.ecole_id, espace.id, documentId, versionId, verifie.empreinteSha256, verifie.extension,
    );
    const titre = dto.titre?.trim() || titreDepuisNom(verifie.nomFichier);

    // 1. Le fichier d'abord : si l'enregistrement échoue ensuite, on le retire du stockage
    await this.stockage.deposer(chemin, fichier!.buffer, verifie.typeMime);
    try {
      await this.repository.transaction(async (manager) => {
        await this.repository.enregistrerDocument(
          {
            id: documentId,
            espace_id: espace.id,
            ecole_id: espace.ecole_id,
            titre,
            description: dto.description?.trim() || null,
            auteur: dto.auteur?.trim() || null,
            date_document: dto.date_document ?? null,
            tags: dto.tags ?? [],
            statut_publication: dto.statut_publication ?? StatutPublication.PUBLIE,
            version_courante_id: versionId,
            version_active_id: null,
            cree_par: perimetre.utilisateurId,
            modifie_par: perimetre.utilisateurId,
          },
          manager,
        );
        await this.repository.enregistrerVersion(
          {
            id: versionId,
            document_id: documentId,
            numero: 1,
            nom_fichier: verifie.nomFichier,
            type_mime: verifie.typeMime,
            taille_octets: verifie.taille,
            empreinte_sha256: verifie.empreinteSha256,
            chemin_stockage: chemin,
            statut_traitement: StatutTraitement.EN_ATTENTE,
            depose_par: perimetre.utilisateurId,
          },
          manager,
        );
      });
    } catch (err) {
      await this.stockage.supprimerSansErreur([chemin]);
      throw err;
    }

    this.logger.log(`Document déposé : ${documentId} (espace ${espace.id}, ${verifie.taille} octets)`);
    this.emettre(EVENEMENTS.DOCUMENT_DEPOSE, {
      documentId,
      versionId,
      espaceId: espace.id,
      ecoleId: espace.ecole_id,
      titre,
      tailleOctets: verifie.taille,
      auteurId: perimetre.utilisateurId,
    });
    return this.trouverParId(documentId, perimetre);
  }

  /**
   * Nouvelle version d'un document. L'ancienne reste interrogeable jusqu'à ce que la nouvelle
   * soit indexée (bascule atomique faite par le RAG).
   */
  async ajouterVersion(
    id: string,
    fichier: FichierTeleverse | undefined,
    dto: NouvelleVersionDto,
    perimetre: PerimetreAppelant,
  ): Promise<DocumentResponseDto> {
    const document = await this.chargerModifiable(id, perimetre);
    const verifie = verifierFichier(fichier);
    const courante = document.versions.find((v) => v.id === document.version_courante_id);
    if (courante && courante.empreinte_sha256 === verifie.empreinteSha256) {
      throw new ConflictException('Ce fichier est identique à la version actuelle du document.');
    }
    await this.verifierEspaceActif(document.espace_id);

    const versionId = randomUUID();
    const chemin = this.stockage.chemin(
      document.ecole_id, document.espace_id, document.id, versionId, verifie.empreinteSha256, verifie.extension,
    );
    // Le fichier d'abord, hors transaction ; retiré du stockage si l'enregistrement échoue
    await this.stockage.deposer(chemin, fichier!.buffer, verifie.typeMime);
    await this.repository.transaction(async (manager) => {
      const numero = await this.repository.prochainNumero(document.id, manager);
      await this.repository.enregistrerVersion(
        {
          id: versionId,
          document_id: document.id,
          numero,
          nom_fichier: verifie.nomFichier,
          type_mime: verifie.typeMime,
          taille_octets: verifie.taille,
          empreinte_sha256: verifie.empreinteSha256,
          chemin_stockage: chemin,
          commentaire: dto.commentaire?.trim() || null,
          statut_traitement: StatutTraitement.EN_ATTENTE,
          depose_par: perimetre.utilisateurId,
        },
        manager,
      );
      // Une version précédente jamais indexée n'a plus de raison d'être traitée
      if (courante && STATUTS_NON_TRAITES.includes(courante.statut_traitement)) {
        await this.repository.mettreAJourVersion(
          courante.id,
          { statut_traitement: StatutTraitement.ANNULEE, disponible_a: null },
          manager,
        );
      }
      await this.repository.mettreAJourDocument(
        document.id,
        { version_courante_id: versionId, modifie_par: perimetre.utilisateurId },
        manager,
      );
    }).catch(async (err) => {
      await this.stockage.supprimerSansErreur([chemin]);
      throw err;
    });

    this.emettre(EVENEMENTS.DOCUMENT_VERSION_REMPLACEE, {
      ...this.charge(document),
      versionId,
      tailleOctets: verifie.taille,
      auteurId: perimetre.utilisateurId,
    });
    return this.trouverParId(document.id, perimetre);
  }

  // ---------------------------------------------------------------------------
  // Métadonnées, publication, déplacement, suppression
  // ---------------------------------------------------------------------------

  async modifier(id: string, dto: ModifierDocumentDto, perimetre: PerimetreAppelant): Promise<DocumentResponseDto> {
    const document = await this.chargerModifiable(id, perimetre);
    const changements: Partial<DocumentEntity> = { modifie_par: perimetre.utilisateurId };
    if (dto.titre !== undefined) {
      if (!dto.titre.trim()) throw new BadRequestException('Le titre ne peut pas être vide.');
      changements.titre = dto.titre.trim();
    }
    if (dto.description !== undefined) changements.description = dto.description.trim() || null;
    if (dto.auteur !== undefined) changements.auteur = dto.auteur.trim() || null;
    if (dto.date_document !== undefined) changements.date_document = dto.date_document || null;
    if (dto.tags !== undefined) changements.tags = dto.tags;

    await this.repository.mettreAJourDocument(document.id, changements);
    this.emettre(EVENEMENTS.DOCUMENT_MODIFIE, {
      ...this.charge(document),
      titre: changements.titre ?? document.titre,
      auteurId: perimetre.utilisateurId,
    });
    return this.trouverParId(document.id, perimetre);
  }

  /** Seul un document publié est interrogeable par le chat (EF-ET-10). */
  async changerPublication(
    id: string,
    statut: StatutPublication,
    perimetre: PerimetreAppelant,
  ): Promise<DocumentResponseDto> {
    const document = await this.chargerModifiable(id, perimetre);
    if (document.statut_publication !== statut) {
      await this.repository.mettreAJourDocument(document.id, {
        statut_publication: statut,
        modifie_par: perimetre.utilisateurId,
      });
      this.emettre(
        statut === StatutPublication.PUBLIE ? EVENEMENTS.DOCUMENT_PUBLIE : EVENEMENTS.DOCUMENT_DEPUBLIE,
        { ...this.charge(document), auteurId: perimetre.utilisateurId },
      );
    }
    return this.trouverParId(document.id, perimetre);
  }

  /** Déplacement vers un autre espace de la MÊME école ; `alimenter` exigé sur les deux. */
  async deplacer(id: string, espaceId: string, perimetre: PerimetreAppelant): Promise<DocumentResponseDto> {
    const document = await this.chargerModifiable(id, perimetre);
    if (espaceId === document.espace_id) return this.trouverParId(document.id, perimetre);

    const cible = await this.espaceAlimentable(espaceId, perimetre);
    if (cible.ecole_id !== document.ecole_id) {
      throw new BadRequestException('Un document ne peut être déplacé que dans un espace de la même école.');
    }
    await this.repository.mettreAJourDocument(document.id, {
      espace_id: cible.id,
      modifie_par: perimetre.utilisateurId,
    });
    this.emettre(EVENEMENTS.DOCUMENT_DEPLACE, {
      ...this.charge(document),
      espaceId: cible.id,
      ancienEspaceId: document.espace_id,
      auteurId: perimetre.utilisateurId,
    });
    return this.trouverParId(document.id, perimetre);
  }

  /** Relance le traitement de la dernière version après une erreur (action « Réessayer »). */
  async reessayer(id: string, perimetre: PerimetreAppelant): Promise<DocumentResponseDto> {
    const document = await this.chargerModifiable(id, perimetre);
    const courante = document.versions.find((v) => v.id === document.version_courante_id);
    if (
      !courante ||
      ![StatutTraitement.ERREUR, StatutTraitement.ERREUR_DEFINITIVE].includes(courante.statut_traitement)
    ) {
      throw new BadRequestException('Seul un document en erreur peut être relancé.');
    }
    await this.repository.mettreAJourVersion(courante.id, {
      statut_traitement: StatutTraitement.EN_ATTENTE,
      etape: null,
      tentatives: 0,
      disponible_a: null,
      reserve_a: null,
      derniere_erreur: null,
    });
    this.emettre(EVENEMENTS.DOCUMENT_RETRAITEMENT, {
      ...this.charge(document),
      versionId: courante.id,
      auteurId: perimetre.utilisateurId,
    });
    return this.trouverParId(document.id, perimetre);
  }

  /**
   * Suppression logique : le document disparaît et n'est plus récupérable par le RAG dès la
   * question suivante (EF-PE-03). La ligne et les fichiers restent pour l'historique.
   */
  async supprimer(id: string, perimetre: PerimetreAppelant): Promise<void> {
    const document = await this.chargerModifiable(id, perimetre);
    await this.repository.mettreAJourDocument(document.id, {
      supprime_a: new Date(),
      supprime_par: perimetre.utilisateurId,
    });
    this.logger.log(`Document supprimé (logiquement) : ${document.id}`);
    this.emettre(EVENEMENTS.DOCUMENT_SUPPRIME, { ...this.charge(document), auteurId: perimetre.utilisateurId });
  }

  // ---------------------------------------------------------------------------
  // Droits
  // ---------------------------------------------------------------------------

  /**
   * Documents visibles : ceux des écoles où l'appelant a une permission d'administration,
   * et ceux des espaces où il peut alimenter.
   */
  private async visibilite(perimetre: PerimetreAppelant): Promise<FiltreVisibilite> {
    const ecolesAdmin = ecolesVisibles(perimetre, PERMISSIONS_ADMINISTRATION);
    const alimenter = await this.accesService.porteePermission(perimetre.utilisateurId, Permission.ALIMENTER);
    if (ecolesAdmin === null || alimenter.toutes) {
      return { toutes: true, ecoles: [], espaces: [] };
    }
    return {
      toutes: false,
      ecoles: [...new Set([...ecolesAdmin, ...alimenter.ecoles])],
      espaces: alimenter.espaces,
    };
  }

  private estVisible(document: DocumentEntity, filtre: FiltreVisibilite): boolean {
    return filtre.toutes || filtre.ecoles.includes(document.ecole_id) || filtre.espaces.includes(document.espace_id);
  }

  /** Document visible, sinon 404 (on ne révèle pas son existence). */
  private async chargerVisible(id: string, perimetre: PerimetreAppelant): Promise<DocumentEntity> {
    const document = await this.repository.trouver(id);
    if (!document || !this.estVisible(document, await this.visibilite(perimetre))) {
      throw new NotFoundException(MESSAGE_INTROUVABLE);
    }
    return document;
  }

  /** Document visible ET modifiable : `alimenter` sur son espace. */
  private async chargerModifiable(id: string, perimetre: PerimetreAppelant): Promise<DocumentEntity> {
    const document = await this.chargerVisible(id, perimetre);
    const peut = await this.accesService.peutSurEspace(perimetre.utilisateurId, Permission.ALIMENTER, {
      id: document.espace_id,
      ecole_id: document.ecole_id,
    });
    if (!peut) {
      throw new ForbiddenException('La permission « Alimenter » sur l’espace de ce document est nécessaire.');
    }
    return document;
  }

  /** Espace existant, actif, dans une école active, où l'appelant peut alimenter. */
  private async espaceAlimentable(espaceId: string, perimetre: PerimetreAppelant): Promise<ResumeEspace> {
    const espace = await this.espacesService.trouverResume(espaceId);
    if (!espace) throw new NotFoundException('Espace introuvable');
    const peut = await this.accesService.peutSurEspace(perimetre.utilisateurId, Permission.ALIMENTER, espace);
    if (!peut) {
      throw new ForbiddenException(`La permission « Alimenter » sur l’espace « ${espace.nom} » est nécessaire.`);
    }
    await this.verifierEspaceActif(espace.id, espace.nom);
    return espace;
  }

  private async verifierEspaceActif(espaceId: string, nom?: string): Promise<void> {
    if (!(await this.espacesService.estActif(espaceId))) {
      throw new BadRequestException(
        `L’espace${nom ? ` « ${nom} »` : ''} ou son école est inactif : aucun document ne peut y être déposé.`,
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Réponses et événements
  // ---------------------------------------------------------------------------

  private async versReponses(
    documents: DocumentEntity[],
    perimetre: PerimetreAppelant,
    detail: boolean,
  ): Promise<DocumentResponseDto[]> {
    if (documents.length === 0) return [];
    const [espaces, versions, alimenter] = await Promise.all([
      this.espacesService.trouverResumes(documents.map((d) => d.espace_id)),
      detail ? Promise.resolve([] as DocumentVersion[]) : this.repository.versionsDe(documents.map((d) => d.id)),
      this.accesService.porteePermission(perimetre.utilisateurId, Permission.ALIMENTER),
    ]);
    const espacesParId = new Map(espaces.map((e) => [e.id, e]));

    return documents.map((d) => {
      const toutes = detail ? d.versions : versions.filter((v) => v.document_id === d.id);
      const courante = d.versionCourante ?? toutes.find((v) => v.id === d.version_courante_id) ?? null;
      const active = toutes.find((v) => v.id === d.version_active_id);
      const espace = espacesParId.get(d.espace_id);
      const reponse: DocumentResponseDto = {
        id: d.id,
        titre: d.titre,
        description: d.description,
        auteur: d.auteur,
        date_document: d.date_document,
        tags: d.tags ?? [],
        espace: { id: d.espace_id, nom: espace?.nom ?? 'Espace' },
        ecole: { id: d.ecole_id, nom: espace?.ecole_nom ?? 'École' },
        statut_publication: d.statut_publication,
        version_courante: courante ? this.versVersion(courante, d) : null,
        version_active_numero: active?.numero ?? null,
        nb_versions: toutes.length,
        peut_modifier:
          alimenter.toutes || alimenter.ecoles.includes(d.ecole_id) || alimenter.espaces.includes(d.espace_id),
        cree_a: d.cree_a,
        mis_a_jour_a: d.mis_a_jour_a,
      };
      if (detail) reponse.versions = toutes.map((v) => this.versVersion(v, d));
      return reponse;
    });
  }

  private versVersion(v: DocumentVersion, d: DocumentEntity): VersionResponseDto {
    return {
      id: v.id,
      numero: v.numero,
      nom_fichier: v.nom_fichier,
      type_mime: v.type_mime,
      taille_octets: Number(v.taille_octets),
      empreinte_sha256: v.empreinte_sha256,
      commentaire: v.commentaire,
      statut_traitement: v.statut_traitement,
      etape: v.etape,
      etat: etatAffiche(v.statut_traitement, v.etape),
      tentatives: v.tentatives,
      derniere_erreur: v.derniere_erreur,
      active: v.id === d.version_active_id,
      cree_a: v.cree_a,
      traite_a: v.traite_a,
    };
  }

  private charge(document: DocumentEntity): EvenementDocument {
    return {
      documentId: document.id,
      espaceId: document.espace_id,
      ecoleId: document.ecole_id,
      titre: document.titre,
    };
  }

  /** Les événements sont émis APRÈS l'enregistrement en base. */
  private emettre(nom: string, charge: EvenementDocument): void {
    this.eventEmitter.emit(nom, charge);
  }
}
