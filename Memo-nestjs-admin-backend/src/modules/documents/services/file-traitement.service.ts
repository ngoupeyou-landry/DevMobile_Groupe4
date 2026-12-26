import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { DocumentRepository, VersionReservee } from '../repositories/document.repository';
import { StockageDocumentsService } from './stockage-documents.service';
import { EtapeTraitement, StatutPublication, StatutTraitement } from '../entities/statuts-document.enum';

/** Nombre d'essais avant l'erreur définitive. */
export const TENTATIVES_MAX = 3;
/** Délai avant un nouvel essai : 1 min, puis 5, puis 25 (base × 5^(n-1)). */
const DELAI_BASE_MS = 60_000;
/** Une version restée « en cours » plus longtemps est considérée comme abandonnée. */
export const DELAI_BLOCAGE_MS = 30 * 60_000;

/**
 * File de traitement des versions, pour le Worker du RAG (README RAG, 5.7 et 7.2).
 *
 * Le RAG appelle ce service ; ce service n'appelle jamais le RAG. La base reste la source de
 * vérité : un Worker arrêté en plein travail ne perd rien, sa version est remise en file.
 */
@Injectable()
export class FileTraitementService {
  private readonly logger = new Logger(FileTraitementService.name);

  constructor(
    private readonly repository: DocumentRepository,
    private readonly stockage: StockageDocumentsService,
  ) {}

  /** Réserve la prochaine version à traiter (ou null s'il n'y a rien). */
  async reserverProchaineVersion(): Promise<VersionReservee | null> {
    return this.repository.reserverProchaine();
  }

  /** Contenu du fichier d'une version. */
  async lireFichier(versionId: string): Promise<Buffer> {
    const version = await this.repository.trouverVersion(versionId);
    if (!version) throw new NotFoundException('Version introuvable');
    return this.stockage.lire(version.chemin_stockage);
  }

  /** Étape affichée à l'utilisateur : OCR, segmentation, indexation. */
  async marquerEtape(versionId: string, etape: EtapeTraitement): Promise<void> {
    await this.repository.changerEtape(versionId, etape);
  }

  /**
   * La version est indexée. À appeler par le RAG DANS la transaction qui active ses passages,
   * pour qu'à tout instant une seule version soit récupérable.
   * Elle ne devient la version active que si elle est plus récente que l'actuelle.
   */
  async marquerDisponible(versionId: string, manager?: EntityManager): Promise<void> {
    const version = await this.repository.trouverVersion(versionId);
    if (!version) throw new NotFoundException('Version introuvable');

    await this.repository.mettreAJourVersion(
      versionId,
      {
        statut_traitement: StatutTraitement.DISPONIBLE,
        etape: null,
        reserve_a: null,
        disponible_a: null,
        derniere_erreur: null,
        traite_a: new Date(),
      },
      manager,
    );

    const document = version.document;
    const active = document.version_active_id
      ? await this.repository.trouverVersion(document.version_active_id)
      : null;
    if (!active || active.numero < version.numero) {
      await this.repository.mettreAJourDocument(document.id, { version_active_id: versionId }, manager);
    }
  }

  /**
   * Échec du traitement. Une erreur définitive (fichier illisible, format non pris en charge…)
   * ou le dernier essai épuisé passent en `erreur_definitive` ; sinon un nouvel essai est planifié.
   */
  /** Renvoie vrai si le traitement est abandonné (plus de nouvel essai). */
  async marquerErreur(versionId: string, message: string, definitive = false): Promise<boolean> {
    const version = await this.repository.trouverVersion(versionId);
    if (!version) return false;
    const abandon = definitive || version.tentatives >= TENTATIVES_MAX;
    const delai = DELAI_BASE_MS * 5 ** Math.max(0, version.tentatives - 1);

    await this.repository.mettreAJourVersion(versionId, {
      statut_traitement: abandon ? StatutTraitement.ERREUR_DEFINITIVE : StatutTraitement.ERREUR,
      etape: null,
      reserve_a: null,
      disponible_a: abandon ? null : new Date(Date.now() + delai),
      // Un message technique, jamais le contenu du document
      derniere_erreur: message.slice(0, 1000),
    });
    this.logger.warn(
      `Traitement en échec (${versionId}, essai ${version.tentatives}) : ${abandon ? 'abandon' : `nouvel essai dans ${delai / 60_000} min`}`,
    );
    return abandon;
  }

  /**
   * URL signée d'une version, pour ouvrir la preuve d'une citation.
   * Le RAG DOIT avoir vérifié l'espace de l'utilisateur avant d'appeler cette méthode.
   */
  async signerUrl(versionId: string, dureeSecondes = 300): Promise<string> {
    const version = await this.repository.trouverVersion(versionId);
    if (!version) throw new NotFoundException('Version introuvable');
    return this.stockage.urlSignee(version.chemin_stockage, dureeSecondes);
  }

  /** Informations d'une version, pour la fiche d'une citation. */
  async trouverVersion(versionId: string): Promise<{
    versionId: string;
    documentId: string;
    numero: number;
    titre: string;
    nomFichier: string;
    espaceId: string;
    ecoleId: string;
    supprime: boolean;
    publie: boolean;
    typeMime: string;
    /** Faux si une version plus récente a été déposée depuis. */
    estVersionCourante: boolean;
  } | null> {
    const version = await this.repository.trouverVersion(versionId);
    if (!version) return null;
    return {
      versionId: version.id,
      documentId: version.document_id,
      numero: version.numero,
      titre: version.document.titre,
      nomFichier: version.nom_fichier,
      espaceId: version.document.espace_id,
      ecoleId: version.document.ecole_id,
      supprime: version.document.supprime_a !== null,
      publie: version.document.statut_publication === StatutPublication.PUBLIE,
      typeMime: version.type_mime,
      estVersionCourante: version.document.version_courante_id === version.id,
    };
  }

  /**
   * Titre du document, numéro, nom de fichier et état (supprimé, publié) de plusieurs versions
   * en une requête. Le RAG ne lit jamais la table des documents lui-même.
   */
  async resumesVersions(versionIds: string[]): Promise<
    Map<
      string,
      { titre: string; numero: number; nomFichier: string; documentId: string; supprime: boolean; publie: boolean }
    >
  > {
    const versions = await this.repository.trouverVersions([...new Set(versionIds)]);
    return new Map(
      versions.map((v) => [
        v.id,
        {
          titre: v.document.titre,
          numero: v.numero,
          nomFichier: v.nom_fichier,
          documentId: v.document_id,
          supprime: v.document.supprime_a !== null,
          publie: v.document.statut_publication === StatutPublication.PUBLIE,
        },
      ]),
    );
  }

  /**
   * Documents publiés des espaces donnés qui répondent aux filtres de la recherche directe
   * (étiquettes, auteur, période). Ne fait que réduire : les espaces sont fixés par l'appelant.
   */
  async documentsCorrespondants(filtre: {
    espaceIds: string[];
    tags?: string[];
    auteur?: string;
    dateMin?: string;
    dateMax?: string;
  }): Promise<string[]> {
    return this.repository.idsCorrespondants(filtre);
  }

  /** Version dont les passages doivent être interrogeables (null si aucune n'est encore indexée). */
  async versionActiveDe(documentId: string): Promise<string | null> {
    const document = await this.repository.trouverDocumentBrut(documentId);
    return document?.version_active_id ?? null;
  }

  /**
   * « Watchdog » : remet en file les versions restées `en_cours` trop longtemps (Worker arrêté
   * en plein travail). Le nombre d'essais est déjà compté à la réservation.
   */
  async remettreEnFileVersionsBloquees(): Promise<number> {
    const bloquees = await this.repository.versionsBloquees(new Date(Date.now() - DELAI_BLOCAGE_MS));
    for (const version of bloquees) {
      await this.marquerErreur(version.id, 'Traitement interrompu (délai dépassé)');
    }
    if (bloquees.length > 0) {
      this.logger.warn(`${bloquees.length} version(s) bloquée(s) remise(s) en file`);
    }
    return bloquees.length;
  }
}
