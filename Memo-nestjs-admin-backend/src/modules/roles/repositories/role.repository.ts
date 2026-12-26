import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, EntityManager, In, Repository } from 'typeorm';
import { CodeSystemeRole, Role, StatutRole } from '../entities/role.entity';
import { ModeEspace, RoleEntree, StatutEntree } from '../entities/role-entree.entity';
import { RoleEntreePermission } from '../entities/role-entree-permission.entity';
import { PermissionEntity } from '../entities/permission.entity';
import { QueryRoleDto } from '../dto/query-role.dto';

/** Entrée de rôle prête à être enregistrée. */
export interface NouvelleEntree {
  mode_espace: ModeEspace;
  espace_id: string | null;
  permissions: string[];
}

@Injectable()
export class RoleRepository {
  constructor(
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(RoleEntree) private readonly entrees: Repository<RoleEntree>,
    @InjectRepository(PermissionEntity) private readonly permissions: Repository<PermissionEntity>,
  ) {}

  // ----- Permissions -----

  async listerPermissions(): Promise<PermissionEntity[]> {
    return this.permissions.find({ order: { ordre: 'ASC' } });
  }

  // ----- Rôles -----

  /** Un rôle avec ses entrées et leurs permissions. */
  async trouverParId(id: string): Promise<Role | null> {
    return this.roles.findOne({
      where: { id },
      relations: { entrees: { permissions: true } },
    });
  }

  async trouverSysteme(code: CodeSystemeRole, ecoleId: string | null): Promise<Role | null> {
    const qb = this.roles
      .createQueryBuilder('role')
      .leftJoinAndSelect('role.entrees', 'entree')
      .leftJoinAndSelect('entree.permissions', 'perm')
      .where('role.code_systeme = :code', { code });
    if (ecoleId) {
      qb.andWhere('role.ecole_id = :ecoleId', { ecoleId });
    } else {
      qb.andWhere('role.ecole_id IS NULL');
    }
    return qb.getOne();
  }

  /**
   * Liste paginée. `ecoleIds` restreint aux écoles de l'appelant (null = toutes) ;
   * les rôles d'administration système (sans école) sont ajoutés si demandé.
   */
  async lister(query: QueryRoleDto, ecoleIds: string[] | null): Promise<[Role[], number]> {
    const page = query.page || 1;
    const limit = query.limit || 10;

    const qb = this.roles
      .createQueryBuilder('role')
      .leftJoinAndSelect('role.entrees', 'entree')
      .leftJoinAndSelect('entree.permissions', 'perm');

    qb.andWhere(
      new Brackets((w) => {
        if (ecoleIds === null) {
          w.where('role.ecole_id IS NOT NULL');
        } else if (ecoleIds.length > 0) {
          w.where('role.ecole_id IN (:...ecoleIds)', { ecoleIds });
        } else {
          w.where('1 = 0');
        }
        if (query.inclure_systeme !== false && !query.ecole_id) {
          w.orWhere('role.ecole_id IS NULL');
        }
      }),
    );

    if (query.ecole_id) {
      qb.andWhere('role.ecole_id = :ecoleId', { ecoleId: query.ecole_id });
    }
    if (query.statut) {
      qb.andWhere('role.statut = :statut', { statut: query.statut });
    }
    if (query.recherche?.trim()) {
      qb.andWhere(
        "(LOWER(role.nom) LIKE :r OR LOWER(COALESCE(role.description, '')) LIKE :r)",
        { r: `%${query.recherche.trim().toLowerCase()}%` },
      );
    }

    qb.orderBy('role.ecole_id', 'ASC', 'NULLS FIRST')
      .addOrderBy('role.nom', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    return qb.getManyAndCount();
  }

  /** Rôles actifs d'une école (pour l'attribution à un utilisateur). */
  async listerActifsDeEcole(ecoleId: string): Promise<Role[]> {
    return this.roles.find({
      where: { ecole_id: ecoleId, statut: StatutRole.ACTIF },
      relations: { entrees: { permissions: true } },
      order: { nom: 'ASC' },
    });
  }

  async nomExiste(ecoleId: string, nom: string, saufId?: string): Promise<boolean> {
    const qb = this.roles
      .createQueryBuilder('role')
      .where('role.ecole_id = :ecoleId', { ecoleId })
      .andWhere('LOWER(role.nom) = LOWER(:nom)', { nom: nom.trim() });
    if (saufId) {
      qb.andWhere('role.id <> :saufId', { saufId });
    }
    return (await qb.getCount()) > 0;
  }

  async enregistrerRole(role: Partial<Role>, manager?: EntityManager): Promise<Role> {
    const repo = manager ? manager.getRepository(Role) : this.roles;
    return repo.save(repo.create(role));
  }

  /** Remplace toutes les entrées d'un rôle (dans la transaction fournie). */
  async remplacerEntrees(roleId: string, entrees: NouvelleEntree[], manager: EntityManager): Promise<void> {
    await manager.getRepository(RoleEntree).delete({ role_id: roleId });
    let ordre = 0;
    for (const e of entrees) {
      const entree = await manager.getRepository(RoleEntree).save(
        manager.getRepository(RoleEntree).create({
          role_id: roleId,
          mode_espace: e.mode_espace,
          espace_id: e.espace_id,
          statut: StatutEntree.VALIDE,
          ordre: ordre++,
        }),
      );
      const lignes = e.permissions.map((code) =>
        manager.getRepository(RoleEntreePermission).create({
          entree_id: entree.id,
          permission_code: code,
        }),
      );
      await manager.getRepository(RoleEntreePermission).save(lignes);
    }
  }

  async supprimerRole(id: string): Promise<void> {
    await this.roles.delete({ id });
  }

  async mettreAJourStatut(id: string, statut: StatutRole): Promise<void> {
    await this.roles.update({ id }, { statut });
  }

  // ----- Entrées (réactions aux événements des espaces) -----

  async entreesSurEspace(espaceId: string): Promise<RoleEntree[]> {
    return this.entrees.find({ where: { espace_id: espaceId } });
  }

  async entreesInvalides(): Promise<RoleEntree[]> {
    return this.entrees.find({ where: { statut: StatutEntree.INVALIDE } });
  }

  async marquerEntreesInvalides(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.entrees.update({ id: In(ids) }, { statut: StatutEntree.INVALIDE });
  }

  async supprimerEntrees(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.entrees.delete({ id: In(ids) });
  }

  /** Transaction sur la source de données du module. */
  async transaction<T>(travail: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.roles.manager.transaction(travail);
  }
}
