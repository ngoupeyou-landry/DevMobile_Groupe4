import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TypeEspace } from '../entities/type-espace.entity';
import { CreateTypeEspaceDto } from '../dto/type-espace.dto';

@Injectable()
export class TypeEspaceRepository {
  constructor(
    @InjectRepository(TypeEspace)
    private readonly repo: Repository<TypeEspace>,
  ) {}

  async findAll(ecoleId?: string): Promise<TypeEspace[]> {
    const qb = this.repo.createQueryBuilder('type');
    if (ecoleId) {
      qb.where('type.ecole_id IS NULL OR type.ecole_id = :ecoleId', { ecoleId });
    }
    return qb.orderBy('type.nom', 'ASC').getMany();
  }

  async findById(id: string): Promise<TypeEspace | null> {
    return this.repo.findOne({ where: { id } });
  }

  async create(dto: CreateTypeEspaceDto): Promise<TypeEspace> {
    const type = this.repo.create(dto);
    return this.repo.save(type);
  }

  async delete(id: string): Promise<void> {
    await this.repo.delete(id);
  }
}

