import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EspaceRepository } from './repositories/espace.repository';
import { TypeEspaceRepository } from './repositories/type-espace.repository';
import { CreateEspaceDto } from './dto/create-espace.dto';
import { UpdateEspaceDto } from './dto/update-espace.dto';
import { DeplacerEspaceDto } from './dto/deplacer-espace.dto';
import { QueryEspaceDto } from './dto/query-espace.dto';
import {
  EspaceResponseDto,
  PaginatedEspacesResponseDto,
} from './dto/espace-response.dto';
import { StatistiquesEspacesDto } from './dto/statistiques-espaces.dto';
import { CreateTypeEspaceDto, TypeEspaceResponseDto } from './dto/type-espace.dto';
import { Espace, StatutEspace, RoleSystemeEspace } from './entities/espace.entity';
import { EspaceCreeEvent } from './events/espace-cree.event';
import { EspaceModifieEvent } from './events/espace-modifie.event';
import { EspaceDeplaceEvent } from './events/espace-deplace.event';
import { EspaceDesactiveEvent } from './events/espace-desactive.event';
import { EspaceReactiveEvent } from './events/espace-reactive.event';
import { EspaceSupprimeEvent } from './events/espace-supprime.event';
import {
  PerimetreAppelant,
  ecolesVisibles,
  exigerDansEcole,
} from '../../shared/acces/perimetre';
import {
  Permission,
  PERMISSIONS_ADMINISTRATION,
} from '../../shared/enums/permission.enum';

const PROFONDEUR_MAX_DEFAUT = 6;
const MESSAGE_INTROUVABLE = 'Espace documentaire introuvable';

/**
 * Vue minimale d'un espace, exposée aux autres modules (Rôles, Affectations).
 */
export interface ResumeEspace {
  id: string;
  nom: string;
  ecole_id: string;
  ecole_nom: string | null;
  parent_id: string | null;
  statut: StatutEspace;
  role_systeme: string | null;
}

@Injectable()
export class EspacesDocumentairesService {
  private readonly logger = new Logger(EspacesDocumentairesService.name);

  constructor(
    private readonly espaceRepository: EspaceRepository,
    private readonly typeEspaceRepository: TypeEspaceRepository,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ---------------------------------------------------------------------------
  // Services publics pour les autres modules (document d'interaction, 4.1)
  // ---------------------------------------------------------------------------

  /** Résumé d'un espace, ou null s'il n'existe pas. */
  async trouverResume(id: string): Promise<ResumeEspace | null> {
    const espace = await this.espaceRepository.findById(id);
    return espace ? this.versResume(espace) : null;
  }

  /** Résumés des espaces demandés (les identifiants inconnus sont ignorés). */
  async trouverResumes(ids: string[]): Promise<ResumeEspace[]> {
    const espaces = await this.espaceRepository.findByIds([...new Set(ids)]);
    return espaces.map((e) => this.versResume(e));
  }

  /** L'espace existe-t-il et est-il actif dans une école active ? */
  async estActif(id: string): Promise<boolean> {
    const ids = await this.espaceRepository.idsActifs([id]);
    return ids.length === 1;
  }

  /** Ne garde que les espaces actifs d'écoles actives. */
  async filtrerActifs(ids: string[]): Promise<string[]> {
    return this.espaceRepository.idsActifs([...new Set(ids)]);
  }

  /** Espace système `public` ou `ecole` d'une école. */
  async trouverEspaceSysteme(
    ecoleId: string,
    roleSysteme: 'public' | 'ecole',
  ): Promise<ResumeEspace | null> {
    const espace = await this.espaceRepository.findSysteme(ecoleId, roleSysteme);
    return espace ? this.versResume(espace) : null;
  }

  /** Tous les espaces d'une école (pour proposer un espace fixe ou variable). */
  async listerParEcole(ecoleId: string): Promise<ResumeEspace[]> {
    const espaces = await this.espaceRepository.findByEcole(ecoleId);
    return espaces.map((e) => this.versResume(e));
  }

  /** Espaces donnés et leurs ancêtres, limités aux espaces actifs d'écoles actives. */
  async idsAvecAncetres(ids: string[]): Promise<string[]> {
    return this.espaceRepository.idsAvecAncetresActifs([...new Set(ids)]);
  }

  /** Espaces actifs des écoles données (toutes les écoles si null). */
  async idsActifsDesEcoles(ecoleIds: string[] | null): Promise<string[]> {
    return this.espaceRepository.idsActifsParEcoles(ecoleIds);
  }

  // ---------------------------------------------------------------------------
  // Opérations du portail
  // ---------------------------------------------------------------------------

  /**
   * Création d'un espace documentaire
   */
  async creer(
    dto: CreateEspaceDto,
    auteurId?: string,
    perimetre?: PerimetreAppelant,
  ): Promise<EspaceResponseDto> {
    if (perimetre) {
      exigerDansEcole(perimetre, Permission.GERER_ESPACES, dto.ecole_id, 'École introuvable');
    }

    // Si un parent est renseigné, validation des règles d'arbre
    if (dto.parent_id) {
      const parent = await this.espaceRepository.findById(dto.parent_id);
      if (!parent) {
        throw new NotFoundException(`Espace parent ${dto.parent_id} introuvable`);
      }
      // Règle 4.2 : Le parent doit appartenir à la même école
      if (parent.ecole_id !== dto.ecole_id) {
        throw new BadRequestException('L’espace parent doit appartenir à la même école');
      }

      // Règle 4.2 : Profondeur maximale
      const prof = await this.espaceRepository.getProfondeur(parent.id);
      if (prof >= PROFONDEUR_MAX_DEFAUT) {
        throw new BadRequestException(
          `La profondeur maximale de l’arborescence (${PROFONDEUR_MAX_DEFAUT} niveaux) serait dépassée.`,
        );
      }
    }

    const nouvelEspace = await this.espaceRepository.create({
      ecole_id: dto.ecole_id,
      parent_id: dto.parent_id || null,
      type_id: dto.type_id || null,
      nom: dto.nom.trim(),
      description: dto.description?.trim() || null,
      confidentialite: dto.confidentialite || 'interne',
      statut: StatutEspace.ACTIF,
    });

    this.logger.log(`Espace documentaire créé: ${nouvelEspace.nom} (${nouvelEspace.id})`);

    this.eventEmitter.emit(
      EspaceCreeEvent.EVENT_NAME,
      new EspaceCreeEvent(nouvelEspace, auteurId),
    );

    return this.trouverParId(nouvelEspace.id);
  }

  /**
   * Mise à jour des informations d'un espace
   */
  async modifier(
    id: string,
    dto: UpdateEspaceDto,
    auteurId?: string,
    perimetre?: PerimetreAppelant,
  ): Promise<EspaceResponseDto> {
    const espace = await this.chargerPourEcriture(id, perimetre);

    if (dto.nom !== undefined) {
      espace.nom = dto.nom.trim();
    }
    if (dto.description !== undefined) {
      espace.description = dto.description?.trim() || null;
    }
    if (dto.type_id !== undefined) {
      espace.type_id = dto.type_id || null;
    }
    if (dto.confidentialite !== undefined) {
      espace.confidentialite = dto.confidentialite;
    }
    if (dto.statut !== undefined && dto.statut !== espace.statut) {
      // Le changement de statut passe par la même règle que la route dédiée
      return this.changerStatut(id, dto.statut, auteurId, perimetre);
    }

    const sauvegarde = await this.espaceRepository.save(espace);

    this.eventEmitter.emit(
      EspaceModifieEvent.EVENT_NAME,
      new EspaceModifieEvent(sauvegarde, dto, auteurId),
    );

    return this.trouverParId(sauvegarde.id);
  }

  /**
   * Déplacement d'un espace vers un autre parent (ou vers la racine)
   */
  async deplacer(
    id: string,
    dto: DeplacerEspaceDto,
    auteurId?: string,
    perimetre?: PerimetreAppelant,
  ): Promise<EspaceResponseDto> {
    const espace = await this.chargerPourEcriture(id, perimetre);

    // Règle 4.2 / 12 : Les espaces système ne peuvent pas être déplacés
    if (espace.role_systeme) {
      throw new BadRequestException('Les espaces système (Public ou École) ne peuvent pas être déplacés');
    }

    const ancienParentId = espace.parent_id;
    const nouveauParentId = dto.nouveau_parent_id || null;

    if (ancienParentId === nouveauParentId) {
      return this.trouverParId(id);
    }

    if (nouveauParentId) {
      // 1. Vérifier existence du nouveau parent
      const parent = await this.espaceRepository.findById(nouveauParentId);
      if (!parent) {
        throw new NotFoundException(`Nouvel espace parent ${nouveauParentId} introuvable`);
      }

      // 2. Règle : même école
      if (parent.ecole_id !== espace.ecole_id) {
        throw new BadRequestException('Le nouvel espace parent doit appartenir à la même école');
      }

      // 3. Règle anti-cycle : le nouveau parent ne peut pas être un descendant de l'espace déplacé
      if (nouveauParentId === espace.id) {
        throw new BadRequestException('Un espace ne peut pas être son propre parent');
      }
      const descendants = await this.espaceRepository.findDescendantsIds(espace.id);
      if (descendants.includes(nouveauParentId)) {
        throw new BadRequestException(
          'Impossible de déplacer cet espace : le nouveau parent sélectionné est l’un de ses descendants (cycle interdit).',
        );
      }

      // 4. Règle profondeur maximale
      const profParent = await this.espaceRepository.getProfondeur(parent.id);
      if (profParent >= PROFONDEUR_MAX_DEFAUT) {
        throw new BadRequestException(
          `Ce déplacement dépasserait la profondeur maximale de ${PROFONDEUR_MAX_DEFAUT} niveaux.`,
        );
      }
    }

    espace.parent_id = nouveauParentId;
    await this.espaceRepository.save(espace);

    this.logger.log(`Espace ${espace.nom} (${espace.id}) déplacé vers parent ${nouveauParentId}`);

    this.eventEmitter.emit(
      EspaceDeplaceEvent.EVENT_NAME,
      new EspaceDeplaceEvent(espace, ancienParentId, nouveauParentId, auteurId),
    );

    return this.trouverParId(id);
  }

  /**
   * Activation / Désactivation d'un espace
   */
  async changerStatut(
    id: string,
    statut: StatutEspace,
    auteurId?: string,
    perimetre?: PerimetreAppelant,
  ): Promise<EspaceResponseDto> {
    if (statut !== StatutEspace.ACTIF && statut !== StatutEspace.INACTIF) {
      throw new BadRequestException('Statut invalide : « actif » ou « inactif » attendu.');
    }
    const espace = await this.chargerPourEcriture(id, perimetre);

    // Règle 12 : L'espace 'ecole' ne se désactive pas séparément
    if (espace.role_systeme === RoleSystemeEspace.ECOLE) {
      throw new BadRequestException('L’espace système école ne peut pas être désactivé séparément de l’école.');
    }

    espace.statut = statut;
    await this.espaceRepository.save(espace);

    if (statut === StatutEspace.INACTIF) {
      this.eventEmitter.emit(
        EspaceDesactiveEvent.EVENT_NAME,
        new EspaceDesactiveEvent(espace, auteurId),
      );
    } else {
      this.eventEmitter.emit(
        EspaceReactiveEvent.EVENT_NAME,
        new EspaceReactiveEvent(espace, auteurId),
      );
    }

    return this.trouverParId(id);
  }

  /**
   * Suppression d'un espace (seulement si vide et sans enfants)
   */
  async supprimer(id: string, auteurId?: string, perimetre?: PerimetreAppelant): Promise<void> {
    const espace = await this.chargerPourEcriture(id, perimetre);

    // Règle 12 : Espaces système non supprimables
    if (espace.role_systeme) {
      throw new BadRequestException('Les espaces système ne peuvent pas être supprimés.');
    }

    // Règle 9.2 : Ne peut être supprimé s'il contient des sous-espaces
    const nbEnfants = await this.espaceRepository.countSousEspaces(id);
    if (nbEnfants > 0) {
      throw new BadRequestException(
        `Cet espace possède ${nbEnfants} sous-espace(s). Déplacez-les ou supprimez-les avant de pouvoir supprimer cet espace.`,
      );
    }

    // Règle 9.2 : Ne peut être supprimé s'il contient des documents
    const docStats = await this.espaceRepository.getDocumentsStats(id);
    if (docStats.count > 0) {
      throw new BadRequestException(
        `Cet espace contient ${docStats.count} document(s). Videz son contenu ou désactivez-le.`,
      );
    }

    const ecoleId = espace.ecole_id;
    await this.espaceRepository.remove(espace);

    this.logger.log(`Espace supprimé: ${espace.nom} (${id})`);

    this.eventEmitter.emit(
      EspaceSupprimeEvent.EVENT_NAME,
      new EspaceSupprimeEvent(id, ecoleId, auteurId),
    );
  }

  /**
   * Détails complets d'un espace avec stats locales
   */
  async trouverParId(id: string, perimetre?: PerimetreAppelant): Promise<EspaceResponseDto> {
    const espace = await this.espaceRepository.findById(id);
    if (!espace || !this.estVisible(espace.ecole_id, perimetre)) {
      throw new NotFoundException(MESSAGE_INTROUVABLE);
    }

    return this.formaterReponse(espace);
  }

  /**
   * Liste paginée avec filtres
   */
  async lister(query: QueryEspaceDto, perimetre?: PerimetreAppelant): Promise<PaginatedEspacesResponseDto> {
    const [espaces, total] = await this.espaceRepository.findWithFilters(
      query,
      this.ecolesLecture(perimetre),
    );
    const page = query.page || 1;
    const limit = query.limit || 10;

    const data = await Promise.all(espaces.map((e) => this.formaterReponse(e)));

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Construction de l'arbre hiérarchique pour la vue Figma Weave
   */
  async trouverArbre(ecoleId?: string, perimetre?: PerimetreAppelant): Promise<EspaceResponseDto[]> {
    const tousEspaces = await this.espaceRepository.findAllForArbre(
      ecoleId,
      this.ecolesLecture(perimetre),
    );
    const dtoMap = new Map<string, EspaceResponseDto>();

    // 1. Convertir chaque entité en DTO
    for (const e of tousEspaces) {
      dtoMap.set(e.id, {
        id: e.id,
        ecole_id: e.ecole_id,
        ecole_nom: e.ecole?.nom,
        parent_id: e.parent_id,
        parent_nom: e.parent?.nom,
        type_id: e.type_id,
        type_nom: e.type?.nom,
        type_couleur: e.type?.couleur,
        type_icone: e.type?.icone,
        role_systeme: e.role_systeme,
        nom: e.nom,
        description: e.description,
        statut: e.statut,
        confidentialite: e.confidentialite,
        ordre: e.ordre,
        nb_sous_espaces: 0,
        nb_documents: 0,
        taille_documents_octets: 0,
        enfants: [],
        cree_a: e.cree_a,
        mis_a_jour_a: e.mis_a_jour_a,
      });
    }

    // 2. Assembler les enfants dans leurs parents respectifs
    const racines: EspaceResponseDto[] = [];
    for (const dto of dtoMap.values()) {
      if (dto.parent_id && dtoMap.has(dto.parent_id)) {
        const parentDto = dtoMap.get(dto.parent_id)!;
        parentDto.enfants = parentDto.enfants || [];
        parentDto.enfants.push(dto);
        parentDto.nb_sous_espaces += 1;
      } else {
        racines.push(dto);
      }
    }

    return racines;
  }

  /**
   * Ancêtres d'un ou plusieurs espaces (pour le filtre RAG)
   */
  async trouverAncetres(espaceIds: string[], perimetre?: PerimetreAppelant): Promise<EspaceResponseDto[]> {
    if (perimetre) {
      const espaces = await this.espaceRepository.findByIds(espaceIds);
      if (espaces.some((e) => !this.estVisible(e.ecole_id, perimetre))) {
        throw new NotFoundException(MESSAGE_INTROUVABLE);
      }
    }
    const ancetres = await this.espaceRepository.ancetresDe(espaceIds);
    return Promise.all(ancetres.map((e) => this.formaterReponse(e)));
  }

  /**
   * Statistiques globales
   */
  async trouverStatistiques(ecoleId?: string, perimetre?: PerimetreAppelant): Promise<StatistiquesEspacesDto> {
    return this.espaceRepository.getStatistiques(ecoleId, this.ecolesLecture(perimetre));
  }

  /**
   * Catalogue des types d'espaces
   */
  async listerTypes(ecoleId?: string): Promise<TypeEspaceResponseDto[]> {
    const types = await this.typeEspaceRepository.findAll(ecoleId);
    return types.map((t) => ({
      id: t.id,
      ecole_id: t.ecole_id,
      nom: t.nom,
      icone: t.icone,
      couleur: t.couleur,
    }));
  }

  async creerType(dto: CreateTypeEspaceDto, perimetre?: PerimetreAppelant): Promise<TypeEspaceResponseDto> {
    if (perimetre) {
      // Un type sans école est commun à toute la plateforme : réservé à l'administrateur de plateforme
      exigerDansEcole(perimetre, Permission.GERER_ESPACES, dto.ecole_id ?? null, 'École introuvable');
    }
    const type = await this.typeEspaceRepository.create(dto);
    return {
      id: type.id,
      ecole_id: type.ecole_id,
      nom: type.nom,
      icone: type.icone,
      couleur: type.couleur,
    };
  }

  // ---------------------------------------------------------------------------
  // Outils internes
  // ---------------------------------------------------------------------------

  /** Écoles lisibles par l'appelant (null = toutes). Sans périmètre : appel interne, pas de filtre. */
  private ecolesLecture(perimetre?: PerimetreAppelant): string[] | null {
    if (!perimetre) return null;
    return ecolesVisibles(perimetre, PERMISSIONS_ADMINISTRATION);
  }

  private estVisible(ecoleId: string, perimetre?: PerimetreAppelant): boolean {
    const ecoles = this.ecolesLecture(perimetre);
    return ecoles === null || ecoles.includes(ecoleId);
  }

  /**
   * Charge un espace pour le modifier. Hors du périmètre `gerer_espaces` de l'appelant,
   * on répond 404 si l'espace est invisible, 403 s'il est seulement en lecture seule.
   */
  private async chargerPourEcriture(id: string, perimetre?: PerimetreAppelant): Promise<Espace> {
    const espace = await this.espaceRepository.findById(id);
    if (!espace || !this.estVisible(espace.ecole_id, perimetre)) {
      throw new NotFoundException(MESSAGE_INTROUVABLE);
    }
    if (perimetre) {
      exigerDansEcole(perimetre, Permission.GERER_ESPACES, espace.ecole_id, MESSAGE_INTROUVABLE);
    }
    return espace;
  }

  private versResume(espace: Espace): ResumeEspace {
    return {
      id: espace.id,
      nom: espace.nom,
      ecole_id: espace.ecole_id,
      ecole_nom: espace.ecole?.nom ?? null,
      parent_id: espace.parent_id,
      statut: espace.statut,
      role_systeme: espace.role_systeme,
    };
  }

  private async formaterReponse(espace: Espace): Promise<EspaceResponseDto> {
    const [nbSousEspaces, docStats] = await Promise.all([
      this.espaceRepository.countSousEspaces(espace.id),
      this.espaceRepository.getDocumentsStats(espace.id),
    ]);

    return {
      id: espace.id,
      ecole_id: espace.ecole_id,
      ecole_nom: espace.ecole?.nom,
      parent_id: espace.parent_id,
      parent_nom: espace.parent?.nom,
      type_id: espace.type_id,
      type_nom: espace.type?.nom,
      type_couleur: espace.type?.couleur,
      type_icone: espace.type?.icone,
      role_systeme: espace.role_systeme,
      nom: espace.nom,
      description: espace.description,
      statut: espace.statut,
      confidentialite: espace.confidentialite,
      ordre: espace.ordre,
      nb_sous_espaces: nbSousEspaces,
      nb_documents: docStats.count,
      taille_documents_octets: docStats.totalTaille,
      cree_a: espace.cree_a,
      mis_a_jour_a: espace.mis_a_jour_a,
    };
  }
}
