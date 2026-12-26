import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, EntityManager, In, Repository, SelectQueryBuilder } from 'typeorm';
import { DocumentEntity } from '../entities/document.entity';
import { DocumentVersion } from '../entities/document-version.entity';
import { EtapeTraitement, StatutPublication, StatutTraitement } from '../entities/statuts-document.enum';
import { QueryDocumentDto } from '../dto/query-document.dto';

/** Où l'appelant peut voir des documents. `toutes` = aucune restriction. */
export interface FiltreVisibilite {
  toutes: boolean;
  ecoles: string[];
  espaces: string[];
}

/** Version réservée par le Worker, avec ce qu'il faut pour la traiter. */
export interface VersionReservee {
  versionId: string;
  documentId: string;
  numero: number;
  espaceId: string;
  ecoleId: string;
  titre: string;
  typeMime: string;
  nomFichier: string;
  cheminStockage: string;
  tentatives: number;
}

@Injectable()
export class DocumentRepository {
  constructor(
    @InjectRepository(DocumentEntity) private readonly documents: Repository<DocumentEntity>,
    @InjectRepository(DocumentVersion) private readonly versions: Repository<DocumentVersion>,
  ) {}

  async transaction<T>(travail: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.documents.manager.transaction(travail);
  }

  // ---------------------------------------------------------------------------
  // Lecture
  // ---------------------------------------------------------------------------

  async rechercher(query: QueryDocumentDto, filtre: FiltreVisibilite): Promise<[DocumentEntity[], number]> {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const qb = this.base(filtre);

    if (query.ecole_id) qb.andWhere('d.ecole_id = :ecoleId', { ecoleId: query.ecole_id });
    if (query.espace_id) qb.andWhere('d.espace_id = :espaceId', { espaceId: query.espace_id });
    if (query.statut_publication) {
      qb.andWhere('d.statut_publication = :publication', { publication: query.statut_publication });
    }
    if (query.etat) {
      const statuts: Record<string, StatutTraitement[]> = {
        en_attente: [StatutTraitement.EN_ATTENTE, StatutTraitement.ANNULEE],
        en_traitement: [StatutTraitement.EN_COURS],
        disponible: [StatutTraitement.DISPONIBLE],
        erreur: [StatutTraitement.ERREUR, StatutTraitement.ERREUR_DEFINITIVE],
      };
      qb.andWhere('vc.statut_traitement IN (:...statuts)', { statuts: statuts[query.etat] });
    }
    if (query.recherche?.trim()) {
      qb.andWhere(
        new Brackets((w) => {
          const r = `%${query.recherche!.trim().toLowerCase()}%`;
          w.where('LOWER(d.titre) LIKE :r', { r })
            .orWhere("LOWER(COALESCE(d.auteur, '')) LIKE :r", { r })
            .orWhere("LOWER(COALESCE(d.description, '')) LIKE :r", { r })
            .orWhere("LOWER(array_to_string(d.tags, ' ')) LIKE :r", { r });
        }),
      );
    }

    // La jointure sur la version courante est « une ligne pour une ligne » : offset/limit suffisent
    qb.orderBy('d.mis_a_jour_a', 'DESC')
      .offset((page - 1) * limit)
      .limit(limit);
    return qb.getManyAndCount();
  }

  async statistiques(filtre: FiltreVisibilite): Promise<Record<string, number>> {
    const ligne = await this.base(filtre)
      .select('COUNT(*)', 'total')
      .addSelect(`COUNT(*) FILTER (WHERE vc.statut_traitement = 'disponible')`, 'disponibles')
      .addSelect(`COUNT(*) FILTER (WHERE vc.statut_traitement IN ('en_attente', 'en_cours', 'annulee'))`, 'en_traitement')
      .addSelect(`COUNT(*) FILTER (WHERE vc.statut_traitement IN ('erreur', 'erreur_definitive'))`, 'en_erreur')
      .addSelect('COALESCE(SUM(vc.taille_octets), 0)', 'taille')
      .getRawOne<Record<string, string>>();
    return Object.fromEntries(
      ['total', 'disponibles', 'en_traitement', 'en_erreur', 'taille'].map((k) => [k, Number(ligne?.[k] ?? 0)]),
    );
  }

  /** Document non supprimé, avec toutes ses versions. */
  async trouver(id: string): Promise<DocumentEntity | null> {
    const document = await this.documents.findOne({
      where: { id },
      relations: { versions: true },
    });
    if (!document || document.supprime_a) return null;
    document.versions = [...(document.versions ?? [])].sort((a, b) => b.numero - a.numero);
    return document;
  }

  /** Document, y compris supprimé, sans ses versions. */
  async trouverDocumentBrut(id: string): Promise<DocumentEntity | null> {
    return this.documents.findOne({ where: { id } });
  }

  async versionsDe(documentIds: string[]): Promise<DocumentVersion[]> {
    if (documentIds.length === 0) return [];
    return this.versions.find({ where: { document_id: In(documentIds) } });
  }

  async trouverVersions(versionIds: string[]): Promise<DocumentVersion[]> {
    if (versionIds.length === 0) return [];
    return this.versions.find({ where: { id: In(versionIds) }, relations: { document: true } });
  }

  async trouverVersion(versionId: string): Promise<DocumentVersion | null> {
    return this.versions.findOne({ where: { id: versionId }, relations: { document: true } });
  }

  /**
   * Documents publiés et non supprimés des espaces donnés qui répondent aux filtres de métadonnées.
   * Les espaces sont imposés par l'appelant : ce filtre ne peut que RÉDUIRE ce qui est visible.
   */
  async idsCorrespondants(filtre: {
    espaceIds: string[];
    tags?: string[];
    auteur?: string;
    dateMin?: string;
    dateMax?: string;
  }): Promise<string[]> {
    if (filtre.espaceIds.length === 0) return [];
    const qb = this.documents
      .createQueryBuilder('d')
      .select('d.id', 'id')
      .where('d.supprime_a IS NULL')
      .andWhere("d.statut_publication = 'publie'")
      .andWhere('d.espace_id IN (:...espaces)', { espaces: filtre.espaceIds });
    if (filtre.tags && filtre.tags.length > 0) {
      // Au moins une des étiquettes demandées, sans tenir compte des majuscules
      qb.andWhere(
        'EXISTS (SELECT 1 FROM unnest(d.tags) AS t WHERE LOWER(t) IN (:...tags))',
        { tags: filtre.tags.map((t) => t.toLowerCase()) },
      );
    }
    if (filtre.auteur?.trim()) {
      qb.andWhere('LOWER(d.auteur) LIKE :auteur', { auteur: `%${filtre.auteur.trim().toLowerCase()}%` });
    }
    if (filtre.dateMin) qb.andWhere('d.date_document >= :dateMin', { dateMin: filtre.dateMin });
    if (filtre.dateMax) qb.andWhere('d.date_document <= :dateMax', { dateMax: filtre.dateMax });
    const lignes = await qb.limit(5000).getRawMany<{ id: string }>();
    return lignes.map((l) => l.id);
  }

  // ---------------------------------------------------------------------------
  // Hors ligne (application mobile)
  // ---------------------------------------------------------------------------

  /**
   * Documents consultables hors ligne dans ces espaces : publiés, non supprimés, avec une
   * version indexée (la version ACTIVE, celle dont les passages servent aux réponses).
   */
  async documentsHorsLigne(espaceIds: string[]): Promise<{ document: DocumentEntity; version: DocumentVersion }[]> {
    if (espaceIds.length === 0) return [];
    const documents = await this.documents
      .createQueryBuilder('d')
      .where('d.espace_id IN (:...espaceIds)', { espaceIds })
      .andWhere('d.supprime_a IS NULL')
      .andWhere('d.statut_publication = :publie', { publie: StatutPublication.PUBLIE })
      .andWhere('d.version_active_id IS NOT NULL')
      .orderBy('d.titre', 'ASC')
      .getMany();
    if (documents.length === 0) return [];
    const versions = await this.versions.find({ where: { id: In(documents.map((d) => d.version_active_id!)) } });
    const parId = new Map(versions.map((v) => [v.id, v]));
    return documents
      .filter((d) => parId.has(d.version_active_id!))
      .map((d) => ({ document: d, version: parId.get(d.version_active_id!)! }));
  }

  /** Nombre et taille des documents consultables hors ligne, par espace. */
  async statistiquesHorsLigne(espaceIds: string[]): Promise<Map<string, { nb: number; taille: number }>> {
    if (espaceIds.length === 0) return new Map();
    const lignes: { espace_id: string; nb: string; taille: string | null }[] = await this.documents
      .createQueryBuilder('d')
      .innerJoin(DocumentVersion, 'v', 'v.id = d.version_active_id')
      .select('d.espace_id', 'espace_id')
      .addSelect('COUNT(*)', 'nb')
      .addSelect('SUM(v.taille_octets)', 'taille')
      .where('d.espace_id IN (:...espaceIds)', { espaceIds })
      .andWhere('d.supprime_a IS NULL')
      .andWhere('d.statut_publication = :publie', { publie: StatutPublication.PUBLIE })
      .groupBy('d.espace_id')
      .getRawMany();
    return new Map(lignes.map((l) => [l.espace_id, { nb: Number(l.nb), taille: Number(l.taille ?? 0) }]));
  }

  /** Documents par identifiant, supprimés compris (pour expliquer une suppression à l'appareil). */
  async documentsParIds(ids: string[]): Promise<DocumentEntity[]> {
    if (ids.length === 0) return [];
    return this.documents.find({ where: { id: In(ids) } });
  }

  async prochainNumero(documentId: string, manager: EntityManager): Promise<number> {
    const ligne = await manager
      .getRepository(DocumentVersion)
      .createQueryBuilder('v')
      .select('COALESCE(MAX(v.numero), 0)', 'max')
      .where('v.document_id = :documentId', { documentId })
      .getRawOne<{ max: string }>();
    return Number(ligne?.max ?? 0) + 1;
  }

  // ---------------------------------------------------------------------------
  // Écriture
  // ---------------------------------------------------------------------------

  async enregistrerDocument(document: Partial<DocumentEntity>, manager?: EntityManager): Promise<DocumentEntity> {
    const repo = manager ? manager.getRepository(DocumentEntity) : this.documents;
    return repo.save(repo.create(document));
  }

  async enregistrerVersion(version: Partial<DocumentVersion>, manager?: EntityManager): Promise<DocumentVersion> {
    const repo = manager ? manager.getRepository(DocumentVersion) : this.versions;
    return repo.save(repo.create(version));
  }

  async mettreAJourDocument(id: string, changements: Partial<DocumentEntity>, manager?: EntityManager): Promise<void> {
    const repo = manager ? manager.getRepository(DocumentEntity) : this.documents;
    await repo.update({ id }, changements);
  }

  async mettreAJourVersion(id: string, changements: Partial<DocumentVersion>, manager?: EntityManager): Promise<void> {
    const repo = manager ? manager.getRepository(DocumentVersion) : this.versions;
    await repo.update({ id }, changements);
  }

  // ---------------------------------------------------------------------------
  // File de traitement (lue par le Worker du RAG)
  // ---------------------------------------------------------------------------

  /**
   * Réserve la prochaine version à traiter, en UNE instruction : `FOR UPDATE SKIP LOCKED`
   * garantit que deux Workers ne prennent jamais la même version. Seule la version courante
   * d'un document non supprimé est traitée ; une version en erreur attend `disponible_a`.
   */
  async reserverProchaine(): Promise<VersionReservee | null> {
    const lignes: Record<string, unknown>[] = await this.versions.query(
      `UPDATE documents.versions v
          SET statut_traitement = 'en_cours',
              etape = 'ocr',
              reserve_a = now(),
              tentatives = v.tentatives + 1,
              mis_a_jour_a = now()
        WHERE v.id = (
          SELECT v2.id
            FROM documents.versions v2
            JOIN documents.documents d ON d.id = v2.document_id
           WHERE d.supprime_a IS NULL
             AND d.version_courante_id = v2.id
             AND v2.statut_traitement IN ('en_attente', 'erreur')
             AND (v2.disponible_a IS NULL OR v2.disponible_a <= now())
           ORDER BY v2.cree_a
           LIMIT 1
           FOR UPDATE OF v2 SKIP LOCKED
        )
      RETURNING v.id, v.document_id, v.numero, v.type_mime, v.nom_fichier, v.chemin_stockage, v.tentatives`,
    );
    // Selon le pilote, un UPDATE ... RETURNING renvoie [lignes, nombre] ou directement les lignes
    const ligne = (Array.isArray(lignes[0]) ? (lignes[0] as Record<string, unknown>[])[0] : lignes[0]) as
      | Record<string, unknown>
      | undefined;
    if (!ligne) return null;

    const document = await this.documents.findOne({ where: { id: String(ligne.document_id) } });
    if (!document) return null;
    return {
      versionId: String(ligne.id),
      documentId: document.id,
      numero: Number(ligne.numero),
      espaceId: document.espace_id,
      ecoleId: document.ecole_id,
      titre: document.titre,
      typeMime: String(ligne.type_mime),
      nomFichier: String(ligne.nom_fichier),
      cheminStockage: String(ligne.chemin_stockage),
      tentatives: Number(ligne.tentatives),
    };
  }

  async changerEtape(versionId: string, etape: EtapeTraitement): Promise<void> {
    await this.versions.update(
      { id: versionId, statut_traitement: StatutTraitement.EN_COURS },
      { etape },
    );
  }

  /** Versions restées `en_cours` depuis trop longtemps (Worker arrêté en plein travail). */
  async versionsBloquees(depuis: Date): Promise<DocumentVersion[]> {
    return this.versions
      .createQueryBuilder('v')
      .where('v.statut_traitement = :statut', { statut: StatutTraitement.EN_COURS })
      .andWhere('v.reserve_a < :depuis', { depuis })
      .getMany();
  }

  // ---------------------------------------------------------------------------

  /** Requête de base : documents non supprimés visibles, avec leur version courante. */
  private base(filtre: FiltreVisibilite): SelectQueryBuilder<DocumentEntity> {
    const qb = this.documents
      .createQueryBuilder('d')
      .leftJoinAndMapOne('d.versionCourante', DocumentVersion, 'vc', 'vc.id = d.version_courante_id')
      .where('d.supprime_a IS NULL');

    if (!filtre.toutes) {
      if (filtre.ecoles.length === 0 && filtre.espaces.length === 0) {
        qb.andWhere('1 = 0');
      } else {
        qb.andWhere(
          new Brackets((w) => {
            if (filtre.ecoles.length > 0) w.orWhere('d.ecole_id IN (:...ecoles)', { ecoles: filtre.ecoles });
            if (filtre.espaces.length > 0) w.orWhere('d.espace_id IN (:...espaces)', { espaces: filtre.espaces });
          }),
        );
      }
    }
    return qb;
  }
}
