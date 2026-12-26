import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { CategorieAudit, EntreeAudit, ResultatAudit } from './entities/entree-audit.entity';
import { calculerEmpreinte, normaliserDetails } from './empreinte';

export interface NouvelleEntreeAudit {
  action: string;
  categorie: CategorieAudit;
  resultat?: ResultatAudit;
  auteurId?: string | null;
  ecoleId?: string | null;
  cibleType?: string | null;
  cibleId?: string | null;
  details?: Record<string, unknown>;
}

export interface FiltreAudit {
  /** null = toutes les écoles (Administrateur plateforme). */
  ecoleIds: string[] | null;
  ecoleId?: string;
  categorie?: string;
  resultat?: string;
  auteurId?: string;
  cibleId?: string;
  recherche?: string;
  dateMin?: string;
  dateMax?: string;
  page: number;
  limite: number;
}

/** Verrou applicatif qui sérialise l'écriture du journal (API et Worker partagent la base). */
const CLE_VERROU = 74_201_301;

@Injectable()
export class AuditRepository {
  constructor(@InjectRepository(EntreeAudit) private readonly journal: Repository<EntreeAudit>) {}

  /**
   * Ajoute une entrée chaînée à la précédente. Le verrou garantit qu'aucune autre écriture ne
   * s'intercale entre la lecture de la dernière empreinte et l'insertion.
   */
  async ajouter(entree: NouvelleEntreeAudit): Promise<EntreeAudit> {
    return this.journal.manager.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock($1)', [CLE_VERROU]);
      const [derniere] = await manager.query('SELECT empreinte FROM audit.journal ORDER BY id DESC LIMIT 1');
      const precedente: string | null = derniere?.empreinte ?? null;

      const contenu = {
        cree_a: new Date(),
        action: entree.action,
        categorie: entree.categorie,
        resultat: entree.resultat ?? ResultatAudit.SUCCES,
        auteur_id: entree.auteurId ?? null,
        ecole_id: entree.ecoleId ?? null,
        cible_type: entree.cibleType ?? null,
        cible_id: entree.cibleId ?? null,
        details: normaliserDetails(entree.details),
      };
      const ligne = manager.create(EntreeAudit, {
        ...contenu,
        empreinte_precedente: precedente,
        empreinte: calculerEmpreinte(contenu, precedente),
      });
      return manager.save(ligne);
    });
  }

  async lister(filtre: FiltreAudit): Promise<[EntreeAudit[], number]> {
    const qb = this.journal.createQueryBuilder('j').orderBy('j.id', 'DESC');
    if (filtre.ecoleIds !== null) {
      if (filtre.ecoleIds.length === 0) return [[], 0];
      qb.andWhere('j.ecole_id IN (:...ecoleIds)', { ecoleIds: filtre.ecoleIds });
    }
    if (filtre.ecoleId) qb.andWhere('j.ecole_id = :ecoleId', { ecoleId: filtre.ecoleId });
    if (filtre.categorie) qb.andWhere('j.categorie = :categorie', { categorie: filtre.categorie });
    if (filtre.resultat) qb.andWhere('j.resultat = :resultat', { resultat: filtre.resultat });
    if (filtre.auteurId) qb.andWhere('j.auteur_id = :auteurId', { auteurId: filtre.auteurId });
    if (filtre.cibleId) qb.andWhere('j.cible_id = :cibleId', { cibleId: filtre.cibleId });
    if (filtre.dateMin) qb.andWhere('j.cree_a >= :dateMin', { dateMin: filtre.dateMin });
    if (filtre.dateMax) qb.andWhere("j.cree_a < (CAST(:dateMax AS date) + INTERVAL '1 day')", { dateMax: filtre.dateMax });
    if (filtre.recherche?.trim()) {
      const motif = `%${filtre.recherche.trim()}%`;
      qb.andWhere(
        new Brackets((b) =>
          b.where('j.action ILIKE :motif', { motif }).orWhere('CAST(j.details AS text) ILIKE :motif', { motif }),
        ),
      );
    }
    return qb
      .skip((filtre.page - 1) * filtre.limite)
      .take(filtre.limite)
      .getManyAndCount();
  }

  /** Lecture dans l'ordre de la chaîne, par lots (vérification d'intégrité). */
  async lot(apresId: string, taille: number): Promise<EntreeAudit[]> {
    return this.journal
      .createQueryBuilder('j')
      .where('j.id > :apresId', { apresId })
      .orderBy('j.id', 'ASC')
      .take(taille)
      .getMany();
  }
}
