import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

import { RefreshToken } from './refresh-token.entity';
import { RefreshTokenRepository } from './refresh-token.repository';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';
import { PasswordService } from './password.service';
import { GoogleVerifierService } from './google-verifier.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { UtilisateurSuspenduListener } from './listeners/utilisateur-suspendu.listener';
import { PurgeRefreshTokensTask } from './tasks/purge-refresh-tokens.task';
import { UtilisateursModule } from '../utilisateurs';
import { EcolesModule } from '../ecoles';
import { AffectationsModule } from '../affectations';

@Module({
  imports: [
    TypeOrmModule.forFeature([RefreshToken]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: (config.get<string>('JWT_ACCESS_TTL') || '15m') as any,
        },
      }),
    }),
    UtilisateursModule,
    EcolesModule,
    AffectationsModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    TokenService,
    PasswordService,
    GoogleVerifierService,
    RefreshTokenRepository,
    JwtAuthGuard,
    UtilisateurSuspenduListener,
    PurgeRefreshTokensTask,
  ],
  exports: [AuthService, TokenService, JwtAuthGuard],
})
export class AuthModule {}
