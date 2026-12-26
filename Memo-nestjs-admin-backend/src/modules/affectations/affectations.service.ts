import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EntityManager } from 'typeorm';
import { AffectationRepository, LigneVoulue } from './repositories/affectation.repository';
import { Attribution, StatutAffectation } from './entities/attribution.entity';
import { ProfilUtilisateur, ProfilUtilisateurPortRegistre } from './services/profil-utilisateur.port';
import { AttributionResponseDto } from './dto/attribution-response.dto';
import {
  CodeSystemeRole,
  DefinitionRole,
  ModeEspace,
  RolesService,
  StatutEntree,
  StatutRole,
  UsageRolePortRegistre,
} from '../roles';
import { EspacesDocumentairesService, StatutEspace } from '../espaces-documentaires';
import {
  PerimetreAppelant,
  ecolesPour,
  exigerDansEcole,
} from '../../shared/acces/perimetre';
import { Permission } from '../../shared/enums/permission.enum';
import { EVENEMENTS, EvenementAffectation } from '../../shared/events/noms-evenements';

/** Demande d'attribution d'un rôle à une personne. */
export interface DemandeAttribution {
  utilisateurId: string;
  roleId: string;
  espaceVariableId?: string | null;
  permissionsExclues?: string[];
  auteurId?: string | null;
  /**
   * Profil déjà connu de l'appelant. Obligatoire quand le compte vient d'être créé dans la
   * même transaction (il n'est pas encore visible hors de celle-ci).
   */
  profil?: ProfilUtilisateur;
}

const MESSAGE_ROLE_INTROUVABLE = 'Rôle introuvable';
const MESSAGE_ATTRIBUTION_INTROUVABLE = 'Attribution introuvable';

@Injectable()
export class AffectationsService implements OnModuleInit {
  private readonly logger = new Logger(AffectationsService.name);

  constructor(
    private readonly repository: AffectationRepository,
    private readonly rolesService: RolesService,
    private readonly espacesService: EspacesDocumentairesService,
    private readonly profils: ProfilUtilisateurPortRegistre,
    private readonly usageRole: UsageRolePortRegistre,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /** Implémentation de USAGE_ROLE_PORT, défini par le module Rôles. */
  onModuleInit(): void {
    this.usageRole.enregistrer({
      compterAttributionsActives: (roleId) => this.repository.compterAttributionsEnCours(roleId),
      compterUsageEntree: (roleId, mode, espaceId) => this.compterUsageEntree(roleId, mode, espaceId),
    });
  }

  // ---------------------------------------------------------------------------
  // Attribuer et retirer un rôle
  // ---------------------------------------------------------------------------

  /**
   * Attribue un rôle depuis le portail, dans sa propre transaction.
   * `perimetre` vaut null pour un appel interne (script d'amorçage).
   */
  async attribuer(demande: DemandeAttribution, perimetre: PerimetreAppelant | null): Promise<AttributionResponseDto> {
    const attribution = await this.repository.transaction((manager) =>
      this.attribuerDansTransaction(demande, perimetre, manager),
    );
    this.signalerAttributionCreee(attribution);
    const [reponse] = await this.versReponses([attribution]);
    return reponse;
  }

  /**
   * Matérialise un rôle pour une personne dans la transaction fournie : une affectation par
   * couple (espace, permission), sans les permissions exclues. L'appelant doit appeler
   * `signalerAttributionCreee` après la validation de la transaction.
   */
  async attribuerDansTransaction(
    demande: DemandeAttribution,
    perimetre: PerimetreAppelant | null,
    manager: EntityManager,
  ): Promise<Attribution> {
    const profil = demande.profil ?? (await this.profils.obtenirProfil(demande.utilisateurId));
    if (!profil || profil.supprime) {
      throw new NotFoundException('Utilisateur introuvable');
    }
    if (profil.statut === 'suspendu') {
      throw new BadRequestException('Impossible d’attribuer un rôle à un compte suspendu.');
    }

    // Le rôle est relu au moment de la validation, jamais à l'ouverture du formulaire
    const role = await this.rolesService.obtenirDefinition(demande.roleId);
    if (!role) {
      throw new NotFoundException(MESSAGE_ROLE_INTROUVABLE);
    }
    if (role.statut !== StatutRole.ACTIF) {
      throw new BadRequestException(`Le rôle « ${role.nom} » est archivé : il ne peut plus être attribué.`);
    }

    const ecoleAttribution = this.ecoleDeAttribution(role, profil);
    this.verifierDroitAttribuer(role, ecoleAttribution, perimetre);

    if (role.code_systeme === CodeSystemeRole.ADMIN_ECOLE) {
      const existantes = await this.repository.compterAttributionsSystemeEnCours(
        CodeSystemeRole.ADMIN_ECOLE,
        profil.id,
      );
      if (existantes > 0) {
        throw new ConflictException('Cette personne est déjà Administrateur de son école.');
      }
    }

    const aVariable = role.entrees.some((e) => e.mode_espace === ModeEspace.VARIABLE);
    const espaceVariableId = aVariable ? (demande.espaceVariableId ?? null) : null;
    if (aVariable) {
      await this.verifierEspaceVariable(espaceVariableId, role);
    }

    if (await this.repository.existeAttributionEnCours(profil.id, role.id, espaceVariableId)) {
      throw new ConflictException('Ce rôle est déjà attribué à cette personne sur cet espace.');
    }

    const exclues = [...new Set(demande.permissionsExclues ?? [])];
    const permissionsDuRole = new Set(role.entrees.flatMap((e) => e.permissions));
    const inconnues = exclues.filter((p) => !permissionsDuRole.has(p));
    if (inconnues.length > 0) {
      throw new BadRequestException(`Permissions à retirer absentes du rôle : ${inconnues.join(', ')}.`);
    }

    const brouillon = { espace_variable_id: espaceVariableId, permissions_exclues: exclues };
    const lignes = await this.calculerLignes(role, brouillon, profil, true);
    if (lignes.length === 0) {
      throw new BadRequestException('Après retrait des permissions, ce rôle n’accorderait aucun droit.');
    }

    const attribution = await this.repository.enregistrerAttribution(
      {
        utilisateur_id: profil.id,
        role_id: role.id,
        role_code_systeme: role.code_systeme,
        role_nom: role.nom,
        ecole_id: ecoleAttribution,
        espace_variable_id: espaceVariableId,
        permissions_exclues: exclues,
        statut: StatutAffectation.ACTIVE,
        attribuee_par: demande.auteurId ?? null,
      },
      manager,
    );
    await this.repository.creerLignes(attribution, lignes, manager);
    this.logger.log(`Rôle « ${role.nom} » attribué à ${profil.id} (${lignes.length} affectation(s))`);
    return attribution;
  }

  /** Événements à émettre une fois la transaction de création validée. */
  signalerAttributionCreee(attribution: Attribution): void {
    this.emettre(EVENEMENTS.AFFECTATION_MODIFIEE, attribution, 'attribution_creee');
    this.emettre(EVENEMENTS.AFFECTATION_AUDIT, attribution, 'attribution_creee');
  }

  /** Retire un rôle à une personne : l'attribution et ses affectations sont révoquées. */
  async revoquer(attributionId: string, perimetre: PerimetreAppelant, auteurId?: string): Promise<void> {
    const attribution = await this.repository.trouverAttribution(attributionId);
    if (!attribution || !this.attributionVisible(attribution, perimetre)) {
      throw new NotFoundException(MESSAGE_ATTRIBUTION_INTROUVABLE);
    }
    if (attribution.role_code_systeme === CodeSystemeRole.ADMIN_PLATEFORME) {
      if (!perimetre.estAdminPlateforme) {
        throw new ForbiddenException('Seul un administrateur de plateforme peut retirer ce rôle.');
      }
      const admins = await this.repository.utilisateursAvecRoleSysteme(CodeSystemeRole.ADMIN_PLATEFORME);
      if (attribution.statut === StatutAffectation.ACTIVE && admins.length <= 1) {
        throw new BadRequestException('Impossible de retirer le dernier administrateur de plateforme.');
      }
    }
    if (attribution.statut === StatutAffectation.REVOQUEE) {
      return;
    }

    await this.repository.transaction(async (manager) => {
      await this.repository.changerStatutAttributions([attribution.id], StatutAffectation.REVOQUEE, manager, auteurId);
      await this.repository.changerStatutLignesDesAttributions(
        [attribution.id],
        [StatutAffectation.ACTIVE, StatutAffectation.SUSPENDUE, StatutAffectation.INVALIDEE],
        StatutAffectation.REVOQUEE,
        manager,
      );
    });
    this.logger.log(`Attribution ${attribution.id} (${attribution.role_nom}) révoquée`);
    this.emettre(EVENEMENTS.AFFECTATION_REVOQUEE, attribution, 'attribution_revoquee', auteurId);
    this.emettre(EVENEMENTS.AFFECTATION_AUDIT, attribution, 'attribution_revoquee', auteurId);
  }

  // ---------------------------------------------------------------------------
  // Lecture pour le portail
  // ---------------------------------------------------------------------------

  async listerAttributions(
    utilisateurId: string,
    perimetre: PerimetreAppelant,
    inclureRevoquees = false,
  ): Promise<AttributionResponseDto[]> {
    const profil = await this.profils.obtenirProfil(utilisateurId);
    if (!profil || profil.supprime) {
      throw new NotFoundException('Utilisateur introuvable');
    }
    const statuts = inclureRevoquees
      ? undefined
      : [StatutAffectation.ACTIVE, StatutAffectation.SUSPENDUE, StatutAffectation.INVALIDEE];
    const attributions = (await this.repository.attributionsDe(utilisateurId, statuts)).filter((a) =>
      this.attributionVisible(a, perimetre),
    );
    return this.versReponses(attributions);
  }

  // ---------------------------------------------------------------------------
  // Informations pour les autres modules (Utilisateurs, Auth)
  // ---------------------------------------------------------------------------

  /** Rôles en cours (actifs ou suspendus) de plusieurs personnes, pour l'affichage des listes. */
  async resumeRoles(
    utilisateurIds: string[],
  ): Promise<Map<string, { attribution_id: string; nom: string; code_systeme: string | null; statut: string; ecole_id: string | null }[]>> {
    const resultat = new Map<string, { attribution_id: string; nom: string; code_systeme: string | null; statut: string; ecole_id: string | null }[]>();
    for (const a of await this.repository.attributionsEnCoursDe(utilisateurIds)) {
      const liste = resultat.get(a.utilisateur_id) ?? [];
      liste.push({
        attribution_id: a.id,
        nom: a.role_nom,
        code_systeme: a.role_code_systeme,
        statut: a.statut,
        ecole_id: a.ecole_id,
      });
      resultat.set(a.utilisateur_id, liste);
    }
    return resultat;
  }

  async estAdminPlateforme(utilisateurId: string): Promise<boolean> {
    const n = await this.repository.compterAttributionsSystemeEnCours(CodeSystemeRole.ADMIN_PLATEFORME, utilisateurId);
    return n > 0;
  }

  /** Administrateurs exclus du quota d'une école (Administrateurs école et plateforme). */
  async administrateursDeEcole(ecoleId: string): Promise<string[]> {
    return this.repository.administrateursDeEcole(
      ecoleId,
      CodeSystemeRole.ADMIN_ECOLE,
      CodeSystemeRole.ADMIN_PLATEFORME,
    );
  }

  /** Nombre d'administrateurs de plateforme actifs, sans compter la personne indiquée. */
  async compterAutresAdminsPlateforme(utilisateurId: string): Promise<number> {
    const admins = await this.repository.utilisateursAvecRoleSysteme(CodeSystemeRole.ADMIN_PLATEFORME);
    const actifs: string[] = [];
    for (const id of admins) {
      if (id === utilisateurId) continue;
      const profil = await this.profils.obtenirProfil(id);
      if (profil && !profil.supprime && profil.statut !== 'suspendu') actifs.push(id);
    }
    return actifs.length;
  }

  // ---------------------------------------------------------------------------
  // Réactions aux événements
  // ---------------------------------------------------------------------------

  /** `role.updated` : recalcul des attributions actives issues de ce rôle. */
  async surRoleModifie(roleId: string): Promise<void> {
    const attributions = await this.repository.attributionsActivesDuRole(roleId);
    for (const attribution of attributions) {
      try {
        const change = await this.recalculer(attribution);
        if (change) {
          this.emettre(EVENEMENTS.AFFECTATION_MODIFIEE, attribution, 'recalcul_role');
          this.emettre(EVENEMENTS.AFFECTATION_AUDIT, attribution, 'recalcul_role');
        }
      } catch (err: any) {
        this.logger.error(`Recalcul impossible pour l'attribution ${attribution.id} : ${err?.message}`);
      }
    }
  }

  /** `espace.deleted` : les affectations de l'espace sont révoquées. */
  async surEspaceSupprime(espaceId: string): Promise<void> {
    const attributionsVariables = await this.repository.attributionsSurEspaceVariable(espaceId);
    const lignes = await this.repository.lignesEnCoursSurEspace(espaceId);
    if (attributionsVariables.length === 0 && lignes.length === 0) return;

    await this.repository.transaction(async (manager) => {
      await this.repository.changerStatutLignes(lignes.map((l) => l.id), StatutAffectation.REVOQUEE, manager);
      const ids = attributionsVariables.map((a) => a.id);
      await this.repository.changerStatutAttributions(ids, StatutAffectation.REVOQUEE, manager);
      await this.repository.changerStatutLignesDesAttributions(
        ids,
        [StatutAffectation.ACTIVE, StatutAffectation.SUSPENDUE, StatutAffectation.INVALIDEE],
        StatutAffectation.REVOQUEE,
        manager,
      );
    });

    const utilisateurs = new Set([...lignes.map((l) => l.utilisateur_id), ...attributionsVariables.map((a) => a.utilisateur_id)]);
    for (const utilisateurId of utilisateurs) {
      const charge: EvenementAffectation = { utilisateurId, espaceIds: [espaceId], action: 'espace_supprime' };
      this.eventEmitter.emit(EVENEMENTS.AFFECTATION_REVOQUEE, charge);
      this.eventEmitter.emit(EVENEMENTS.AFFECTATION_AUDIT, charge);
    }
  }

  /** `utilisateur.suspendu` : toutes ses affectations actives sont suspendues, sans suppression. */
  async surUtilisateurSuspendu(utilisateurId: string): Promise<void> {
    const actives = await this.repository.attributionsDe(utilisateurId, [StatutAffectation.ACTIVE]);
    if (actives.length === 0) return;
    const ids = actives.map((a) => a.id);
    await this.repository.transaction(async (manager) => {
      await this.repository.changerStatutAttributions(ids, StatutAffectation.SUSPENDUE, manager);
      await this.repository.changerStatutLignesDesAttributions(
        ids,
        [StatutAffectation.ACTIVE],
        StatutAffectation.SUSPENDUE,
        manager,
      );
    });
    const charge: EvenementAffectation = { utilisateurId, action: 'compte_suspendu' };
    this.eventEmitter.emit(EVENEMENTS.AFFECTATION_SUSPENDUE, charge);
    this.eventEmitter.emit(EVENEMENTS.AFFECTATION_AUDIT, charge);
  }

  /**
   * `utilisateur.reactive` : les attributions suspendues redeviennent actives, puis sont
   * recalculées sur la version actuelle du rôle. Celles révoquées pendant la suspension
   * ne reviennent pas.
   */
  async surUtilisateurReactive(utilisateurId: string): Promise<void> {
    const suspendues = await this.repository.attributionsDe(utilisateurId, [StatutAffectation.SUSPENDUE]);
    if (suspendues.length === 0) return;
    const ids = suspendues.map((a) => a.id);
    await this.repository.transaction(async (manager) => {
      await this.repository.changerStatutAttributions(ids, StatutAffectation.ACTIVE, manager);
      await this.repository.changerStatutLignesDesAttributions(
        ids,
        [StatutAffectation.SUSPENDUE],
        StatutAffectation.ACTIVE,
        manager,
      );
    });
    for (const attribution of suspendues) {
      attribution.statut = StatutAffectation.ACTIVE;
      try {
        await this.recalculer(attribution);
      } catch (err: any) {
        this.logger.error(`Recalcul à la réactivation impossible (${attribution.id}) : ${err?.message}`);
      }
    }
    const charge: EvenementAffectation = { utilisateurId, action: 'compte_reactive' };
    this.eventEmitter.emit(EVENEMENTS.AFFECTATION_MODIFIEE, charge);
    this.eventEmitter.emit(EVENEMENTS.AFFECTATION_AUDIT, charge);
  }

  /** `utilisateur.supprime` : toutes ses attributions et affectations sont révoquées. */
  async surUtilisateurSupprime(utilisateurId: string): Promise<void> {
    const enCours = await this.repository.attributionsDe(utilisateurId, [
      StatutAffectation.ACTIVE,
      StatutAffectation.SUSPENDUE,
      StatutAffectation.INVALIDEE,
    ]);
    if (enCours.length === 0) return;
    const ids = enCours.map((a) => a.id);
    await this.repository.transaction(async (manager) => {
      await this.repository.changerStatutAttributions(ids, StatutAffectation.REVOQUEE, manager);
      await this.repository.changerStatutLignesDesAttributions(
        ids,
        [StatutAffectation.ACTIVE, StatutAffectation.SUSPENDUE, StatutAffectation.INVALIDEE],
        StatutAffectation.REVOQUEE,
        manager,
      );
    });
    const charge: EvenementAffectation = { utilisateurId, action: 'compte_supprime' };
    this.eventEmitter.emit(EVENEMENTS.AFFECTATION_REVOQUEE, charge);
    this.eventEmitter.emit(EVENEMENTS.AFFECTATION_AUDIT, charge);
  }

  // ---------------------------------------------------------------------------
  // Calculs internes
  // ---------------------------------------------------------------------------

  /**
   * Recalcule une attribution active : permissions effectives = permissions du rôle − exclues.
   * Crée les lignes manquantes et révoque celles en trop. Renvoie true si quelque chose a changé.
   */
  private async recalculer(attribution: Attribution): Promise<boolean> {
    if (attribution.statut !== StatutAffectation.ACTIVE || !attribution.role_id) return false;
    const role = await this.rolesService.obtenirDefinition(attribution.role_id);
    if (!role) return false;
    const profil = await this.profils.obtenirProfil(attribution.utilisateur_id);
    if (!profil || profil.supprime) return false;

    const voulues = await this.calculerLignes(role, attribution, profil, false);
    const cle = (espaceId: string | null, code: string) => `${espaceId ?? '-'}|${code}`;
    const vouluesParCle = new Map(voulues.map((l) => [cle(l.espace_id, l.permission_code), l]));

    return this.repository.transaction(async (manager) => {
      const existantes = await this.repository.lignesDeAttribution(
        attribution.id,
        [StatutAffectation.ACTIVE],
        manager,
      );
      const clesExistantes = new Set(existantes.map((l) => cle(l.espace_id, l.permission_code)));
      const aCreer = [...vouluesParCle.entries()].filter(([k]) => !clesExistantes.has(k)).map(([, l]) => l);
      const aRevoquer = existantes.filter((l) => !vouluesParCle.has(cle(l.espace_id, l.permission_code)));

      await this.repository.creerLignes(attribution, aCreer, manager);
      await this.repository.changerStatutLignes(aRevoquer.map((l) => l.id), StatutAffectation.REVOQUEE, manager);
      if (attribution.role_nom !== role.nom) {
        await this.repository.enregistrerAttribution({ id: attribution.id, role_nom: role.nom }, manager);
      }
      return aCreer.length > 0 || aRevoquer.length > 0;
    });
  }

  /**
   * Lignes d'affectation produites par un rôle pour une personne.
   * `strict` : à la création, tout espace manquant ou inactif est une erreur ; au recalcul,
   * l'entrée concernée est simplement ignorée.
   */
  private async calculerLignes(
    role: DefinitionRole,
    attribution: Pick<Attribution, 'espace_variable_id' | 'permissions_exclues'>,
    profil: ProfilUtilisateur,
    strict: boolean,
  ): Promise<LigneVoulue[]> {
    const exclues = new Set(attribution.permissions_exclues ?? []);
    const lignes = new Map<string, LigneVoulue>();

    for (const entree of role.entrees) {
      if (entree.statut !== StatutEntree.VALIDE) continue;

      let espaceId: string | null = null;
      let ecoleId: string | null = role.ecole_id;

      if (entree.mode_espace === ModeEspace.FIXE) {
        espaceId = entree.espace_id;
      } else if (entree.mode_espace === ModeEspace.VARIABLE) {
        espaceId = attribution.espace_variable_id;
        if (!espaceId) {
          if (strict) throw new BadRequestException('Ce rôle demande de choisir un espace.');
          this.logger.warn(`Rôle ${role.id} : entrée variable sans espace choisi, ignorée`);
          continue;
        }
      } else if (entree.mode_espace === ModeEspace.SYSTEME_ECOLE) {
        const espaceEcole = await this.espacesService.trouverEspaceSysteme(profil.ecole_id, 'ecole');
        if (!espaceEcole) {
          if (strict) {
            throw new BadRequestException('L’école de rattachement n’a pas d’espace système « école ».');
          }
          continue;
        }
        espaceId = espaceEcole.id;
        ecoleId = profil.ecole_id;
      } else {
        espaceId = null;
        ecoleId = null;
      }

      if (espaceId && strict && entree.mode_espace === ModeEspace.FIXE) {
        const actif = await this.espacesService.estActif(espaceId);
        if (!actif) {
          throw new BadRequestException('Un espace de ce rôle est inactif ou a été supprimé.');
        }
      }

      for (const code of entree.permissions) {
        if (exclues.has(code)) continue;
        lignes.set(`${espaceId ?? '-'}|${code}`, { espace_id: espaceId, ecole_id: ecoleId, permission_code: code });
      }
    }
    return [...lignes.values()];
  }

  /** École dans laquelle s'applique un rôle attribué à cette personne. */
  private ecoleDeAttribution(role: DefinitionRole, profil: ProfilUtilisateur): string | null {
    if (role.code_systeme === CodeSystemeRole.ADMIN_PLATEFORME) return null;
    if (role.code_systeme === CodeSystemeRole.ADMIN_ECOLE) {
      // Un Administrateur école n'administre que son école de rattachement
      return profil.ecole_id;
    }
    return role.ecole_id;
  }

  private verifierDroitAttribuer(
    role: DefinitionRole,
    ecoleAttribution: string | null,
    perimetre: PerimetreAppelant | null,
  ): void {
    if (!perimetre) return;
    if (role.code_systeme === CodeSystemeRole.ADMIN_PLATEFORME) {
      if (!perimetre.estAdminPlateforme) {
        throw new ForbiddenException('Seul un administrateur de plateforme peut attribuer ce rôle.');
      }
      return;
    }
    exigerDansEcole(perimetre, Permission.GERER_UTILISATEURS, ecoleAttribution, MESSAGE_ROLE_INTROUVABLE);
  }

  private async verifierEspaceVariable(espaceId: string | null, role: DefinitionRole): Promise<void> {
    if (!espaceId) {
      throw new BadRequestException(`Le rôle « ${role.nom} » demande de choisir un espace.`);
    }
    const espace = await this.espacesService.trouverResume(espaceId);
    if (!espace || espace.ecole_id !== role.ecole_id) {
      throw new BadRequestException('L’espace choisi n’appartient pas à l’école du rôle.');
    }
    if (espace.statut !== StatutEspace.ACTIF) {
      throw new BadRequestException(`L’espace « ${espace.nom} » est inactif.`);
    }
  }

  /** Une attribution est visible si l'appelant gère les utilisateurs de son école. */
  private attributionVisible(attribution: Attribution, perimetre: PerimetreAppelant): boolean {
    if (attribution.ecole_id === null) return perimetre.estAdminPlateforme;
    const ecoles = ecolesPour(perimetre, Permission.GERER_UTILISATEURS);
    return ecoles === null || ecoles.includes(attribution.ecole_id);
  }

  private async compterUsageEntree(roleId: string, mode: ModeEspace, espaceId: string | null): Promise<number> {
    if (mode === ModeEspace.FIXE && espaceId) {
      return this.repository.compterLignesActives(roleId, espaceId);
    }
    if (mode === ModeEspace.VARIABLE) {
      return this.repository.compterAttributionsActivesAvecVariable(roleId, espaceId);
    }
    return this.repository.compterAttributionsEnCours(roleId);
  }

  private async versReponses(attributions: Attribution[]): Promise<AttributionResponseDto[]> {
    const lignesParAttribution = new Map<string, Awaited<ReturnType<AffectationRepository['lignesDeAttribution']>>>();
    for (const a of attributions) {
      lignesParAttribution.set(
        a.id,
        a.affectations ??
          (await this.repository.lignesDeAttribution(a.id, Object.values(StatutAffectation))),
      );
    }
    const espaceIds = [
      ...attributions.map((a) => a.espace_variable_id),
      ...[...lignesParAttribution.values()].flat().map((l) => l.espace_id),
    ].filter((id): id is string => !!id);
    const espaces = new Map((await this.espacesService.trouverResumes(espaceIds)).map((e) => [e.id, e]));
    const nomsEcoles = new Map<string, string>();
    for (const e of espaces.values()) {
      if (e.ecole_nom) nomsEcoles.set(e.ecole_id, e.ecole_nom);
    }

    return attributions.map((a) => {
      // Les lignes révoquées par un recalcul restent en base pour l'historique : on n'affiche
      // que celles qui ont le même statut que l'attribution.
      const lignes = (lignesParAttribution.get(a.id) ?? []).filter((l) => l.statut === a.statut);
      const espaceVariable = a.espace_variable_id ? espaces.get(a.espace_variable_id) : undefined;
      return {
        id: a.id,
        utilisateur_id: a.utilisateur_id,
        role_id: a.role_id,
        role_nom: a.role_nom,
        role_code_systeme: a.role_code_systeme,
        ecole_id: a.ecole_id,
        ecole_nom: a.ecole_id ? (nomsEcoles.get(a.ecole_id) ?? null) : null,
        espace_variable: espaceVariable ? { id: espaceVariable.id, nom: espaceVariable.nom } : null,
        permissions_exclues: a.permissions_exclues ?? [],
        statut: a.statut,
        affectations: lignes
          .map((l) => ({
            id: l.id,
            espace_id: l.espace_id,
            espace_nom: l.espace_id ? (espaces.get(l.espace_id)?.nom ?? null) : null,
            permission_code: l.permission_code,
            statut: l.statut,
          }))
          .sort((x, y) => (x.espace_nom ?? '').localeCompare(y.espace_nom ?? '') || x.permission_code.localeCompare(y.permission_code)),
        cree_a: a.cree_a,
      };
    });
  }

  private emettre(nom: string, attribution: Attribution, action: string, auteurId?: string | null): void {
    const charge: EvenementAffectation = {
      utilisateurId: attribution.utilisateur_id,
      attributionId: attribution.id,
      roleId: attribution.role_id,
      action,
      auteurId: auteurId ?? attribution.attribuee_par ?? null,
      ecoleId: attribution.ecole_id ?? null,
    };
    this.eventEmitter.emit(nom, charge);
  }
}
