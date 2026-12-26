import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RoleRepository, NouvelleEntree } from './repositories/role.repository';
import { UsageRolePortRegistre } from './services/usage-role.port';
import { CodeSystemeRole, Role, StatutRole } from './entities/role.entity';
import { ModeEspace, RoleEntree, StatutEntree } from './entities/role-entree.entity';
import { CreateRoleDto, EntreeRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { QueryRoleDto } from './dto/query-role.dto';
import {
  EntreeRoleResponseDto,
  PaginatedRolesResponseDto,
  PermissionResponseDto,
  RoleResponseDto,
} from './dto/role-response.dto';
import { EspacesDocumentairesService, StatutEspace } from '../espaces-documentaires';
import {
  PerimetreAppelant,
  ecolesPour,
  exigerDansEcole,
  peutDansEcole,
} from '../../shared/acces/perimetre';
import { Permission, PorteePermission } from '../../shared/enums/permission.enum';
import { EVENEMENTS, EvenementRole } from '../../shared/events/noms-evenements';

/** Entrée d'un rôle telle que la lisent les autres modules (Affectations). */
export interface DefinitionEntree {
  mode_espace: ModeEspace;
  espace_id: string | null;
  statut: StatutEntree;
  permissions: string[];
}

/** Rôle tel que le lisent les autres modules. Toujours relu au moment de la validation. */
export interface DefinitionRole {
  id: string;
  nom: string;
  ecole_id: string | null;
  code_systeme: CodeSystemeRole | null;
  statut: StatutRole;
  entrees: DefinitionEntree[];
}

const MESSAGE_INTROUVABLE = 'Rôle introuvable';
const ROLES_ADMINISTRATION = [CodeSystemeRole.ADMIN_PLATEFORME, CodeSystemeRole.ADMIN_ECOLE];

@Injectable()
export class RolesService {
  private readonly logger = new Logger(RolesService.name);

  constructor(
    private readonly roleRepository: RoleRepository,
    private readonly usageRole: UsageRolePortRegistre,
    private readonly espacesService: EspacesDocumentairesService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ---------------------------------------------------------------------------
  // API publique pour les autres modules
  // ---------------------------------------------------------------------------

  /** Définition d'un rôle (catalogue relu au moment de l'appel), ou null. */
  async obtenirDefinition(roleId: string): Promise<DefinitionRole | null> {
    const role = await this.roleRepository.trouverParId(roleId);
    return role ? this.versDefinition(role) : null;
  }

  /** Rôle système global (Administrateur plateforme ou Administrateur école). */
  async obtenirRoleSysteme(code: CodeSystemeRole.ADMIN_PLATEFORME | CodeSystemeRole.ADMIN_ECOLE): Promise<DefinitionRole> {
    const role = await this.roleRepository.trouverSysteme(code, null);
    if (!role) {
      throw new NotFoundException(
        `Le rôle système « ${code} » est absent : les migrations ont-elles été exécutées ?`,
      );
    }
    return this.versDefinition(role);
  }

  /** Catalogue des permissions. */
  async listerPermissions(): Promise<PermissionResponseDto[]> {
    const permissions = await this.roleRepository.listerPermissions();
    return permissions.map((p) => ({
      code: p.code,
      libelle: p.libelle,
      description: p.description,
      portee: p.portee,
      ordre: p.ordre,
    }));
  }

  // ---------------------------------------------------------------------------
  // Portail : lecture
  // ---------------------------------------------------------------------------

  async lister(query: QueryRoleDto, perimetre: PerimetreAppelant): Promise<PaginatedRolesResponseDto> {
    const ecoles = ecolesPour(perimetre, Permission.GERER_ROLES);
    if (query.ecole_id && ecoles !== null && !ecoles.includes(query.ecole_id)) {
      return { data: [], total: 0, page: query.page || 1, limit: query.limit || 10, totalPages: 1 };
    }
    const [roles, total] = await this.roleRepository.lister(query, ecoles);
    const page = query.page || 1;
    const limit = query.limit || 10;
    return {
      data: await this.versReponses(roles),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Rôles que l'appelant peut attribuer dans une école : les rôles actifs de l'école,
   * Administrateur école, et Administrateur plateforme pour l'administrateur de plateforme.
   */
  async listerAssignables(ecoleId: string, perimetre: PerimetreAppelant): Promise<RoleResponseDto[]> {
    exigerDansEcole(perimetre, Permission.GERER_UTILISATEURS, ecoleId, 'École introuvable');

    const roles: Role[] = [];
    if (perimetre.estAdminPlateforme) {
      const adminPlateforme = await this.roleRepository.trouverSysteme(CodeSystemeRole.ADMIN_PLATEFORME, null);
      if (adminPlateforme) roles.push(adminPlateforme);
    }
    const adminEcole = await this.roleRepository.trouverSysteme(CodeSystemeRole.ADMIN_ECOLE, null);
    if (adminEcole) roles.push(adminEcole);
    roles.push(...(await this.roleRepository.listerActifsDeEcole(ecoleId)));

    return this.versReponses(roles);
  }

  async trouverParId(id: string, perimetre: PerimetreAppelant): Promise<RoleResponseDto> {
    const role = await this.chargerVisible(id, perimetre);
    const [reponse] = await this.versReponses([role]);
    return reponse;
  }

  // ---------------------------------------------------------------------------
  // Portail : écriture
  // ---------------------------------------------------------------------------

  async creer(dto: CreateRoleDto, perimetre: PerimetreAppelant, auteurId?: string): Promise<RoleResponseDto> {
    exigerDansEcole(perimetre, Permission.GERER_ROLES, dto.ecole_id, 'École introuvable');

    const nom = dto.nom.trim();
    if (await this.roleRepository.nomExiste(dto.ecole_id, nom)) {
      throw new ConflictException(`Un rôle nommé « ${nom} » existe déjà dans cette école.`);
    }
    const entrees = await this.validerEntrees(dto.ecole_id, dto.entrees);

    const role = await this.roleRepository.transaction(async (manager) => {
      const cree = await this.roleRepository.enregistrerRole(
        {
          ecole_id: dto.ecole_id,
          code_systeme: null,
          nom,
          description: dto.description?.trim() || null,
          statut: StatutRole.ACTIF,
          cree_par: auteurId ?? null,
        },
        manager,
      );
      await this.roleRepository.remplacerEntrees(cree.id, entrees, manager);
      return cree;
    });

    this.logger.log(`Rôle créé : ${role.nom} (${role.id})`);
    this.emettre(EVENEMENTS.ROLE_CREE, role, auteurId);
    return this.trouverParId(role.id, perimetre);
  }

  async modifier(
    id: string,
    dto: UpdateRoleDto,
    perimetre: PerimetreAppelant,
    auteurId?: string,
  ): Promise<RoleResponseDto> {
    const role = await this.chargerPourEcriture(id, perimetre);
    if (this.estRoleAdministration(role)) {
      throw new BadRequestException('Les rôles d’administration système ne sont pas modifiables.');
    }
    const ecoleId = role.ecole_id as string;

    if (dto.nom !== undefined) {
      const nom = dto.nom.trim();
      if (await this.roleRepository.nomExiste(ecoleId, nom, role.id)) {
        throw new ConflictException(`Un rôle nommé « ${nom} » existe déjà dans cette école.`);
      }
      role.nom = nom;
    }
    if (dto.description !== undefined) {
      role.description = dto.description?.trim() || null;
    }

    let nouvellesEntrees: NouvelleEntree[] | null = null;
    if (dto.entrees !== undefined) {
      nouvellesEntrees = await this.validerEntrees(ecoleId, dto.entrees);
      await this.verifierRetraitsEntrees(role, nouvellesEntrees);
    }

    await this.roleRepository.transaction(async (manager) => {
      await this.roleRepository.enregistrerRole(
        { id: role.id, nom: role.nom, description: role.description },
        manager,
      );
      if (nouvellesEntrees) {
        await this.roleRepository.remplacerEntrees(role.id, nouvellesEntrees, manager);
      }
    });

    this.logger.log(`Rôle modifié : ${role.nom} (${role.id})`);
    // Affectations recalcule les droits des personnes qui ont ce rôle
    this.emettre(EVENEMENTS.ROLE_MODIFIE, role, auteurId);
    return this.trouverParId(role.id, perimetre);
  }

  async changerStatut(
    id: string,
    statut: StatutRole,
    perimetre: PerimetreAppelant,
    auteurId?: string,
  ): Promise<RoleResponseDto> {
    const role = await this.chargerPourEcriture(id, perimetre);
    if (role.code_systeme) {
      throw new BadRequestException('Les rôles système ne peuvent pas être archivés.');
    }
    if (role.statut !== statut) {
      await this.roleRepository.mettreAJourStatut(role.id, statut);
      // Un rôle archivé n'est plus proposé, mais les affectations existantes restent valides.
      this.emettre(
        statut === StatutRole.ARCHIVE ? EVENEMENTS.ROLE_ARCHIVE : EVENEMENTS.ROLE_RESTAURE,
        role,
        auteurId,
      );
    }
    return this.trouverParId(role.id, perimetre);
  }

  async supprimer(id: string, perimetre: PerimetreAppelant, auteurId?: string): Promise<void> {
    const role = await this.chargerPourEcriture(id, perimetre);
    if (role.code_systeme) {
      throw new BadRequestException('Les rôles système ne peuvent pas être supprimés.');
    }
    const nb = await this.usageRole.compterAttributionsActives(role.id);
    if (nb > 0) {
      throw new ConflictException(
        `Ce rôle est encore attribué à ${nb} personne(s). Retirez ces attributions ou archivez le rôle.`,
      );
    }
    await this.roleRepository.supprimerRole(role.id);
    this.logger.log(`Rôle supprimé : ${role.nom} (${role.id})`);
    this.emettre(EVENEMENTS.ROLE_SUPPRIME, role, auteurId);
  }

  // ---------------------------------------------------------------------------
  // Réactions aux événements (appelées par les écouteurs)
  // ---------------------------------------------------------------------------

  /** Création idempotente du rôle « Parent/invité » d'une école sur son espace public. */
  async creerRoleParentInvite(ecoleId: string, espacePublicId: string): Promise<void> {
    const existant = await this.roleRepository.trouverSysteme(CodeSystemeRole.PARENT_INVITE, ecoleId);
    if (existant) return;

    const role = await this.roleRepository.transaction(async (manager) => {
      const cree = await this.roleRepository.enregistrerRole(
        {
          ecole_id: ecoleId,
          code_systeme: CodeSystemeRole.PARENT_INVITE,
          nom: 'Parent / invité',
          description: 'Accès en lecture aux documents de l’espace public de l’école',
          statut: StatutRole.ACTIF,
        },
        manager,
      );
      await this.roleRepository.remplacerEntrees(
        cree.id,
        [
          {
            mode_espace: ModeEspace.FIXE,
            espace_id: espacePublicId,
            permissions: [Permission.INTERROGER, Permission.CONSULTER_HISTORIQUE],
          },
        ],
        manager,
      );
      return cree;
    });
    this.logger.log(`Rôle Parent/invité créé pour l'école ${ecoleId}`);
    this.emettre(EVENEMENTS.ROLE_CREE, role, null);
  }

  /**
   * Un espace a été supprimé : les entrées qui le visent sont retirées, ou marquées
   * invalides si des affectations actives en dépendent encore.
   */
  async traiterEspaceSupprime(espaceId: string): Promise<void> {
    const entrees = await this.roleRepository.entreesSurEspace(espaceId);
    const aSupprimer: string[] = [];
    const aInvalider: string[] = [];
    const rolesTouches = new Set<string>();
    for (const entree of entrees) {
      const usage = await this.usageRole.compterUsageEntree(entree.role_id, entree.mode_espace, espaceId);
      (usage > 0 ? aInvalider : aSupprimer).push(entree.id);
      rolesTouches.add(entree.role_id);
    }
    await this.roleRepository.supprimerEntrees(aSupprimer);
    await this.roleRepository.marquerEntreesInvalides(aInvalider);
    for (const roleId of rolesTouches) {
      const role = await this.roleRepository.trouverParId(roleId);
      if (role) this.emettre(EVENEMENTS.ROLE_MODIFIE, role, null);
    }
  }

  /** Retire les entrées invalides qui ne sont plus utilisées par aucune affectation active. */
  async purgerEntreesInvalides(): Promise<void> {
    const invalides = await this.roleRepository.entreesInvalides();
    const aSupprimer: string[] = [];
    for (const entree of invalides) {
      const usage = await this.usageRole.compterUsageEntree(entree.role_id, entree.mode_espace, entree.espace_id);
      if (usage === 0) aSupprimer.push(entree.id);
    }
    await this.roleRepository.supprimerEntrees(aSupprimer);
  }

  // ---------------------------------------------------------------------------
  // Outils internes
  // ---------------------------------------------------------------------------

  /**
   * Un rôle est visible s'il est système (sans école) ou si l'appelant gère les rôles ou les
   * utilisateurs de son école. Sinon : 404.
   */
  private async chargerVisible(id: string, perimetre: PerimetreAppelant): Promise<Role> {
    const role = await this.roleRepository.trouverParId(id);
    if (!role) throw new NotFoundException(MESSAGE_INTROUVABLE);
    if (role.ecole_id === null) return role;
    const visible =
      peutDansEcole(perimetre, Permission.GERER_ROLES, role.ecole_id) ||
      peutDansEcole(perimetre, Permission.GERER_UTILISATEURS, role.ecole_id);
    if (!visible) throw new NotFoundException(MESSAGE_INTROUVABLE);
    return role;
  }

  private async chargerPourEcriture(id: string, perimetre: PerimetreAppelant): Promise<Role> {
    const role = await this.chargerVisible(id, perimetre);
    if (role.ecole_id === null) {
      throw new BadRequestException('Les rôles d’administration système ne sont pas modifiables.');
    }
    exigerDansEcole(perimetre, Permission.GERER_ROLES, role.ecole_id, MESSAGE_INTROUVABLE);
    return role;
  }

  private estRoleAdministration(role: Role): boolean {
    return role.code_systeme !== null && ROLES_ADMINISTRATION.includes(role.code_systeme);
  }

  /**
   * Vérifie les entrées saisies : permissions connues et de portée espace ou école, au plus une
   * entrée variable, espaces fixes distincts, existants, actifs et appartenant à l'école du rôle.
   */
  private async validerEntrees(ecoleId: string, entrees: EntreeRoleDto[]): Promise<NouvelleEntree[]> {
    const catalogue = new Map((await this.roleRepository.listerPermissions()).map((p) => [p.code, p]));

    const variables = entrees.filter((e) => e.mode_espace === ModeEspace.VARIABLE);
    if (variables.length > 1) {
      throw new BadRequestException('Un rôle ne peut contenir qu’une seule entrée à espace variable.');
    }

    const espacesFixes = entrees
      .filter((e) => e.mode_espace === ModeEspace.FIXE)
      .map((e) => e.espace_id as string);
    if (new Set(espacesFixes).size !== espacesFixes.length) {
      throw new BadRequestException('Un même espace ne peut apparaître que dans une seule entrée.');
    }

    const resumes = new Map(
      (await this.espacesService.trouverResumes(espacesFixes)).map((r) => [r.id, r]),
    );

    return entrees.map((e) => {
      for (const code of e.permissions) {
        const permission = catalogue.get(code);
        if (!permission) {
          throw new BadRequestException(`Permission inconnue : « ${code} ».`);
        }
        if (permission.portee === PorteePermission.PLATEFORME) {
          throw new BadRequestException(
            `La permission « ${permission.libelle} » est réservée à l’administrateur de plateforme.`,
          );
        }
      }

      if (e.mode_espace === ModeEspace.FIXE) {
        const espace = resumes.get(e.espace_id as string);
        if (!espace || espace.ecole_id !== ecoleId) {
          throw new BadRequestException('Un espace choisi n’existe pas dans l’école du rôle.');
        }
        if (espace.statut !== StatutEspace.ACTIF) {
          throw new BadRequestException(`L’espace « ${espace.nom} » est inactif.`);
        }
      }

      return {
        mode_espace: e.mode_espace,
        espace_id: e.mode_espace === ModeEspace.FIXE ? (e.espace_id as string) : null,
        permissions: [...new Set(e.permissions)],
      };
    });
  }

  /** Le retrait d'une entrée est bloqué tant que des affectations actives en dépendent. */
  private async verifierRetraitsEntrees(role: Role, nouvelles: NouvelleEntree[]): Promise<void> {
    const cle = (mode: ModeEspace, espaceId: string | null) => `${mode}:${espaceId ?? ''}`;
    const clesNouvelles = new Set(nouvelles.map((e) => cle(e.mode_espace, e.espace_id)));
    const retirees = (role.entrees ?? []).filter((e) => !clesNouvelles.has(cle(e.mode_espace, e.espace_id)));

    for (const entree of retirees) {
      const usage = await this.usageRole.compterUsageEntree(role.id, entree.mode_espace, entree.espace_id);
      if (usage > 0) {
        throw new ConflictException(
          `Impossible de retirer cette entrée : ${usage} affectation(s) active(s) en dépendent. ` +
            'Retirez d’abord les attributions concernées.',
        );
      }
    }
  }

  private versDefinition(role: Role): DefinitionRole {
    return {
      id: role.id,
      nom: role.nom,
      ecole_id: role.ecole_id,
      code_systeme: role.code_systeme,
      statut: role.statut,
      entrees: this.entreesTriees(role).map((e) => ({
        mode_espace: e.mode_espace,
        espace_id: e.espace_id,
        statut: e.statut,
        permissions: (e.permissions ?? []).map((p) => p.permission_code),
      })),
    };
  }

  private entreesTriees(role: Role): RoleEntree[] {
    return [...(role.entrees ?? [])].sort((a, b) => a.ordre - b.ordre);
  }

  private async versReponses(roles: Role[]): Promise<RoleResponseDto[]> {
    const espaceIds = roles.flatMap((r) => (r.entrees ?? []).map((e) => e.espace_id)).filter((id): id is string => !!id);
    const espaces = new Map((await this.espacesService.trouverResumes(espaceIds)).map((e) => [e.id, e]));

    return Promise.all(
      roles.map(async (role) => {
        const entrees: EntreeRoleResponseDto[] = this.entreesTriees(role).map((e) => {
          const espace = e.espace_id ? espaces.get(e.espace_id) : undefined;
          return {
            id: e.id,
            mode_espace: e.mode_espace,
            espace_id: e.espace_id,
            espace_nom: espace?.nom ?? null,
            espace_statut: espace?.statut ?? null,
            statut: e.statut,
            permissions: (e.permissions ?? []).map((p) => p.permission_code),
          };
        });
        return {
          id: role.id,
          ecole_id: role.ecole_id,
          code_systeme: role.code_systeme,
          systeme: role.code_systeme !== null,
          modifiable: !this.estRoleAdministration(role),
          nom: role.nom,
          description: role.description,
          statut: role.statut,
          entrees,
          a_espace_variable: entrees.some((e) => e.mode_espace === ModeEspace.VARIABLE),
          nb_attributions: await this.usageRole.compterAttributionsActives(role.id),
          cree_a: role.cree_a,
          mis_a_jour_a: role.mis_a_jour_a,
        };
      }),
    );
  }

  private emettre(nom: string, role: Role, auteurId?: string | null): void {
    const charge: EvenementRole = { roleId: role.id, ecoleId: role.ecole_id, auteurId: auteurId ?? null };
    this.eventEmitter.emit(nom, charge);
  }
}
