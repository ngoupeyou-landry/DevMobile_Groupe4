import { Injectable } from '@nestjs/common';
import { AccesService } from '../../affectations';
import { DocumentRepository } from '../repositories/document.repository';
import { FileTraitementService } from './file-traitement.service';
import { DocumentEntity } from '../entities/document.entity';
import { DocumentVersion } from '../entities/document-version.entity';
import { StatutPublication } from '../entities/statuts-document.enum';
import {
  DocumentASupprimerDto,
  DocumentHorsLigneDto,
  EspaceHorsLigneDto,
  SynchroniserDocumentsDto,
  SynchronisationDocumentsDto,
  TelechargementDto,
} from '../dto/sync-documents.dto';

/** Durée de validité d'une URL de téléchargement (courte : le stockage reste privé). */
export const DUREE_URL_TELECHARGEMENT = 300;

/**
 * Hors ligne, côté fichiers (README RAG 6.6, cahier 4.7, EF-TT-01) :
 * - la personne choisit des espaces ; le serveur dit quels documents y garder ;
 * - synchronisation différentielle SANS état sur le serveur : l'appareil envoie son inventaire,
 *   le serveur répond quoi télécharger, mettre à jour et EFFACER (droit retiré, document
 *   supprimé ou dépublié) ;
 * - les fichiers se téléchargent par URL signée courte, demandée par petits lots.
 *
 * Les droits sont ceux du RAG : les espaces où la personne peut `interroger` (et leurs parents).
 */
@Injectable()
export class SyncDocumentsService {
  constructor(
    private readonly repository: DocumentRepository,
    private readonly fileTraitement: FileTraitementService,
    private readonly acces: AccesService,
  ) {}

  /** Espaces que la personne peut télécharger, avec le nombre et la taille des documents. */
  async espaces(utilisateurId: string): Promise<EspaceHorsLigneDto[]> {
    const espaces = await this.acces.mesEspacesAccessibles(utilisateurId);
    const stats = await this.repository.statistiquesHorsLigne(espaces.map((e) => e.id));
    return espaces.map((e) => ({
      id: e.id,
      nom: e.nom,
      ecole_id: e.ecole_id,
      ecole_nom: e.ecole_nom,
      parent_id: e.parent_id,
      origine: e.origine,
      nb_documents: stats.get(e.id)?.nb ?? 0,
      taille_octets: stats.get(e.id)?.taille ?? 0,
    }));
  }

  async synchroniser(utilisateurId: string, dto: SynchroniserDocumentsDto): Promise<SynchronisationDocumentsDto> {
    // Le curseur est pris AVANT la lecture : un changement fait pendant la lecture sera revu la fois suivante
    const curseur = new Date().toISOString();
    const depuis = dto.curseur ? new Date(dto.curseur) : null;

    const accessibles = new Set(await this.acces.findAccessibleEspaceIds(utilisateurId));
    const demandes = [...new Set(dto.espace_ids)];
    const choisis = demandes.filter((id) => accessibles.has(id));
    const retires = demandes.filter((id) => !accessibles.has(id));

    const disponibles = await this.repository.documentsHorsLigne(choisis);
    const parDocument = new Map(disponibles.map((d) => [d.document.id, d]));
    const locaux = new Map((dto.documents_locaux ?? []).map((l) => [l.document_id, l.version_id]));

    const aTelecharger: DocumentHorsLigneDto[] = [];
    const aMettreAJour: DocumentHorsLigneDto[] = [];
    for (const { document, version } of disponibles) {
      const versionLocale = locaux.get(document.id);
      if (versionLocale === undefined) {
        aTelecharger.push(Object.assign(versDto(document, version), { raison: 'nouveau' as const }));
      } else if (versionLocale !== version.id) {
        aTelecharger.push(Object.assign(versDto(document, version), { raison: 'nouvelle_version' as const }));
      } else if (depuis && document.mis_a_jour_a > depuis) {
        aMettreAJour.push(versDto(document, version));
      }
    }

    // Ce que l'appareil a mais ne doit plus garder, avec la raison
    const aRetirer = [...locaux.keys()].filter((id) => !parDocument.has(id));
    const connus = new Map((await this.repository.documentsParIds(aRetirer)).map((d) => [d.id, d]));
    const choisisSet = new Set(choisis);
    const aSupprimer: DocumentASupprimerDto[] = aRetirer.map((id) => ({
      document_id: id,
      raison: raisonSuppression(connus.get(id), accessibles, choisisSet),
    }));

    return {
      curseur,
      espaces_synchronises: choisis,
      espaces_retires: retires,
      a_telecharger: aTelecharger,
      a_mettre_a_jour: aMettreAJour,
      a_supprimer: aSupprimer,
      taille_a_telecharger: aTelecharger.reduce((total, d) => total + d.taille_octets, 0),
    };
  }

  /** URL signées de téléchargement, après revérification des droits pour CHAQUE version. */
  async telechargements(utilisateurId: string, versionIds: string[]): Promise<TelechargementDto[]> {
    const accessibles = new Set(await this.acces.findAccessibleEspaceIds(utilisateurId));
    return Promise.all(
      [...new Set(versionIds)].map(async (versionId): Promise<TelechargementDto> => {
        const refus = (motif: string): TelechargementDto => ({ version_id: versionId, url: null, expire_dans: null, refus: motif });
        const version = await this.fileTraitement.trouverVersion(versionId);
        if (!version) return refus('introuvable');
        // Droits d'abord : un document d'un espace inaccessible ne révèle pas son état
        if (!accessibles.has(version.espaceId)) return refus('acces_retire');
        if (version.supprime) return refus('supprime');
        if (!version.publie) return refus('depublie');
        const url = await this.fileTraitement.signerUrl(versionId, DUREE_URL_TELECHARGEMENT);
        return { version_id: versionId, url, expire_dans: DUREE_URL_TELECHARGEMENT, refus: null };
      }),
    );
  }
}

function versDto(document: DocumentEntity, version: DocumentVersion): DocumentHorsLigneDto {
  return {
    document_id: document.id,
    version_id: version.id,
    numero_version: version.numero,
    espace_id: document.espace_id,
    titre: document.titre,
    description: document.description,
    auteur: document.auteur,
    date_document: document.date_document,
    tags: document.tags ?? [],
    nom_fichier: version.nom_fichier,
    type_mime: version.type_mime,
    taille_octets: version.taille_octets,
    empreinte_sha256: version.empreinte_sha256,
    mis_a_jour_a: document.mis_a_jour_a,
  };
}

/** Raison donnée à l'appareil ; les droits sont testés en premier (rien n'est révélé au-delà). */
export function raisonSuppression(
  document: DocumentEntity | undefined,
  accessibles: Set<string>,
  choisis: Set<string>,
): DocumentASupprimerDto['raison'] {
  if (!document) return 'supprime';
  if (!accessibles.has(document.espace_id)) return 'acces_retire';
  if (document.supprime_a) return 'supprime';
  if (document.statut_publication !== StatutPublication.PUBLIE) return 'depublie';
  if (!choisis.has(document.espace_id)) return 'espace_non_selectionne';
  return 'indisponible';
}
