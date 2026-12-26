import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, Repository } from 'typeorm';
import { StatutUtilisateur, Utilisateur } from '../entities/utilisateur.entity';
import { EcoleRef } from '../entities/ecole-ref.entity';
import { QueryUtilisateurDto } from '../dto/query-utilisateur.dto';

@Injectable()
export class UtilisateurRepository {
  constructor(
    @InjectRepository(Utilisateur) private readonly utilisateurs: Repository<Utilisateur>,
    @InjectRepository(EcoleRef) private readonly ecoles: Repository<EcoleRef>,
  ) {}

  async transaction<T>(travail: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.utilisateurs.manager.transaction(travail);
  }

  /** Compte non supprimé, avec son école. */
  async trouverParId(id: string): Promise<Utilisateur | null> {
    return this.utilisateurs.findOne({
      where: { id, supprime_a: IsNull() },
      relations: { ecole: true },
    });
  }

  /** Compte par identifiant, y compris supprimé (pour le port de profil). */
  async trouverParIdInclusSupprimes(id: string): Promise<Utilisateur | null> {
    return this.utilisateurs.findOne({ where: { id } });
  }

  /** Vrai si le compte se connecte par mot de passe (la colonne n'est jamais lue par défaut). */
  async aMotDePasse(id: string): Promise<boolean> {
    const ligne = await this.utilisateurs
      .createQueryBuilder('u')
      .select('u.id', 'id')
      .addSelect('u.mot_de_passe_hash IS NOT NULL', 'a_mdp')
      .where('u.id = :id', { id })
      .getRawOne<{ id: string; a_mdp: boolean }>();
    return !!ligne?.a_mdp;
  }

  async idsAvecMotDePasse(ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const lignes = await this.utilisateurs
      .createQueryBuilder('u')
      .select('u.id', 'id')
      .where('u.id IN (:...ids)', { ids })
      .andWhere('u.mot_de_passe_hash IS NOT NULL')
      .getRawMany<{ id: string }>();
    return new Set(lignes.map((l) => l.id));
  }

  /** Email déjà utilisé, y compris par un compte supprimé. */
  async emailExiste(email: string): Promise<boolean> {
    const n = await this.utilisateurs
      .createQueryBuilder('u')
      .where('LOWER(u.email) = LOWER(:email)', { email: email.trim() })
      .getCount();
    return n > 0;
  }

  async trouverParEmailExact(email: string): Promise<Utilisateur | null> {
    return this.utilisateurs
      .createQueryBuilder('u')
      .where('LOWER(u.email) = LOWER(:email)', { email: email.trim() })
      .andWhere('u.supprime_a IS NULL')
      .getOne();
  }

  /**
   * Liste paginée, filtrée par les écoles de l'appelant (null = toutes), dans la requête
   * elle-même. Les comptes supprimés ne sont jamais renvoyés.
   */
  async rechercher(query: QueryUtilisateurDto, ecoleIds: string[] | null): Promise<[Utilisateur[], number]> {
    if (ecoleIds && ecoleIds.length === 0) return [[], 0];
    const page = query.page || 1;
    const limit = query.limit || 10;

    const qb = this.utilisateurs
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.ecole', 'ecole')
      .where('u.supprime_a IS NULL');

    if (ecoleIds) {
      qb.andWhere('u.ecole_id IN (:...ecoleIds)', { ecoleIds });
    }
    if (query.ecole_id) {
      qb.andWhere('u.ecole_id = :ecoleId', { ecoleId: query.ecole_id });
    }
    if (query.statut) {
      qb.andWhere('u.statut = :statut', { statut: query.statut });
    }
    if (query.recherche?.trim()) {
      qb.andWhere(
        "(LOWER(u.nom) LIKE :r OR LOWER(COALESCE(u.prenom, '')) LIKE :r OR LOWER(u.email) LIKE :r)",
        { r: `%${query.recherche.trim().toLowerCase()}%` },
      );
    }

    const colonnes: Record<string, string> = {
      nom: 'u.nom',
      email: 'u.email',
      cree_a: 'u.cree_a',
      statut: 'u.statut',
    };
    const ordre = query.ordre === 'desc' ? 'DESC' : 'ASC';
    qb.orderBy(colonnes[query.tri ?? 'nom'] ?? 'u.nom', ordre)
      .addOrderBy('u.email', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    return qb.getManyAndCount();
  }

  async statistiques(ecoleIds: string[] | null): Promise<Record<string, number>> {
    if (ecoleIds && ecoleIds.length === 0) {
      return { total: 0, actif: 0, invite: 0, suspendu: 0, hors_domaine: 0 };
    }
    const qb = this.utilisateurs
      .createQueryBuilder('u')
      .select('COUNT(*)', 'total')
      .addSelect(`COUNT(*) FILTER (WHERE u.statut = '${StatutUtilisateur.ACTIF}')`, 'actif')
      .addSelect(`COUNT(*) FILTER (WHERE u.statut = '${StatutUtilisateur.INVITE}')`, 'invite')
      .addSelect(`COUNT(*) FILTER (WHERE u.statut = '${StatutUtilisateur.SUSPENDU}')`, 'suspendu')
      .addSelect('COUNT(*) FILTER (WHERE u.hors_domaine)', 'hors_domaine')
      .where('u.supprime_a IS NULL');
    if (ecoleIds) {
      qb.andWhere('u.ecole_id IN (:...ecoleIds)', { ecoleIds });
    }
    const ligne = (await qb.getRawOne<Record<string, string>>()) ?? {};
    return Object.fromEntries(
      ['total', 'actif', 'invite', 'suspendu', 'hors_domaine'].map((k) => [k, Number(ligne[k] ?? 0)]),
    );
  }

  /** Identité de plusieurs comptes, supprimés compris (affichage de l'audit, des signalements). */
  async resumesParIds(ids: string[]): Promise<Pick<Utilisateur, 'id' | 'nom' | 'prenom' | 'email' | 'ecole_id'>[]> {
    if (ids.length === 0) return [];
    return this.utilisateurs.find({
      where: { id: In(ids) },
      select: { id: true, nom: true, prenom: true, email: true, ecole_id: true },
    });
  }

  /** Comptes actifs (non supprimés) d'une école, sans les personnes exclues. */
  async compterActifs(ecoleId: string, exclus: string[]): Promise<number> {
    const qb = this.utilisateurs
      .createQueryBuilder('u')
      .where('u.ecole_id = :ecoleId', { ecoleId })
      .andWhere('u.statut = :statut', { statut: StatutUtilisateur.ACTIF })
      .andWhere('u.supprime_a IS NULL');
    if (exclus.length > 0) {
      qb.andWhere('u.id NOT IN (:...exclus)', { exclus });
    }
    return qb.getCount();
  }

  async trouverEcole(ecoleId: string): Promise<EcoleRef | null> {
    return this.ecoles.findOne({ where: { id: ecoleId } });
  }

  async enregistrer(utilisateur: Partial<Utilisateur>, manager?: EntityManager): Promise<Utilisateur> {
    const repo = manager ? manager.getRepository(Utilisateur) : this.utilisateurs;
    return repo.save(repo.create(utilisateur));
  }

  async mettreAJour(id: string, changements: Partial<Utilisateur>): Promise<void> {
    await this.utilisateurs.update({ id }, changements);
  }
}
