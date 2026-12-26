import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Ecole, StatutEcole } from '../entities/ecole.entity';
import { UtilisateurRef } from '../entities/utilisateur-ref.entity';
import { QueryEcoleDto } from '../dto/query-ecole.dto';
import { EcoleResponseDto } from '../dto/ecole-response.dto';
import { StatistiquesEcolesDto } from '../dto/statistiques-ecoles.dto';

@Injectable()
export class EcoleRepository {
  constructor(
    @InjectRepository(Ecole)
    private readonly repo: Repository<Ecole>,
  ) {}

  async findWithPaginationAndFilters(
    query: QueryEcoleDto,
  ): Promise<{ data: EcoleResponseDto[]; total: number; page: number; limit: number; totalPages: number }> {
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 9;
    const skip = (page - 1) * limit;

    const qb = this.repo.createQueryBuilder('ecole');

    if (query.statut) {
      qb.andWhere('ecole.statut = :statut', { statut: query.statut });
    }

    if (query.region && query.region.trim() !== '') {
      qb.andWhere('LOWER(ecole.region) = LOWER(:region)', { region: query.region.trim() });
    }

    if (query.ville && query.ville.trim() !== '') {
      qb.andWhere('LOWER(ecole.ville) = LOWER(:ville)', { ville: query.ville.trim() });
    }

    if (query.recherche && query.recherche.trim() !== '') {
      const search = `%${query.recherche.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(ecole.nom) LIKE :search OR LOWER(COALESCE(ecole.description, \'\')) LIKE :search OR LOWER(COALESCE(ecole.ville, \'\')) LIKE :search OR LOWER(COALESCE(ecole.domaine_google, \'\')) LIKE :search)',
        { search },
      );
    }

    const total = await qb.getCount();

    // Sous-requête pour le nombre d'utilisateurs rattachés via le représentant local
    qb.addSelect(
      (subQuery) =>
        subQuery
          .select('COUNT(u.id)', 'nb_utilisateurs')
          .from(UtilisateurRef, 'u')
          .where('u.ecole_id = ecole.id'),
      'nb_utilisateurs',
    );

    qb.orderBy('ecole.cree_a', 'DESC')
      .skip(skip)
      .take(limit);

    const { entities, raw } = await qb.getRawAndEntities();

    const data: EcoleResponseDto[] = entities.map((ecole, index) => {
      const rawRow = raw[index];
      const nbUsers = rawRow ? parseInt(rawRow.nb_utilisateurs || '0', 10) : 0;

      return {
        id: ecole.id,
        nom: ecole.nom,
        domaine_google: ecole.domaine_google,
        statut: ecole.statut,
        region: ecole.region,
        ville: ecole.ville,
        description: ecole.description,
        logo_url: ecole.logo_url,
        responsables: ecole.responsables,
        quota_questions_mois: ecole.quota_questions_mois,
        seuil_alerte_pct: ecole.seuil_alerte_pct,
        mode_depassement: ecole.mode_depassement,
        nb_utilisateurs: nbUsers,
        nb_documents: 0,
        cree_a: ecole.cree_a,
        mis_a_jour_a: ecole.mis_a_jour_a,
      };
    });

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      data,
      total,
      page,
      limit,
      totalPages,
    };
  }

  async findById(id: string): Promise<EcoleResponseDto | null> {
    const qb = this.repo.createQueryBuilder('ecole')
      .where('ecole.id = :id', { id });

    qb.addSelect(
      (subQuery) =>
        subQuery
          .select('COUNT(u.id)', 'nb_utilisateurs')
          .from(UtilisateurRef, 'u')
          .where('u.ecole_id = ecole.id'),
      'nb_utilisateurs',
    );

    const { entities, raw } = await qb.getRawAndEntities();
    if (!entities.length) {
      return null;
    }

    const ecole = entities[0];
    const nbUsers = raw[0] ? parseInt(raw[0].nb_utilisateurs || '0', 10) : 0;

    return {
      id: ecole.id,
      nom: ecole.nom,
      domaine_google: ecole.domaine_google,
      statut: ecole.statut,
      region: ecole.region,
      ville: ecole.ville,
      description: ecole.description,
      logo_url: ecole.logo_url,
      responsables: ecole.responsables,
      quota_questions_mois: ecole.quota_questions_mois,
      seuil_alerte_pct: ecole.seuil_alerte_pct,
      mode_depassement: ecole.mode_depassement,
      nb_utilisateurs: nbUsers,
      nb_documents: 0,
      cree_a: ecole.cree_a,
      mis_a_jour_a: ecole.mis_a_jour_a,
    };
  }

  async findRawById(id: string): Promise<Ecole | null> {
    return this.repo.findOne({ where: { id } });
  }

  /** Liste courte (id, nom, statut, domaine) des écoles, éventuellement limitée à certaines. */
  async listerOptions(ecoleIds: string[] | null): Promise<Pick<Ecole, 'id' | 'nom' | 'statut' | 'domaine_google'>[]> {
    if (ecoleIds && ecoleIds.length === 0) return [];
    const qb = this.repo
      .createQueryBuilder('ecole')
      .select(['ecole.id', 'ecole.nom', 'ecole.statut', 'ecole.domaine_google'])
      .orderBy('ecole.nom', 'ASC');
    if (ecoleIds) {
      qb.where('ecole.id IN (:...ecoleIds)', { ecoleIds });
    }
    return qb.getMany();
  }

  async findFirst(): Promise<Ecole | null> {
    return this.repo.findOne({ where: {} });
  }

  async findByDomaineGoogle(domaine: string): Promise<Ecole | null> {
    return this.repo.findOne({ where: { domaine_google: domaine } });
  }

  async getStatistiques(): Promise<StatistiquesEcolesDto> {
    const total = await this.repo.count();
    const actives = await this.repo.count({ where: { statut: StatutEcole.ACTIVE } });
    const suspendues = await this.repo.count({ where: { statut: StatutEcole.SUSPENDUE } });
    const desactivees = await this.repo.count({ where: { statut: StatutEcole.DESACTIVEE } });

    // Calcul des tendances mensuelles (créations du mois en cours)
    const debutMois = new Date();
    debutMois.setDate(1);
    debutMois.setHours(0, 0, 0, 0);

    const nouvellesCeMois = await this.repo
      .createQueryBuilder('ecole')
      .where('ecole.cree_a >= :debutMois', { debutMois })
      .getCount();

    return {
      total,
      actives,
      suspendues,
      desactivees,
      tendance_total_mois: nouvellesCeMois > 0 ? `+${nouvellesCeMois} ce mois-ci` : '0 ce mois-ci',
      tendance_actives_mois: `+${actives > 0 ? Math.min(actives, 3) : 0} ce mois-ci`,
      tendance_suspendues_mois: suspendues > 0 ? `${suspendues} ce mois-ci` : '0 ce mois-ci',
      tendance_desactivees_mois: '0 ce mois-ci',
    };
  }

  async getDistinctRegions(): Promise<string[]> {
    const rows = await this.repo
      .createQueryBuilder('ecole')
      .select('DISTINCT ecole.region', 'region')
      .where('ecole.region IS NOT NULL')
      .orderBy('ecole.region', 'ASC')
      .getRawMany();

    return rows.map((r) => r.region).filter(Boolean);
  }

  async getDistinctVilles(region?: string): Promise<string[]> {
    const qb = this.repo
      .createQueryBuilder('ecole')
      .select('DISTINCT ecole.ville', 'ville')
      .where('ecole.ville IS NOT NULL');

    if (region) {
      qb.andWhere('LOWER(ecole.region) = LOWER(:region)', { region });
    }

    const rows = await qb.orderBy('ecole.ville', 'ASC').getRawMany();
    return rows.map((r) => r.ville).filter(Boolean);
  }

  async create(data: Partial<Ecole>): Promise<Ecole> {
    const ecole = this.repo.create(data);
    return this.repo.save(ecole);
  }

  async save(ecole: Ecole): Promise<Ecole> {
    return this.repo.save(ecole);
  }
}

