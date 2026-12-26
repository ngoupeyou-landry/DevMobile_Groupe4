import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Ecole, StatutEcole } from './entities/ecole.entity';
import { EcoleRepository } from './repositories/ecole.repository';
import { CreateEcoleDto } from './dto/create-ecole.dto';
import { UpdateEcoleDto } from './dto/update-ecole.dto';
import { UpdateStatutEcoleDto } from './dto/update-statut.dto';
import { QueryEcoleDto } from './dto/query-ecole.dto';
import { EcoleResponseDto, PaginatedEcolesResponseDto } from './dto/ecole-response.dto';
import { StatistiquesEcolesDto } from './dto/statistiques-ecoles.dto';
import { EcoleCreeeEvent } from './events/ecole-creee.event';
import { EcoleModifieeEvent } from './events/ecole-modifiee.event';
import { EcoleDesactiveeEvent } from './events/ecole-desactivee.event';
import { EcoleReactiveeEvent } from './events/ecole-reactivee.event';
import { EcoleSuspendueEvent } from './events/ecole-suspendue.event';

@Injectable()
export class EcolesService {
  private readonly logger = new Logger(EcolesService.name);

  constructor(
    private readonly ecoleRepository: EcoleRepository,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Consultation publique pour d'autres modules métier
   */
  async trouverParId(id: string): Promise<EcoleResponseDto | null> {
    return this.ecoleRepository.findById(id);
  }

  /**
   * Méthode de compatibilité pour AuthModule et seed
   */
  async findById(id: string): Promise<Ecole | null> {
    return this.ecoleRepository.findRawById(id);
  }

  async findFirst(): Promise<Ecole | null> {
    return this.ecoleRepository.findFirst();
  }

  async estActive(id: string): Promise<boolean> {
    const ecole = await this.ecoleRepository.findRawById(id);
    return ecole ? ecole.statut === StatutEcole.ACTIVE : false;
  }

  /**
   * Liste courte des écoles pour les filtres et formulaires du portail.
   * `ecoleIds` null = toutes les écoles (administrateur de plateforme).
   */
  async listerOptions(
    ecoleIds: string[] | null,
  ): Promise<{ id: string; nom: string; statut: StatutEcole; domaine_google: string | null }[]> {
    return this.ecoleRepository.listerOptions(ecoleIds);
  }

  async domaineGoogle(id: string): Promise<string | null> {
    const ecole = await this.ecoleRepository.findRawById(id);
    return ecole ? ecole.domaine_google : null;
  }

  /**
   * Liste paginée avec recherche et filtres pour le portail admin
   */
  async listerEcoles(query: QueryEcoleDto): Promise<PaginatedEcolesResponseDto> {
    return this.ecoleRepository.findWithPaginationAndFilters(query);
  }

  /**
   * Statistiques globales des écoles (pour les 4 cartes du haut)
   */
  async obtenirStatistiques(): Promise<StatistiquesEcolesDto> {
    return this.ecoleRepository.getStatistiques();
  }

  /**
   * Régions disponibles
   */
  async obtenirRegions(): Promise<string[]> {
    return this.ecoleRepository.getDistinctRegions();
  }

  /**
   * Villes disponibles
   */
  async obtenirVilles(region?: string): Promise<string[]> {
    return this.ecoleRepository.getDistinctVilles(region);
  }

  /**
   * Création d'une nouvelle école
   */
  async creer(dto: CreateEcoleDto, auteurId?: string): Promise<EcoleResponseDto> {
    if (dto.domaine_google && dto.domaine_google.trim() !== '') {
      const domaineExistant = await this.ecoleRepository.findByDomaineGoogle(
        dto.domaine_google.trim().toLowerCase(),
      );
      if (domaineExistant) {
        throw new ConflictException(
          `Une école avec le domaine Google "${dto.domaine_google}" existe déjà.`,
        );
      }
    }

    const nouvelleEcole = await this.ecoleRepository.create({
      nom: dto.nom.trim(),
      domaine_google: dto.domaine_google ? dto.domaine_google.trim().toLowerCase() : null,
      statut: dto.statut || StatutEcole.ACTIVE,
      region: dto.region ? dto.region.trim() : null,
      ville: dto.ville ? dto.ville.trim() : null,
      description: dto.description ? dto.description.trim() : null,
      logo_url: dto.logo_url || null,
      responsables: dto.responsables || null,
      quota_questions_mois: dto.quota_questions_mois ?? null,
      seuil_alerte_pct: dto.seuil_alerte_pct ?? 80,
      mode_depassement: dto.mode_depassement,
    });

    this.logger.log(`École créée avec succès: ${nouvelleEcole.nom} (${nouvelleEcole.id})`);

    // Émission de l'événement inter-modules
    this.eventEmitter.emit(
      EcoleCreeeEvent.EVENT_NAME,
      new EcoleCreeeEvent(nouvelleEcole, auteurId),
    );

    const reponse = await this.ecoleRepository.findById(nouvelleEcole.id);
    return reponse!;
  }

  /**
   * Méthode de création rapide (rétro-compatibilité)
   */
  async create(nom: string, domaineGoogle?: string | null): Promise<Ecole> {
    return this.ecoleRepository.create({
      nom,
      domaine_google: domaineGoogle ?? null,
      statut: StatutEcole.ACTIVE,
    });
  }

  /**
   * Mise à jour des informations d'une école
   */
  async mettreAJour(
    id: string,
    dto: UpdateEcoleDto,
    auteurId?: string,
  ): Promise<EcoleResponseDto> {
    const existante = await this.ecoleRepository.findRawById(id);
    if (!existante) {
      throw new NotFoundException(`L'école avec l'ID ${id} n'a pas été trouvée.`);
    }

    if (
      dto.domaine_google &&
      dto.domaine_google.trim().toLowerCase() !== (existante.domaine_google || '').toLowerCase()
    ) {
      const domaineExistant = await this.ecoleRepository.findByDomaineGoogle(
        dto.domaine_google.trim().toLowerCase(),
      );
      if (domaineExistant && domaineExistant.id !== id) {
        throw new ConflictException(
          `Le domaine Google "${dto.domaine_google}" est déjà attribué à une autre école.`,
        );
      }
    }

    if (dto.nom !== undefined) existante.nom = dto.nom.trim();
    if (dto.domaine_google !== undefined) {
      existante.domaine_google = dto.domaine_google ? dto.domaine_google.trim().toLowerCase() : null;
    }
    if (dto.statut !== undefined) existante.statut = dto.statut;
    if (dto.region !== undefined) existante.region = dto.region ? dto.region.trim() : null;
    if (dto.ville !== undefined) existante.ville = dto.ville ? dto.ville.trim() : null;
    if (dto.description !== undefined) existante.description = dto.description ? dto.description.trim() : null;
    if (dto.logo_url !== undefined) existante.logo_url = dto.logo_url || null;
    if (dto.responsables !== undefined) existante.responsables = dto.responsables || null;
    if (dto.quota_questions_mois !== undefined) existante.quota_questions_mois = dto.quota_questions_mois;
    if (dto.seuil_alerte_pct !== undefined) existante.seuil_alerte_pct = dto.seuil_alerte_pct;
    if (dto.mode_depassement !== undefined) existante.mode_depassement = dto.mode_depassement;

    await this.ecoleRepository.save(existante);

    this.logger.log(`École mise à jour: ${existante.nom} (${existante.id})`);

    this.eventEmitter.emit(
      EcoleModifieeEvent.EVENT_NAME,
      new EcoleModifieeEvent(existante, dto, auteurId),
    );

    const reponse = await this.ecoleRepository.findById(existante.id);
    return reponse!;
  }

  /**
   * Changement de statut (Activer / Suspendre / Désactiver)
   * Note : Aucune suppression définitive selon le cadrage EF-AP-01
   */
  async changerStatut(
    id: string,
    dto: UpdateStatutEcoleDto,
    auteurId?: string,
  ): Promise<EcoleResponseDto> {
    const existante = await this.ecoleRepository.findRawById(id);
    if (!existante) {
      throw new NotFoundException(`L'école avec l'ID ${id} n'a pas été trouvée.`);
    }

    const ancienStatut = existante.statut;
    existante.statut = dto.statut;
    await this.ecoleRepository.save(existante);

    this.logger.log(
      `Statut de l'école ${existante.nom} changé de "${ancienStatut}" à "${dto.statut}"`,
    );

    if (dto.statut === StatutEcole.DESACTIVEE) {
      this.eventEmitter.emit(
        EcoleDesactiveeEvent.EVENT_NAME,
        new EcoleDesactiveeEvent(existante, dto.motif, auteurId),
      );
    } else if (dto.statut === StatutEcole.SUSPENDUE) {
      this.eventEmitter.emit(
        EcoleSuspendueEvent.EVENT_NAME,
        new EcoleSuspendueEvent(existante, dto.motif, auteurId),
      );
    } else if (dto.statut === StatutEcole.ACTIVE && ancienStatut !== StatutEcole.ACTIVE) {
      this.eventEmitter.emit(
        EcoleReactiveeEvent.EVENT_NAME,
        new EcoleReactiveeEvent(existante, auteurId),
      );
    }

    const reponse = await this.ecoleRepository.findById(existante.id);
    return reponse!;
  }
}
