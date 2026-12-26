import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MotifSignalement, Signalement, StatutSignalement } from './entities/signalement.entity';

export interface FiltreSignalements {
  /** null = toutes les écoles. */
  ecoleIds: string[] | null;
  ecoleId?: string;
  statut?: StatutSignalement;
  motif?: MotifSignalement;
  recherche?: string;
  page: number;
  limite: number;
}

@Injectable()
export class SignalementRepository {
  constructor(@InjectRepository(Signalement) private readonly signalements: Repository<Signalement>) {}

  async creer(donnees: Partial<Signalement>): Promise<Signalement> {
    return this.signalements.save(this.signalements.create(donnees));
  }

  async trouver(id: string): Promise<Signalement | null> {
    return this.signalements.findOne({ where: { id } });
  }

  async trouverParMessage(messageId: string, utilisateurId: string): Promise<Signalement | null> {
    return this.signalements.findOne({ where: { message_id: messageId, utilisateur_id: utilisateurId } });
  }

  async mettreAJour(id: string, changements: Partial<Signalement>): Promise<void> {
    await this.signalements.update({ id }, changements as never);
  }

  async lister(filtre: FiltreSignalements): Promise<[Signalement[], number]> {
    const qb = this.signalements.createQueryBuilder('s').orderBy('s.cree_a', 'DESC');
    if (filtre.ecoleIds !== null) {
      if (filtre.ecoleIds.length === 0) return [[], 0];
      qb.andWhere('s.ecole_id IN (:...ecoleIds)', { ecoleIds: filtre.ecoleIds });
    }
    if (filtre.ecoleId) qb.andWhere('s.ecole_id = :ecoleId', { ecoleId: filtre.ecoleId });
    if (filtre.statut) qb.andWhere('s.statut = :statut', { statut: filtre.statut });
    if (filtre.motif) qb.andWhere('s.motif = :motif', { motif: filtre.motif });
    if (filtre.recherche?.trim()) {
      qb.andWhere("s.contexte->>'question' ILIKE :motifTexte", { motifTexte: `%${filtre.recherche.trim()}%` });
    }
    return qb
      .skip((filtre.page - 1) * filtre.limite)
      .take(filtre.limite)
      .getManyAndCount();
  }

  async mesSignalements(utilisateurId: string, page: number, limite: number): Promise<[Signalement[], number]> {
    return this.signalements.findAndCount({
      where: { utilisateur_id: utilisateurId },
      order: { cree_a: 'DESC' },
      skip: (page - 1) * limite,
      take: limite,
    });
  }

  async statistiques(ecoleIds: string[] | null): Promise<Record<string, number>> {
    const vide = { total: 0, nouveau: 0, en_cours: 0, traite: 0, rejete: 0 };
    if (ecoleIds !== null && ecoleIds.length === 0) return vide;
    const qb = this.signalements
      .createQueryBuilder('s')
      .select('s.statut', 'statut')
      .addSelect('COUNT(*)', 'nb')
      .groupBy('s.statut');
    if (ecoleIds !== null) qb.where('s.ecole_id IN (:...ecoleIds)', { ecoleIds });
    const lignes: { statut: string; nb: string }[] = await qb.getRawMany();
    const resultat: Record<string, number> = { ...vide };
    for (const l of lignes) {
      resultat[l.statut] = Number(l.nb);
      resultat.total += Number(l.nb);
    }
    return resultat;
  }
}
