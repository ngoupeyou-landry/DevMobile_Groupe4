import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { IsNull, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as bcrypt from 'bcrypt';
import { StatutUtilisateur, Utilisateur } from './entities/utilisateur.entity';
import { UtilisateurRepository } from './repositories/utilisateur.repository';
import { CreateUtilisateurDto } from './dto/create-utilisateur.dto';
import { UpdateUtilisateurDto } from './dto/update-utilisateur.dto';
import { QueryUtilisateurDto } from './dto/query-utilisateur.dto';
import {
  PaginatedUtilisateursResponseDto,
  ResultatRechercheEmailDto,
  StatistiquesUtilisateursDto,
  UtilisateurResponseDto,
} from './dto/utilisateur-response.dto';
import { AffectationsService } from '../affectations';
import { CodeSystemeRole, RolesService } from '../roles';
import { PerimetreAppelant, ecolesPour, exigerDansEcole } from '../../shared/acces/perimetre';
import { Permission } from '../../shared/enums/permission.enum';
import { EVENEMENTS, EvenementUtilisateur } from '../../shared/events/noms-evenements';

const MESSAGE_INTROUVABLE = 'Utilisateur introuvable';
export const CODE_CONFIRMATION_HORS_DOMAINE = 'CONFIRMATION_HORS_DOMAINE_REQUISE';

/** Identité minimale d'un compte, pour l'affichage. */
export interface ResumeUtilisateur {
  id: string;
  nom_complet: string;
  email: string;
  ecole_id: string;
}

@Injectable()
export class UtilisateursService {
  private readonly logger = new Logger(UtilisateursService.name);

  constructor(
    @InjectRepository(Utilisateur)
    private readonly utilisateurRepository: Repository<Utilisateur>,
    private readonly repository: UtilisateurRepository,
    private readonly affectationsService: AffectationsService,
    private readonly rolesService: RolesService,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ---------------------------------------------------------------------------
  // API utilisée par Auth (les comptes supprimés sont ignorés)
  // ---------------------------------------------------------------------------

  async findByEmail(email: string, includePassword = false): Promise<Utilisateur | null> {
    const query = this.utilisateurRepository
      .createQueryBuilder('utilisateur')
      .where('LOWER(utilisateur.email) = LOWER(:email)', {
        email: email.trim().toLowerCase(),
      })
      .andWhere('utilisateur.supprime_a IS NULL');

    if (includePassword) {
      query.addSelect('utilisateur.mot_de_passe_hash');
    }

    return query.getOne();
  }

  async findById(id: string): Promise<Utilisateur | null> {
    return this.utilisateurRepository.findOne({ where: { id, supprime_a: IsNull() } });
  }

  async update(id: string, partial: Partial<Utilisateur>): Promise<Utilisateur> {
    await this.utilisateurRepository.update(id, partial);
    const updated = await this.findById(id);
    if (!updated) {
      throw new NotFoundException(MESSAGE_INTROUVABLE);
    }
    return updated;
  }

  async marquerConnexion(id: string): Promise<void> {
    await this.repository.mettreAJour(id, { derniere_connexion_a: new Date() });
  }

  /** Nom et e-mail de plusieurs comptes (supprimés compris), par identifiant. */
  async resumesParIds(ids: string[]): Promise<Map<string, ResumeUtilisateur>> {
    const comptes = await this.repository.resumesParIds([...new Set(ids.filter(Boolean))]);
    return new Map(
      comptes.map((u) => [
        u.id,
        { id: u.id, nom_complet: [u.prenom, u.nom].filter(Boolean).join(' '), email: u.email, ecole_id: u.ecole_id },
      ]),
    );
  }

  /**
   * Utilisateurs comptés dans la répartition du quota d'une école (README Écoles, 10.1) :
   * comptes `actif`, non supprimés, administrateurs (école et plateforme) exclus.
   */
  async compterComptesQuota(ecoleId: string): Promise<number> {
    const admins = await this.affectationsService.administrateursDeEcole(ecoleId);
    return this.repository.compterActifs(ecoleId, admins);
  }

  // ---------------------------------------------------------------------------
  // Portail : lecture
  // ---------------------------------------------------------------------------

  async lister(query: QueryUtilisateurDto, perimetre: PerimetreAppelant): Promise<PaginatedUtilisateursResponseDto> {
    const ecoles = ecolesPour(perimetre, Permission.GERER_UTILISATEURS);
    const [utilisateurs, total] = await this.repository.rechercher(query, ecoles);
    const page = query.page || 1;
    const limit = query.limit || 10;
    return {
      data: await this.versReponses(utilisateurs, perimetre),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async statistiques(perimetre: PerimetreAppelant): Promise<StatistiquesUtilisateursDto> {
    const s = await this.repository.statistiques(ecolesPour(perimetre, Permission.GERER_UTILISATEURS));
    return {
      total: s.total,
      actifs: s.actif,
      invites: s.invite,
      suspendus: s.suspendu,
      hors_domaine: s.hors_domaine,
    };
  }

  async trouverParId(id: string, perimetre: PerimetreAppelant): Promise<UtilisateurResponseDto> {
    const utilisateur = await this.chargerVisible(id, perimetre);
    const [reponse] = await this.versReponses([utilisateur], perimetre);
    return reponse;
  }

  /**
   * Recherche d'un compte d'une autre école par son adresse complète (README Écoles, 9.2) :
   * réponse minimale, sans école d'origine ni affectations.
   */
  async rechercherParEmail(email: string, perimetre: PerimetreAppelant): Promise<ResultatRechercheEmailDto> {
    const utilisateur = await this.repository.trouverParEmailExact(email);
    this.eventEmitter.emit(EVENEMENTS.UTILISATEUR_RECHERCHE_EMAIL, {
      email,
      trouve: !!utilisateur,
      auteurId: perimetre.utilisateurId,
    });
    if (!utilisateur) {
      throw new NotFoundException('Aucun compte ne correspond à cette adresse.');
    }
    return {
      id: utilisateur.id,
      email: utilisateur.email,
      nom: utilisateur.nom,
      prenom: utilisateur.prenom,
    };
  }

  // ---------------------------------------------------------------------------
  // Portail : écriture
  // ---------------------------------------------------------------------------

  /**
   * Création d'un compte avec son rôle, dans une seule transaction : il n'existe jamais de
   * compte sans ses affectations (document d'interaction, 7.3).
   */
  async creer(dto: CreateUtilisateurDto, perimetre: PerimetreAppelant, auteurId?: string): Promise<UtilisateurResponseDto> {
    const email = dto.email.trim().toLowerCase();

    // 1. École de rattachement : dans le périmètre de l'appelant et active
    const ecole = await this.repository.trouverEcole(dto.ecole_id);
    if (!ecole) throw new NotFoundException('École introuvable');
    exigerDansEcole(perimetre, Permission.GERER_UTILISATEURS, ecole.id, 'École introuvable');
    if (ecole.statut !== 'active') {
      throw new BadRequestException(`L’école « ${ecole.nom} » n’est pas active.`);
    }

    // 2. Unicité de l'adresse (y compris les comptes supprimés)
    if (await this.repository.emailExiste(email)) {
      throw new ConflictException({
        statusCode: 409,
        code: 'EMAIL_DEJA_UTILISE',
        message: 'Un compte existe déjà avec cette adresse email.',
      });
    }

    // 3. Rôle : de l'école choisie ou système ; mot de passe réservé aux administrateurs
    const role = await this.rolesService.obtenirDefinition(dto.role_id);
    if (!role) throw new NotFoundException('Rôle introuvable');
    if (role.ecole_id !== null && role.ecole_id !== ecole.id) {
      throw new BadRequestException('Le rôle choisi n’appartient pas à l’école de rattachement.');
    }
    const estRoleAdmin =
      role.code_systeme === CodeSystemeRole.ADMIN_PLATEFORME || role.code_systeme === CodeSystemeRole.ADMIN_ECOLE;
    if (dto.mot_de_passe && !(estRoleAdmin && perimetre.estAdminPlateforme)) {
      throw new BadRequestException(
        'Un mot de passe ne peut être défini que pour un compte administrateur, par un administrateur de plateforme.',
      );
    }

    // 4. Contrôle du domaine Google (sauf compte à mot de passe, qui ne se connecte pas avec Google)
    let horsDomaine = false;
    if (!dto.mot_de_passe) {
      const domaineAttendu = ecole.domaine_google?.trim().toLowerCase() || null;
      const domaineRecu = email.split('@')[1] ?? '';
      if (!domaineAttendu || domaineAttendu !== domaineRecu) {
        if (!dto.confirmer_hors_domaine) {
          throw new ConflictException({
            statusCode: 409,
            code: CODE_CONFIRMATION_HORS_DOMAINE,
            message: domaineAttendu
              ? `L’adresse ${email} n’appartient pas au domaine ${domaineAttendu} de l’école « ${ecole.nom} ».`
              : `L’école « ${ecole.nom} » n’a pas de domaine Google configuré.`,
            domaineAttendu,
            domaineRecu,
          });
        }
        horsDomaine = true;
      }
    }

    const motDePasseHash = dto.mot_de_passe
      ? await bcrypt.hash(dto.mot_de_passe, Number(this.config.get('BCRYPT_ROUNDS')) || 12)
      : null;

    // 5. Compte + affectations dans une seule transaction
    const { utilisateur, attribution } = await this.repository.transaction(async (manager) => {
      const cree = await this.repository.enregistrer(
        {
          email,
          nom: dto.nom.trim(),
          prenom: dto.prenom?.trim() || null,
          ecole_id: ecole.id,
          // Un compte à mot de passe peut se connecter tout de suite ; un compte Google
          // passe de « invité » à « actif » à sa première connexion.
          statut: motDePasseHash ? StatutUtilisateur.ACTIF : StatutUtilisateur.INVITE,
          mot_de_passe_hash: motDePasseHash,
          hors_domaine: horsDomaine,
          hors_domaine_confirme_par: horsDomaine ? (auteurId ?? null) : null,
          hors_domaine_confirme_a: horsDomaine ? new Date() : null,
          cree_par: auteurId ?? null,
        },
        manager,
      );
      const attr = await this.affectationsService.attribuerDansTransaction(
        {
          utilisateurId: cree.id,
          roleId: dto.role_id,
          espaceVariableId: dto.espace_variable_id ?? null,
          permissionsExclues: dto.permissions_exclues ?? [],
          auteurId: auteurId ?? null,
          profil: {
            id: cree.id,
            email: cree.email,
            nom: cree.nom,
            prenom: cree.prenom,
            ecole_id: cree.ecole_id,
            statut: cree.statut,
            supprime: false,
          },
        },
        perimetre,
        manager,
      );
      return { utilisateur: cree, attribution: attr };
    });

    // 6. Événements, après la validation de la transaction
    this.logger.log(`Compte créé : ${utilisateur.email} (${utilisateur.id})${horsDomaine ? ' — hors domaine confirmé' : ''}`);
    this.emettre(EVENEMENTS.UTILISATEUR_CREE, utilisateur, auteurId, { hors_domaine: horsDomaine });
    this.affectationsService.signalerAttributionCreee(attribution);

    return this.trouverParId(utilisateur.id, perimetre);
  }

  async modifier(
    id: string,
    dto: UpdateUtilisateurDto,
    perimetre: PerimetreAppelant,
    auteurId?: string,
  ): Promise<UtilisateurResponseDto> {
    const utilisateur = await this.chargerVisible(id, perimetre);
    await this.verifierCibleAdministrable(utilisateur, perimetre);

    const changements: Partial<Utilisateur> = {};
    if (dto.nom !== undefined) changements.nom = dto.nom.trim();
    if (dto.prenom !== undefined) changements.prenom = dto.prenom?.trim() || null;
    if (Object.keys(changements).length > 0) {
      await this.repository.mettreAJour(utilisateur.id, changements);
      this.emettre(EVENEMENTS.UTILISATEUR_MODIFIE, utilisateur, auteurId, { changements });
    }
    return this.trouverParId(utilisateur.id, perimetre);
  }

  async changerStatut(
    id: string,
    statut: StatutUtilisateur.SUSPENDU | StatutUtilisateur.ACTIF,
    perimetre: PerimetreAppelant,
    auteurId?: string,
  ): Promise<UtilisateurResponseDto> {
    const utilisateur = await this.chargerVisible(id, perimetre);

    if (statut === StatutUtilisateur.SUSPENDU) {
      if (utilisateur.statut === StatutUtilisateur.SUSPENDU) return this.trouverParId(id, perimetre);
      await this.verifierRetraitPossible(utilisateur, perimetre, 'suspendre');
      await this.repository.mettreAJour(utilisateur.id, { statut: StatutUtilisateur.SUSPENDU });
      this.logger.log(`Compte suspendu : ${utilisateur.email}`);
      // Auth révoque les sessions, Affectations suspend les droits
      this.emettre(EVENEMENTS.UTILISATEUR_SUSPENDU, utilisateur, auteurId);
    } else {
      if (utilisateur.statut !== StatutUtilisateur.SUSPENDU) return this.trouverParId(id, perimetre);
      await this.verifierCibleAdministrable(utilisateur, perimetre);
      // Un compte qui s'est déjà connecté (ou à mot de passe) redevient actif ; sinon invité
      const dejaConnecte = !!utilisateur.google_sub || (await this.repository.aMotDePasse(utilisateur.id));
      await this.repository.mettreAJour(utilisateur.id, {
        statut: dejaConnecte ? StatutUtilisateur.ACTIF : StatutUtilisateur.INVITE,
      });
      this.logger.log(`Compte réactivé : ${utilisateur.email}`);
      this.emettre(EVENEMENTS.UTILISATEUR_REACTIVE, utilisateur, auteurId);
    }
    return this.trouverParId(id, perimetre);
  }

  /** Suppression logique : la ligne reste en base, le compte disparaît et ses droits sont révoqués. */
  async supprimer(id: string, perimetre: PerimetreAppelant, auteurId?: string): Promise<void> {
    const utilisateur = await this.chargerVisible(id, perimetre);
    await this.verifierRetraitPossible(utilisateur, perimetre, 'supprimer');
    await this.repository.mettreAJour(utilisateur.id, { supprime_a: new Date() });
    this.logger.log(`Compte supprimé (logiquement) : ${utilisateur.email}`);
    this.emettre(EVENEMENTS.UTILISATEUR_SUPPRIME, utilisateur, auteurId);
  }

  // ---------------------------------------------------------------------------
  // Outils internes
  // ---------------------------------------------------------------------------

  /** Compte visible : non supprimé et rattaché à une école où l'appelant gère les utilisateurs. */
  private async chargerVisible(id: string, perimetre: PerimetreAppelant): Promise<Utilisateur> {
    const utilisateur = await this.repository.trouverParId(id);
    if (!utilisateur) throw new NotFoundException(MESSAGE_INTROUVABLE);
    exigerDansEcole(perimetre, Permission.GERER_UTILISATEURS, utilisateur.ecole_id, MESSAGE_INTROUVABLE);
    return utilisateur;
  }

  /** Seul un administrateur de plateforme agit sur le compte d'un autre administrateur de plateforme. */
  private async verifierCibleAdministrable(utilisateur: Utilisateur, perimetre: PerimetreAppelant): Promise<void> {
    if (!perimetre.estAdminPlateforme && (await this.affectationsService.estAdminPlateforme(utilisateur.id))) {
      throw new ForbiddenException('Seul un administrateur de plateforme peut modifier ce compte.');
    }
  }

  private async verifierRetraitPossible(
    utilisateur: Utilisateur,
    perimetre: PerimetreAppelant,
    action: 'suspendre' | 'supprimer',
  ): Promise<void> {
    if (utilisateur.id === perimetre.utilisateurId) {
      throw new BadRequestException(`Vous ne pouvez pas ${action} votre propre compte.`);
    }
    await this.verifierCibleAdministrable(utilisateur, perimetre);
    if (await this.affectationsService.estAdminPlateforme(utilisateur.id)) {
      const autres = await this.affectationsService.compterAutresAdminsPlateforme(utilisateur.id);
      if (autres === 0) {
        throw new BadRequestException(`Impossible de ${action} le dernier administrateur de plateforme actif.`);
      }
    }
  }

  private async versReponses(utilisateurs: Utilisateur[], perimetre: PerimetreAppelant): Promise<UtilisateurResponseDto[]> {
    const ids = utilisateurs.map((u) => u.id);
    const [roles, avecMotDePasse] = await Promise.all([
      this.affectationsService.resumeRoles(ids),
      this.repository.idsAvecMotDePasse(ids),
    ]);
    const ecolesGerees = ecolesPour(perimetre, Permission.GERER_UTILISATEURS);

    return utilisateurs.map((u) => ({
      id: u.id,
      email: u.email,
      nom: u.nom,
      prenom: u.prenom,
      ecole: { id: u.ecole_id, nom: u.ecole?.nom ?? '' },
      statut: u.statut,
      hors_domaine: u.hors_domaine,
      connexion_par_mot_de_passe: avecMotDePasse.has(u.id),
      // Seuls les rôles des écoles gérées par l'appelant sont montrés
      roles: (roles.get(u.id) ?? [])
        .filter((r) =>
          r.ecole_id === null
            ? perimetre.estAdminPlateforme || r.code_systeme === CodeSystemeRole.ADMIN_PLATEFORME
            : ecolesGerees === null || ecolesGerees.includes(r.ecole_id),
        )
        .map((r) => ({ attribution_id: r.attribution_id, nom: r.nom, code_systeme: r.code_systeme, statut: r.statut })),
      derniere_connexion_a: u.derniere_connexion_a,
      cree_a: u.cree_a,
      mis_a_jour_a: u.mis_a_jour_a,
    }));
  }

  private emettre(nom: string, utilisateur: Utilisateur, auteurId?: string | null, extra: Record<string, unknown> = {}): void {
    const charge: EvenementUtilisateur & Record<string, unknown> = {
      id: utilisateur.id,
      utilisateurId: utilisateur.id,
      ecole_id: utilisateur.ecole_id,
      auteurId: auteurId ?? null,
      ...extra,
    };
    this.eventEmitter.emit(nom, charge);
  }
}
