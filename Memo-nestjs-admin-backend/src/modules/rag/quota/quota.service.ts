import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EntityManager } from 'typeorm';
import { EcolesService, ModeDepassement } from '../../ecoles';
import { UtilisateursService } from '../../utilisateurs';
import { PerimetreAppelant } from '../../../shared/acces/perimetre';
import {
  EVENEMENTS,
  EvenementQuestionRefusee,
  EvenementQuotaAlerte,
} from '../../../shared/events/noms-evenements';
import { ParametresPeriode, QuotaRepository, UsageEcole, UsageUtilisateur } from './quota.repository';

/** Résultat d'une réservation, à confirmer (rien à faire) ou à annuler si la génération échoue. */
export interface Reservation {
  /** Faux : la question est refusée (quota atteint en mode `blocage`). */
  autorisee: boolean;
  /** Vrai si une question a été décomptée (à annuler en cas d'échec). */
  comptee: boolean;
  ecoleId: string | null;
  utilisateurId: string;
  periode: string;
  /** Message à afficher à la personne (seuil ou quota atteint en mode `alerte`). */
  avertissement: string | null;
  /** Message clair en cas de refus. */
  motifRefus: string | null;
  codeRefus: EvenementQuestionRefusee['motif'] | null;
}

export interface EtatQuota {
  periode: string;
  /** Administrateur : ni limité, ni compté. */
  exempte: boolean;
  /** Pas de quota défini pour l'école. */
  illimite: boolean;
  mode: ModeDepassement | null;
  seuil_alerte_pct: number | null;
  questions_utilisees: number;
  part: number | null;
  restantes: number | null;
  /** Date de remise à zéro (1er du mois suivant, minuit, fuseau de la plateforme). */
  reinitialisation: string;
}

/**
 * Quota de questions (README Écoles, section 10 ; README RAG, 7.5).
 *
 * - Unité : la question servie par génération, par mois calendaire (fuseau QUOTA_FUSEAU).
 * - Le quota de l'école est réparti équitablement : part = quota ÷ comptes actifs non
 *   administrateurs, arrondi vers le bas, FIGÉE à la première question du mois (recalculée
 *   seulement si l'administrateur change le quota en cours de mois).
 * - Un nouvel arrivant reçoit la même part, sans que l'école ne dépasse jamais son total.
 * - Administrateurs (école et plateforme) : ni limités, ni comptés.
 * - Réservation atomique juste avant l'appel au modèle (verrou sur la ligne de l'école) ;
 *   annulée si la génération échoue.
 * - `blocage` : refus clair + `question.refusee` ; `alerte` : la question passe, avec avertissement.
 * - `quota.alerte` au seuil, puis à 100 %, une seule fois par mois et par portée.
 */
@Injectable()
export class QuotaService {
  private readonly logger = new Logger(QuotaService.name);
  private readonly fuseau: string;

  constructor(
    private readonly repository: QuotaRepository,
    private readonly ecoles: EcolesService,
    private readonly utilisateurs: UtilisateursService,
    private readonly eventEmitter: EventEmitter2,
    config: ConfigService,
  ) {
    this.fuseau = config.get<string>('QUOTA_FUSEAU') || 'Africa/Douala';
  }

  /** La personne est-elle hors quota (administrateur de son école ou de la plateforme) ? */
  estExempte(perimetre: PerimetreAppelant): boolean {
    return (
      !perimetre.ecoleRattachementId ||
      perimetre.estAdminPlateforme ||
      (perimetre.ecolesAdministrees ?? []).includes(perimetre.ecoleRattachementId)
    );
  }

  /** Réserve une question pour la personne. Ne lève pas d'erreur métier : lire `autorisee`. */
  async reserver(perimetre: PerimetreAppelant, maintenant = new Date()): Promise<Reservation> {
    const periode = periodeDe(maintenant, this.fuseau);
    const ecoleId = perimetre.ecoleRattachementId || null;
    const base: Reservation = {
      autorisee: true,
      comptee: false,
      ecoleId,
      utilisateurId: perimetre.utilisateurId,
      periode,
      avertissement: null,
      motifRefus: null,
      codeRefus: null,
    };
    if (!ecoleId || this.estExempte(perimetre)) return base;

    const ecole = await this.ecoles.findById(ecoleId);
    const quota = ecole?.quota_questions_mois ?? null;
    const mode = ecole?.mode_depassement ?? ModeDepassement.ALERTE;
    const seuil = ecole?.seuil_alerte_pct ?? 80;

    // Paramètres de la période, lus HORS transaction (ils viennent d'autres modules)
    const existant = await this.repository.lireEcole(ecoleId, periode);
    const aRecalculer = !existant || existant.quota_reference !== quota;
    const parametres = aRecalculer ? await this.parametres(ecoleId, periode, quota) : null;

    const alertes: EvenementQuotaAlerte[] = [];
    const resultat = await this.repository.transaction(async (manager) => {
      if (parametres) {
        await this.repository.initialiserEcole(manager, parametres);
        if (existant) await this.repository.recalculerEcole(manager, parametres);
      }
      // Verrou : deux questions simultanées ne peuvent pas dépasser la limite ensemble
      const usageEcole = (await this.repository.lireEcole(ecoleId, periode, manager, true))!;
      await this.repository.initialiserUtilisateur(manager, perimetre.utilisateurId, ecoleId, periode);
      const usagePersonne = (await this.repository.lireUtilisateur(perimetre.utilisateurId, periode, manager, true))!;

      const part = usageEcole.part_utilisateur;
      const limiteEcole = usageEcole.quota_reference;
      const partAtteinte = part !== null && usagePersonne.questions >= part;
      const ecoleAtteinte = limiteEcole !== null && usageEcole.questions >= limiteEcole;

      if ((partAtteinte || ecoleAtteinte) && mode === ModeDepassement.BLOCAGE) {
        const codeRefus = partAtteinte ? 'quota_utilisateur' : 'quota_ecole';
        return {
          ...base,
          autorisee: false,
          codeRefus,
          motifRefus:
            codeRefus === 'quota_utilisateur'
              ? `Vous avez atteint votre quota de ${part} question${part === 1 ? '' : 's'} pour ce mois. ` +
                `Il sera renouvelé le ${dateReinitialisation(periode)}.`
              : `Le quota de questions de votre école est épuisé pour ce mois. ` +
                `Il sera renouvelé le ${dateReinitialisation(periode)}.`,
        } as Reservation;
      }

      await this.repository.incrementer(manager, ecoleId, perimetre.utilisateurId, periode);
      const apresPersonne = usagePersonne.questions + 1;
      const apresEcole = usageEcole.questions + 1;

      alertes.push(
        ...(await this.alertesPersonne(manager, usagePersonne, apresPersonne, part, seuil)),
        ...(await this.alertesEcole(manager, usageEcole, apresEcole, limiteEcole, seuil)),
      );

      let avertissement: string | null = null;
      if (partAtteinte || ecoleAtteinte) {
        avertissement = partAtteinte
          ? `Vous avez dépassé votre quota mensuel de ${part} question${part === 1 ? '' : 's'}. ` +
            'Votre question est traitée, et l’administration de votre école en est informée.'
          : 'Le quota mensuel de questions de votre école est dépassé. Votre question est traitée, ' +
            'et l’administration de votre école en est informée.';
      } else if (part !== null && part > 0 && (apresPersonne * 100) / part >= seuil) {
        avertissement = `Vous avez utilisé ${apresPersonne} question${apresPersonne === 1 ? '' : 's'} sur ${part} ce mois-ci.`;
      }
      return { ...base, comptee: true, avertissement };
    });

    // Événements après validation de la transaction
    for (const alerte of alertes) this.eventEmitter.emit(EVENEMENTS.QUOTA_ALERTE, alerte);
    return resultat;
  }

  /** Annule une réservation : génération échouée, ou personne partie avant le premier mot. */
  async annuler(reservation: Reservation | null): Promise<void> {
    if (!reservation?.comptee || !reservation.ecoleId) return;
    try {
      await this.repository.decrementer(reservation.ecoleId, reservation.utilisateurId, reservation.periode);
    } catch (err: any) {
      this.logger.error(`Annulation de quota impossible : ${err?.message}`);
    }
  }

  /** Annonce d'un refus (Notifications, Audit). */
  signalerRefus(reservation: Reservation, messageId: string | null): void {
    if (!reservation.ecoleId || !reservation.codeRefus) return;
    const evenement: EvenementQuestionRefusee = {
      messageId,
      utilisateurId: reservation.utilisateurId,
      ecoleId: reservation.ecoleId,
      periode: reservation.periode,
      motif: reservation.codeRefus,
    };
    this.eventEmitter.emit(EVENEMENTS.QUESTION_REFUSEE, evenement);
  }

  /** Où en est la personne ce mois-ci (affiché par l'application mobile). */
  async etat(perimetre: PerimetreAppelant, maintenant = new Date()): Promise<EtatQuota> {
    const periode = periodeDe(maintenant, this.fuseau);
    const commun = { periode, reinitialisation: debutPeriodeSuivante(periode) };
    if (this.estExempte(perimetre)) {
      return {
        ...commun,
        exempte: true,
        illimite: true,
        mode: null,
        seuil_alerte_pct: null,
        questions_utilisees: 0,
        part: null,
        restantes: null,
      };
    }
    const ecoleId = perimetre.ecoleRattachementId;
    const [ecole, usageEcole, usagePersonne] = await Promise.all([
      this.ecoles.findById(ecoleId),
      this.repository.lireEcole(ecoleId, periode),
      this.repository.lireUtilisateur(perimetre.utilisateurId, periode),
    ]);
    const quota = ecole?.quota_questions_mois ?? null;
    const utilisees = usagePersonne?.questions ?? 0;
    let part: number | null = null;
    if (quota !== null) {
      part =
        usageEcole && usageEcole.quota_reference === quota
          ? usageEcole.part_utilisateur
          : (await this.parametres(ecoleId, periode, quota)).part;
    }
    return {
      ...commun,
      exempte: false,
      illimite: quota === null,
      mode: ecole?.mode_depassement ?? null,
      seuil_alerte_pct: ecole?.seuil_alerte_pct ?? null,
      questions_utilisees: utilisees,
      part,
      restantes: part === null ? null : Math.max(part - utilisees, 0),
    };
  }

  private async parametres(ecoleId: string, periode: string, quota: number | null): Promise<ParametresPeriode> {
    if (quota === null) return { ecoleId, periode, quota, nbComptes: 0, part: null };
    const nbComptes = await this.utilisateurs.compterComptesQuota(ecoleId);
    return { ecoleId, periode, quota, nbComptes, part: calculerPart(quota, nbComptes) };
  }

  private async alertesPersonne(
    manager: EntityManager,
    usage: UsageUtilisateur,
    apres: number,
    part: number | null,
    seuil: number,
  ): Promise<EvenementQuotaAlerte[]> {
    const niveaux = niveauxFranchis(apres, part, seuil, usage);
    await this.repository.marquerAlertesUtilisateur(manager, usage.utilisateur_id, usage.periode, niveaux);
    return this.versAlertes(niveaux, 'utilisateur', usage.ecole_id, usage.utilisateur_id, usage.periode, apres, part);
  }

  private async alertesEcole(
    manager: EntityManager,
    usage: UsageEcole,
    apres: number,
    limite: number | null,
    seuil: number,
  ): Promise<EvenementQuotaAlerte[]> {
    const niveaux = niveauxFranchis(apres, limite, seuil, usage);
    await this.repository.marquerAlertesEcole(manager, usage.ecole_id, usage.periode, niveaux);
    return this.versAlertes(niveaux, 'ecole', usage.ecole_id, null, usage.periode, apres, limite);
  }

  private versAlertes(
    niveaux: { seuil: boolean; max: boolean },
    portee: EvenementQuotaAlerte['portee'],
    ecoleId: string,
    utilisateurId: string | null,
    periode: string,
    utilisees: number,
    limite: number | null,
  ): EvenementQuotaAlerte[] {
    if (limite === null) return [];
    const pourcentage = limite > 0 ? Math.round((utilisees * 100) / limite) : 100;
    const commun = { portee, ecoleId, utilisateurId, periode, utilisees, limite, pourcentage };
    // À 100 %, une seule alerte « atteint » (le seuil est forcément franchi aussi)
    if (niveaux.max) return [{ ...commun, niveau: 'atteint' }];
    if (niveaux.seuil) return [{ ...commun, niveau: 'seuil' }];
    return [];
  }
}

// -----------------------------------------------------------------------------
// Règles de calcul (pures, testées)
// -----------------------------------------------------------------------------

/** Part par personne : quota ÷ comptes comptés, arrondi vers le bas (la somme ne dépasse jamais le quota). */
export function calculerPart(quota: number, nbComptes: number): number {
  return Math.floor(quota / Math.max(nbComptes, 1));
}

/** Seuils franchis par cette question, et pas encore annoncés. */
export function niveauxFranchis(
  apres: number,
  limite: number | null,
  seuilPct: number,
  dejaEnvoye: { alerte_seuil_envoyee: boolean; alerte_max_envoyee: boolean },
): { seuil: boolean; max: boolean } {
  if (limite === null) return { seuil: false, max: false };
  const pct = limite > 0 ? (apres * 100) / limite : 100;
  return {
    seuil: !dejaEnvoye.alerte_seuil_envoyee && pct >= seuilPct,
    max: !dejaEnvoye.alerte_max_envoyee && apres >= limite,
  };
}

/** Période « AAAA-MM » dans le fuseau de la plateforme. */
export function periodeDe(date: Date, fuseau: string): string {
  const parties = new Intl.DateTimeFormat('en-CA', { timeZone: fuseau, year: 'numeric', month: '2-digit' }).formatToParts(
    date,
  );
  const annee = parties.find((p) => p.type === 'year')?.value;
  const mois = parties.find((p) => p.type === 'month')?.value;
  return `${annee}-${mois}`;
}

/** Premier jour de la période suivante, « AAAA-MM-01 ». */
export function debutPeriodeSuivante(periode: string): string {
  const [annee, mois] = periode.split('-').map(Number);
  const suivant = mois === 12 ? { a: annee + 1, m: 1 } : { a: annee, m: mois + 1 };
  return `${suivant.a}-${String(suivant.m).padStart(2, '0')}-01`;
}

/** Date lisible de remise à zéro : « 1er juillet 2026 ». */
function dateReinitialisation(periode: string): string {
  const [annee, mois] = debutPeriodeSuivante(periode).split('-').map(Number);
  const nomMois = new Intl.DateTimeFormat('fr-FR', { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(annee, mois - 1, 1)),
  );
  return `1er ${nomMois} ${annee}`;
}
