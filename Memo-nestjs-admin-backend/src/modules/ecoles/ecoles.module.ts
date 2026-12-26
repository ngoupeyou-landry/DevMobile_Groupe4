import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Ecole } from './entities/ecole.entity';
import { UtilisateurRef } from './entities/utilisateur-ref.entity';
import { EcoleRepository } from './repositories/ecole.repository';
import { EcolesService } from './ecoles.service';
import { EcolesController } from './controllers/ecoles.controller';
import { UtilisateurEventsListener } from './listeners/utilisateur-events.listener';

@Module({
  imports: [
    TypeOrmModule.forFeature([Ecole, UtilisateurRef]),
  ],
  controllers: [EcolesController],
  providers: [
    EcoleRepository,
    EcolesService,
    UtilisateurEventsListener,
  ],
  exports: [EcolesService],
})
export class EcolesModule {}
