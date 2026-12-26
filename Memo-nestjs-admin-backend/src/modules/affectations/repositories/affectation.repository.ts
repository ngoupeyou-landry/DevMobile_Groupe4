import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, Not, Repository } from 'typeorm';
import { Attribution, StatutAffectation } from '../entities/attribution.entity';
import { Affectation } from '../entities/affectation.entity';

const STATUTS_EN_COURS = [StatutAffectation.ACTIVE, StatutAffectation.SUSPENDUE];

/** Ligne d'affectation à créer. */
export interface LigneVoulue {
  espace_id: string | null;
  ecole_id: string | null;
  permission_code: string;
}

@Injectable()
export class AffectationRepository {
  constructor(
    @InjectRepository(Attribution) private readonly attributions: Repository<Attribution>,
    @InjectRepository(Affectation) private readonly affectations: Repository<Affectation>,
  ) {}

  private repoAttributions(manager?: EntityManager): Repository<Attribution> {
    return manager ? manager.getRepository(Attribution) : this.attributions;
  }

  private repoAffectations(manager?: EntityManager): Repository<Affectation> {
    return manager ? manager.getRepository(Affectation) : this.affectations;
  }

  async transaction<T>(travail: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.attributions.manager.transaction(travail);
  }

  // ----- Attributions -----

  async trouverAttribution(id: string): Promise<Attribution | null> {
    return this.attributions.findOne({ where: { id } });
  }

  async attributionsDe(utilisateurId: string, statuts?: StatutAffectation[]): Promise<Attribution[]> {
    return this.attributions.find({
      where: { utilisateur_id: utilisateurId, ...(statuts ? { statut: In(statuts) } : {}) },
      relations: { affectations: true },
      order: { cree_a: 'ASC' },
    });
  }

  async attributionsEnCoursDe(utilisateurIds: string[]): Promise<Attribution[]> {
    if (utilisateurIds.length === 0) return [];
    return this.attributions.find({
      where: { utilisateur_id: In(utilisateurIds), statut: In(STATUTS_EN_COURS) },
      order: { cree_a: 'ASC' },
    });
  }

  async attributionsActivesDuRole(roleId: string): Promise<Attribution[]> {
    return this.attributions.find({ where: { role_id: roleId, statut: StatutAffectation.ACTIVE } });
  }

  async attributionsSurEspaceVariable(espaceId: string): Promise<Attribution[]> {
    return this.attributions.find({ where: { espace_variable_id: espaceId, statut: In(STATUTS_EN_COURS) } });
  }

  async compterAttributionsEnCours(roleId: string): Promise<number> {
    return this.attributions.count({ where: { role_id: roleId, statut: In(STATUTS_EN_COURS) } });
  }

  async compterAttributionsActivesAvecVariable(roleId: string, espaceId: string | null): Promise<number> {
    return this.attributions.count({
      where: {
        role_id: roleId,
        statut: StatutAffectation.ACTIVE,
        espace_variable_id: espaceId ?? Not(IsNull()),
      },
    });
  }

  async existeAttributionEnCours(
    utilisateurId: string,
    roleId: string,
    espaceVariableId: string | null,
  ): Promise<boolean> {
    const n = await this.attributions.count({
      where: {
        utilisateur_id: utilisateurId,
        role_id: roleId,
        espace_variable_id: espaceVariableId ?? IsNull(),
        statut: In(STATUTS_EN_COURS),
      },
    });
    return n > 0;
  }

  async compterAttributionsSystemeEnCours(code: string, utilisateurId?: string): Promise<number> {
    return this.attributions.count({
      where: {
        role_code_systeme: code,
        statut: In(STATUTS_EN_COURS),
        ...(utilisateurId ? { utilisateur_id: utilisateurId } : {}),
      },
    });
  }

  /** Utilisateurs distincts titulaires d'une attribution active d'un rôle système. */
  async utilisateursAvecRoleSysteme(code: string): Promise<string[]> {
    const lignes = await this.attributions
      .createQueryBuilder('a')
      .select('DISTINCT a.utilisateur_id', 'utilisateur_id')
      .where('a.role_code_systeme = :code', { code })
      .andWhere('a.statut = :statut', { statut: StatutAffectation.ACTIVE })
      .getRawMany<{ utilisateur_id: string }>();
    return lignes.map((l) => l.utilisateur_id);
  }

  /**
   * Administrateurs à exclure du quota d'une école : Administrateurs de cette école et
   * Administrateurs de plateforme (attributions actives).
   */
  async administrateursDeEcole(ecoleId: string, codeAdminEcole: string, codeAdminPlateforme: string): Promise<string[]> {
    const lignes = await this.attributions
      .createQueryBuilder('a')
      .select('DISTINCT a.utilisateur_id', 'utilisateur_id')
      .where('a.statut = :statut', { statut: StatutAffectation.ACTIVE })
      .andWhere(
        '((a.role_code_systeme = :adminEcole AND a.ecole_id = :ecoleId) OR a.role_code_systeme = :adminPlateforme)',
        { adminEcole: codeAdminEcole, adminPlateforme: codeAdminPlateforme, ecoleId },
      )
      .getRawMany<{ utilisateur_id: string }>();
    return lignes.map((l) => l.utilisateur_id);
  }

  async enregistrerAttribution(attribution: Partial<Attribution>, manager?: EntityManager): Promise<Attribution> {
    const repo = this.repoAttributions(manager);
    return repo.save(repo.create(attribution));
  }

  async changerStatutAttributions(
    ids: string[],
    statut: StatutAffectation,
    manager?: EntityManager,
    revoqueePar?: string | null,
  ): Promise<void> {
    if (ids.length === 0) return;
    const changements: Partial<Attribution> = { statut };
    if (statut === StatutAffectation.REVOQUEE) {
      changements.revoquee_a = new Date();
      changements.revoquee_par = revoqueePar ?? null;
    }
    await this.repoAttributions(manager).update({ id: In(ids) }, changements);
  }

  // ----- Affectations -----

  async lignesDeAttribution(attributionId: string, statuts: StatutAffectation[], manager?: EntityManager): Promise<Affectation[]> {
    return this.repoAffectations(manager).find({
      where: { attribution_id: attributionId, statut: In(statuts) },
    });
  }

  async lignesActivesDe(utilisateurId: string): Promise<Affectation[]> {
    return this.affectations.find({
      where: { utilisateur_id: utilisateurId, statut: StatutAffectation.ACTIVE },
    });
  }

  async creerLignes(
    attribution: Attribution,
    lignes: LigneVoulue[],
    manager?: EntityManager,
  ): Promise<void> {
    if (lignes.length === 0) return;
    const repo = this.repoAffectations(manager);
    await repo.save(
      lignes.map((l) =>
        repo.create({
          attribution_id: attribution.id,
          utilisateur_id: attribution.utilisateur_id,
          espace_id: l.espace_id,
          ecole_id: l.ecole_id,
          permission_code: l.permission_code,
          role_source_id: attribution.role_id,
          statut: StatutAffectation.ACTIVE,
        }),
      ),
    );
  }

  async changerStatutLignes(ids: string[], statut: StatutAffectation, manager?: EntityManager): Promise<void> {
    if (ids.length === 0) return;
    await this.repoAffectations(manager).update({ id: In(ids) }, { statut });
  }

  /** Change le statut de toutes les lignes des attributions données ayant l'un des statuts `depuis`. */
  async changerStatutLignesDesAttributions(
    attributionIds: string[],
    depuis: StatutAffectation[],
    vers: StatutAffectation,
    manager?: EntityManager,
  ): Promise<void> {
    if (attributionIds.length === 0) return;
    await this.repoAffectations(manager).update(
      { attribution_id: In(attributionIds), statut: In(depuis) },
      { statut: vers },
    );
  }

  async lignesEnCoursSurEspace(espaceId: string): Promise<Affectation[]> {
    return this.affectations.find({ where: { espace_id: espaceId, statut: In(STATUTS_EN_COURS) } });
  }

  async compterLignesActives(roleId: string, espaceId: string): Promise<number> {
    return this.affectations.count({
      where: { role_source_id: roleId, espace_id: espaceId, statut: StatutAffectation.ACTIVE },
    });
  }
}
