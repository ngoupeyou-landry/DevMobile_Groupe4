import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Espace } from '../entities/espace.entity';
import { QueryEspaceDto } from '../dto/query-espace.dto';
import { StatistiquesEspacesDto } from '../dto/statistiques-espaces.dto';
import { DocumentRef } from '../entities/document-ref.entity';

@Injectable()
export class EspaceRepository {
  constructor(
    @InjectRepository(Espace)
    private readonly repo: Repository<Espace>,
    @InjectRepository(DocumentRef)
    private readonly docRefRepo: Repository<DocumentRef>,
  ) {}

  /**
   * Recherche avec filtres et pagination pour la vue liste
   */
  async findWithFilters(query: QueryEspaceDto, ecoleIds?: string[] | null): Promise<[Espace[], number]> {
    if (ecoleIds && ecoleIds.length === 0) return [[], 0];
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const qb = this.repo
      .createQueryBuilder('espace')
      .leftJoinAndSelect('espace.ecole', 'ecole')
      .leftJoinAndSelect('espace.parent', 'parent')
      .leftJoinAndSelect('espace.type', 'type');

    if (ecoleIds) {
      qb.andWhere('espace.ecole_id IN (:...ecoleIds)', { ecoleIds });
    }

    if (query.ecole_id) {
      qb.andWhere('espace.ecole_id = :ecole_id', { ecole_id: query.ecole_id });
    }

    if (query.type_id) {
      qb.andWhere('espace.type_id = :type_id', { type_id: query.type_id });
    }

    if (query.parent_id) {
      qb.andWhere('espace.parent_id = :parent_id', { parent_id: query.parent_id });
    }

    if (query.statut) {
      qb.andWhere('espace.statut = :statut', { statut: query.statut });
    }

    if (query.search && query.search.trim()) {
      const search = `%${query.search.trim().toLowerCase()}%`;
      qb.andWhere('(LOWER(espace.nom) LIKE :search OR LOWER(COALESCE(espace.description, \'\')) LIKE :search)', {
        search,
      });
    }

    qb.orderBy('espace.ordre', 'ASC')
      .addOrderBy('espace.nom', 'ASC')
      .skip(skip)
      .take(limit);

    return qb.getManyAndCount();
  }

  async findById(id: string): Promise<Espace | null> {
    return this.repo.findOne({
      where: { id },
      relations: { ecole: true, parent: true, type: true },
    });
  }

  async findByEcole(ecoleId: string): Promise<Espace[]> {
    return this.repo.find({
      where: { ecole_id: ecoleId },
      relations: { ecole: true, parent: true, type: true },
      order: { ordre: 'ASC', nom: 'ASC' },
    });
  }

  /**
   * Retourne tous les espaces (éventuellement filtrés par école)
   * pour reconstituer la vue arborescence Weave
   */
  async findAllForArbre(ecoleId?: string, ecoleIds?: string[] | null): Promise<Espace[]> {
    if (ecoleIds && ecoleIds.length === 0) return [];
    const qb = this.repo
      .createQueryBuilder('espace')
      .leftJoinAndSelect('espace.ecole', 'ecole')
      .leftJoinAndSelect('espace.parent', 'parent')
      .leftJoinAndSelect('espace.type', 'type')
      .orderBy('espace.ordre', 'ASC')
      .addOrderBy('espace.nom', 'ASC');

    if (ecoleId) {
      qb.andWhere('espace.ecole_id = :ecoleId', { ecoleId });
    }
    if (ecoleIds) {
      qb.andWhere('espace.ecole_id IN (:...ecoleIds)', { ecoleIds });
    }

    return qb.getMany();
  }

  /**
   * Détecte les descendants récursifs d'un espace donné.
   * Utilisé pour interdire les cycles (un espace ne peut pas devenir enfant d'un de ses descendants).
   */
  async findDescendantsIds(espaceId: string): Promise<string[]> {
    const query = `
      WITH RECURSIVE descendants AS (
        SELECT id FROM espaces_documentaires.espaces WHERE parent_id = $1
        UNION
        SELECT e.id FROM espaces_documentaires.espaces e
        JOIN descendants d ON e.parent_id = d.id
      )
      SELECT id FROM descendants;
    `;
    const result = await this.repo.query(query, [espaceId]);
    return result.map((r: { id: string }) => r.id);
  }

  /**
   * Calcule la profondeur d'un espace dans son arbre
   */
  async getProfondeur(espaceId: string): Promise<number> {
    const query = `
      WITH RECURSIVE ancetres AS (
        SELECT id, parent_id, 1 as niveau FROM espaces_documentaires.espaces WHERE id = $1
        UNION ALL
        SELECT e.id, e.parent_id, a.niveau + 1
        FROM espaces_documentaires.espaces e
        JOIN ancetres a ON e.id = a.parent_id
      )
      SELECT MAX(niveau) as max_prof FROM ancetres;
    `;
    const res = await this.repo.query(query, [espaceId]);
    return res[0]?.max_prof ? parseInt(res[0].max_prof, 10) : 1;
  }

  /**
   * Récupère la liste de tous les ancêtres d'un ou plusieurs espaces
   * (Point central pour l'héritage d'accès et le RAG, cf README Section 6.4)
   */
  async ancetresDe(espaceIds: string[]): Promise<Espace[]> {
    if (!espaceIds || espaceIds.length === 0) return [];

    const query = `
      WITH RECURSIVE arbre AS (
        SELECT id, parent_id FROM espaces_documentaires.espaces WHERE id = ANY($1)
        UNION
        SELECT e.id, e.parent_id
        FROM espaces_documentaires.espaces e
        JOIN arbre a ON e.id = a.parent_id
      )
      SELECT DISTINCT a.id
      FROM arbre a
      JOIN espaces_documentaires.espaces e ON e.id = a.id AND e.statut = 'actif'
      JOIN espaces_documentaires.ecoles_ref c ON c.id = e.ecole_id AND c.statut = 'active';
    `;
    const res = await this.repo.query(query, [espaceIds]);
    const ids = res.map((r: { id: string }) => r.id);
    if (ids.length === 0) return [];

    return this.repo
      .createQueryBuilder('espace')
      .whereInIds(ids)
      .leftJoinAndSelect('espace.type', 'type')
      .getMany();
  }

  /**
   * Compte le nombre de sous-espaces directs
   */
  async countSousEspaces(parentId: string): Promise<number> {
    return this.repo.count({ where: { parent_id: parentId } });
  }

  /**
   * Compte les documents et la taille totale pour un espace
   */
  async getDocumentsStats(espaceId: string): Promise<{ count: number; totalTaille: number }> {
    const res = await this.docRefRepo
      .createQueryBuilder('doc')
      .select('COUNT(doc.id)', 'count')
      .addSelect('COALESCE(SUM(doc.taille_octets), 0)', 'totalTaille')
      .where('doc.espace_id = :espaceId', { espaceId })
      .getRawOne();

    return {
      count: res ? parseInt(res.count || '0', 10) : 0,
      totalTaille: res ? parseInt(res.totalTaille || '0', 10) : 0,
    };
  }

  /**
   * Statistiques globales (pour les 4 cartes KPI du design Weave)
   */
  async getStatistiques(ecoleId?: string, ecoleIds?: string[] | null): Promise<StatistiquesEspacesDto> {
    if (ecoleIds && ecoleIds.length === 0) {
      return { total: 0, espaces_principaux: 0, sous_espaces: 0, documents: 0, ecoles_liees: 0 };
    }
    const qbTotal = this.repo.createQueryBuilder('espace');
    const qbPrincipaux = this.repo.createQueryBuilder('espace').where('espace.parent_id IS NULL');
    const qbSousEspaces = this.repo.createQueryBuilder('espace').where('espace.parent_id IS NOT NULL');
    const qbEcoles = this.repo.createQueryBuilder('espace').select('COUNT(DISTINCT espace.ecole_id)', 'count');
    const qbDocs = this.docRefRepo.createQueryBuilder('doc');

    if (ecoleId) {
      qbTotal.andWhere('espace.ecole_id = :ecoleId', { ecoleId });
      qbPrincipaux.andWhere('espace.ecole_id = :ecoleId', { ecoleId });
      qbSousEspaces.andWhere('espace.ecole_id = :ecoleId', { ecoleId });
      qbEcoles.andWhere('espace.ecole_id = :ecoleId', { ecoleId });
    }
    if (ecoleIds) {
      qbTotal.andWhere('espace.ecole_id IN (:...ecoleIds)', { ecoleIds });
      qbPrincipaux.andWhere('espace.ecole_id IN (:...ecoleIds)', { ecoleIds });
      qbSousEspaces.andWhere('espace.ecole_id IN (:...ecoleIds)', { ecoleIds });
      qbEcoles.andWhere('espace.ecole_id IN (:...ecoleIds)', { ecoleIds });
    }
    if (ecoleId || ecoleIds) {
      qbDocs.innerJoin('espaces_documentaires.espaces', 'e', 'e.id = doc.espace_id');
      if (ecoleId) qbDocs.andWhere('e.ecole_id = :ecoleId', { ecoleId });
      if (ecoleIds) qbDocs.andWhere('e.ecole_id IN (:...ecoleIds)', { ecoleIds });
    }

    const [total, principaux, sousEspaces, ecolesRes, docsRes] = await Promise.all([
      qbTotal.getCount(),
      qbPrincipaux.getCount(),
      qbSousEspaces.getCount(),
      qbEcoles.getRawOne(),
      qbDocs.getCount(),
    ]);

    return {
      total,
      espaces_principaux: principaux,
      sous_espaces: sousEspaces,
      documents: docsRes,
      ecoles_liees: ecolesRes ? parseInt(ecolesRes.count || '0', 10) : 0,
    };
  }

  /**
   * Espace système (`public` ou `ecole`) d'une école.
   */
  async findSysteme(ecoleId: string, roleSysteme: string): Promise<Espace | null> {
    return this.repo.findOne({
      where: { ecole_id: ecoleId, role_systeme: roleSysteme },
      relations: { ecole: true },
    });
  }

  /**
   * Parmi les identifiants donnés, ne garde que les espaces actifs d'écoles actives.
   */
  async idsActifs(espaceIds: string[]): Promise<string[]> {
    if (!espaceIds || espaceIds.length === 0) return [];
    const res = await this.repo.query(
      `SELECT e.id FROM espaces_documentaires.espaces e
       JOIN espaces_documentaires.ecoles_ref c ON c.id = e.ecole_id AND c.statut = 'active'
       WHERE e.id = ANY($1) AND e.statut = 'actif'`,
      [espaceIds],
    );
    return res.map((r: { id: string }) => r.id);
  }

  /**
   * Identifiants des espaces actifs d'écoles actives, pour une liste d'écoles
   * (ou pour toutes les écoles si `ecoleIds` vaut null).
   */
  async idsActifsParEcoles(ecoleIds: string[] | null): Promise<string[]> {
    if (ecoleIds && ecoleIds.length === 0) return [];
    const params: unknown[] = [];
    let filtre = '';
    if (ecoleIds) {
      params.push(ecoleIds);
      filtre = 'AND e.ecole_id = ANY($1)';
    }
    const res = await this.repo.query(
      `SELECT e.id FROM espaces_documentaires.espaces e
       JOIN espaces_documentaires.ecoles_ref c ON c.id = e.ecole_id AND c.statut = 'active'
       WHERE e.statut = 'actif' ${filtre}`,
      params,
    );
    return res.map((r: { id: string }) => r.id);
  }

  /**
   * Identifiants des espaces donnés et de tous leurs ancêtres, limités aux espaces
   * actifs d'écoles actives. Un parent inactif ne contribue pas, mais ne coupe pas
   * la chaîne au-dessus de lui : le parcours récursif ignore le statut, le filtre
   * est appliqué à la fin. La profondeur est bornée pour se protéger d'un cycle.
   */
  async idsAvecAncetresActifs(espaceIds: string[]): Promise<string[]> {
    if (!espaceIds || espaceIds.length === 0) return [];
    const res = await this.repo.query(
      `WITH RECURSIVE arbre AS (
         SELECT id, parent_id, 1 AS profondeur FROM espaces_documentaires.espaces WHERE id = ANY($1)
         UNION
         SELECT e.id, e.parent_id, a.profondeur + 1
         FROM espaces_documentaires.espaces e
         JOIN arbre a ON e.id = a.parent_id
         WHERE a.profondeur < 50
       )
       SELECT DISTINCT a.id
       FROM arbre a
       JOIN espaces_documentaires.espaces e ON e.id = a.id AND e.statut = 'actif'
       JOIN espaces_documentaires.ecoles_ref c ON c.id = e.ecole_id AND c.statut = 'active'`,
      [espaceIds],
    );
    return res.map((r: { id: string }) => r.id);
  }

  /**
   * Espaces (sans statistiques) correspondant aux identifiants donnés.
   */
  async findByIds(espaceIds: string[]): Promise<Espace[]> {
    if (!espaceIds || espaceIds.length === 0) return [];
    return this.repo
      .createQueryBuilder('espace')
      .leftJoinAndSelect('espace.ecole', 'ecole')
      .whereInIds(espaceIds)
      .getMany();
  }

  async save(espace: Espace): Promise<Espace> {
    return this.repo.save(espace);
  }

  async create(data: Partial<Espace>): Promise<Espace> {
    const ent = this.repo.create(data);
    return this.repo.save(ent);
  }

  async remove(espace: Espace): Promise<void> {
    await this.repo.remove(espace);
  }
}

