import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RefreshToken } from './refresh-token.entity';

export interface IRefreshTokenRepository {
  creer(token: {
    id: string;
    utilisateur_id: string;
    secret_hash: string;
    expire_a: Date;
    cree_a?: Date;
    revoque_a?: Date | null;
  }): Promise<RefreshToken>;
  trouverParId(id: string): Promise<RefreshToken | null>;
  revoquerSiActif(id: string): Promise<boolean>;
  revoquerTousPourUtilisateur(utilisateurId: string): Promise<void>;
  supprimerExpiresAvant(date: Date): Promise<number>;
}

@Injectable()
export class RefreshTokenRepository implements IRefreshTokenRepository {
  constructor(
    @InjectRepository(RefreshToken)
    private readonly repo: Repository<RefreshToken>,
  ) {}

  async creer(token: {
    id: string;
    utilisateur_id: string;
    secret_hash: string;
    expire_a: Date;
    cree_a?: Date;
    revoque_a?: Date | null;
  }): Promise<RefreshToken> {
    const entite = this.repo.create(token);
    return this.repo.save(entite);
  }

  async trouverParId(id: string): Promise<RefreshToken | null> {
    return this.repo.findOne({ where: { id } });
  }

  async revoquerSiActif(id: string): Promise<boolean> {
    const result = await this.repo
      .createQueryBuilder()
      .update(RefreshToken)
      .set({ revoque_a: new Date() })
      .where('id = :id AND revoque_a IS NULL', { id })
      .execute();

    return (result.affected ?? 0) > 0;
  }

  async revoquerTousPourUtilisateur(utilisateurId: string): Promise<void> {
    await this.repo
      .createQueryBuilder()
      .update(RefreshToken)
      .set({ revoque_a: new Date() })
      .where('utilisateur_id = :utilisateurId AND revoque_a IS NULL', { utilisateurId })
      .execute();
  }

  async supprimerExpiresAvant(date: Date): Promise<number> {
    const result = await this.repo
      .createQueryBuilder()
      .delete()
      .from(RefreshToken)
      .where('expire_a < :date', { date })
      .execute();

    return result.affected ?? 0;
  }
}
