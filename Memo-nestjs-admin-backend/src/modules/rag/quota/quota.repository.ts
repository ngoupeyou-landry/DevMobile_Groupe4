import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

export interface UsageEcole {
  ecole_id: string;
  periode: string;
  questions: number;
  quota_reference: number | null;
  nb_comptes: number;
  part_utilisateur: number | null;
  alerte_seuil_envoyee: boolean;
  alerte_max_envoyee: boolean;
}

export interface UsageUtilisateur {
  utilisateur_id: string;
  periode: string;
  ecole_id: string;
  questions: number;
  alerte_seuil_envoyee: boolean;
  alerte_max_envoyee: boolean;
}

export interface ParametresPeriode {
  ecoleId: string;
  periode: string;
  quota: number | null;
  nbComptes: number;
  part: number | null;
}

/** Accès aux tables de consommation `rag.usage_ecole` et `rag.usage_utilisateur`. */
@Injectable()
export class QuotaRepository {
  constructor(private readonly dataSource: DataSource) {}

  transaction<T>(travail: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.dataSource.transaction(travail);
  }

  async lireEcole(ecoleId: string, periode: string, manager?: EntityManager, verrouiller = false): Promise<UsageEcole | null> {
    const lignes: UsageEcole[] = await (manager ?? this.dataSource).query(
      `SELECT * FROM rag.usage_ecole WHERE ecole_id = $1 AND periode = $2${verrouiller ? ' FOR UPDATE' : ''}`,
      [ecoleId, periode],
    );
    return lignes[0] ?? null;
  }

  async lireUtilisateur(
    utilisateurId: string,
    periode: string,
    manager?: EntityManager,
    verrouiller = false,
  ): Promise<UsageUtilisateur | null> {
    const lignes: UsageUtilisateur[] = await (manager ?? this.dataSource).query(
      `SELECT * FROM rag.usage_utilisateur WHERE utilisateur_id = $1 AND periode = $2${verrouiller ? ' FOR UPDATE' : ''}`,
      [utilisateurId, periode],
    );
    return lignes[0] ?? null;
  }

  /** Première question du mois : la part est figée. Sans effet si la ligne existe déjà. */
  async initialiserEcole(manager: EntityManager, p: ParametresPeriode): Promise<void> {
    await manager.query(
      `INSERT INTO rag.usage_ecole (ecole_id, periode, quota_reference, nb_comptes, part_utilisateur)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (ecole_id, periode) DO NOTHING`,
      [p.ecoleId, p.periode, p.quota, p.nbComptes, p.part],
    );
  }

  /** Le quota de l'école a changé en cours de mois : nouvelle part, alertes réarmées. */
  async recalculerEcole(manager: EntityManager, p: ParametresPeriode): Promise<void> {
    await manager.query(
      `UPDATE rag.usage_ecole
         SET quota_reference = $3, nb_comptes = $4, part_utilisateur = $5,
             alerte_seuil_envoyee = false, alerte_max_envoyee = false, mis_a_jour_a = now()
       WHERE ecole_id = $1 AND periode = $2`,
      [p.ecoleId, p.periode, p.quota, p.nbComptes, p.part],
    );
  }

  async initialiserUtilisateur(manager: EntityManager, utilisateurId: string, ecoleId: string, periode: string): Promise<void> {
    await manager.query(
      `INSERT INTO rag.usage_utilisateur (utilisateur_id, periode, ecole_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (utilisateur_id, periode) DO NOTHING`,
      [utilisateurId, periode, ecoleId],
    );
  }

  async incrementer(manager: EntityManager, ecoleId: string, utilisateurId: string, periode: string): Promise<void> {
    await manager.query(
      `UPDATE rag.usage_ecole SET questions = questions + 1, mis_a_jour_a = now() WHERE ecole_id = $1 AND periode = $2`,
      [ecoleId, periode],
    );
    await manager.query(
      `UPDATE rag.usage_utilisateur SET questions = questions + 1, mis_a_jour_a = now()
       WHERE utilisateur_id = $1 AND periode = $2`,
      [utilisateurId, periode],
    );
  }

  /** Annulation d'une réservation (génération échouée) : jamais en dessous de zéro. */
  async decrementer(ecoleId: string, utilisateurId: string, periode: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE rag.usage_ecole SET questions = GREATEST(questions - 1, 0), mis_a_jour_a = now()
         WHERE ecole_id = $1 AND periode = $2`,
        [ecoleId, periode],
      );
      await manager.query(
        `UPDATE rag.usage_utilisateur SET questions = GREATEST(questions - 1, 0), mis_a_jour_a = now()
         WHERE utilisateur_id = $1 AND periode = $2`,
        [utilisateurId, periode],
      );
    });
  }

  async marquerAlertesEcole(
    manager: EntityManager,
    ecoleId: string,
    periode: string,
    alertes: { seuil?: boolean; max?: boolean },
  ): Promise<void> {
    if (!alertes.seuil && !alertes.max) return;
    await manager.query(
      `UPDATE rag.usage_ecole
         SET alerte_seuil_envoyee = alerte_seuil_envoyee OR $3, alerte_max_envoyee = alerte_max_envoyee OR $4
       WHERE ecole_id = $1 AND periode = $2`,
      [ecoleId, periode, !!alertes.seuil, !!alertes.max],
    );
  }

  async marquerAlertesUtilisateur(
    manager: EntityManager,
    utilisateurId: string,
    periode: string,
    alertes: { seuil?: boolean; max?: boolean },
  ): Promise<void> {
    if (!alertes.seuil && !alertes.max) return;
    await manager.query(
      `UPDATE rag.usage_utilisateur
         SET alerte_seuil_envoyee = alerte_seuil_envoyee OR $3, alerte_max_envoyee = alerte_max_envoyee OR $4
       WHERE utilisateur_id = $1 AND periode = $2`,
      [utilisateurId, periode, !!alertes.seuil, !!alertes.max],
    );
  }
}
