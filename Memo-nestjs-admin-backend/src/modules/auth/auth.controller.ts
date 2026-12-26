import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  Res,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';

import { AuthService } from './auth.service';
import { LoginGoogleDto } from './dto/login-google.dto';
import { LoginPasswordDto } from './dto/login-password.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { Public } from './decorators/public.decorator';
import { CurrentUser } from './decorators/current-user.decorator';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  private handleTokenResponse(
    result: {
      accessToken: string;
      refreshToken: string;
      expiresIn: number;
      utilisateur: { id: string; email: string; nom: string; ecoleId: string };
    },
    req: Request,
    res: Response,
  ) {
    const clientType = req.headers['x-client-type'];
    const isMobile = clientType === 'mobile';

    if (isMobile) {
      return {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        expiresIn: result.expiresIn,
        utilisateur: result.utilisateur,
      };
    }

    const isSecure =
      this.config.get<string>('COOKIE_SECURE') === 'true' ||
      this.config.get<boolean>('COOKIE_SECURE') === true;

    res.cookie('refresh_token', result.refreshToken, {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'strict',
      path: '/auth',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });

    return {
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      utilisateur: result.utilisateur,
    };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Connexion via Google OAuth2 idToken' })
  @ApiResponse({ status: 200, description: 'Connexion réussie' })
  @ApiResponse({ status: 401, description: 'Identifiants invalides' })
  @ApiResponse({ status: 429, description: 'Trop de requêtes' })
  async loginGoogle(
    @Body() dto: LoginGoogleDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.loginWithGoogle(dto.idToken);
    return this.handleTokenResponse(result, req, res);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Connexion via email et mot de passe' })
  @ApiResponse({ status: 200, description: 'Connexion réussie' })
  @ApiResponse({ status: 401, description: 'Identifiants invalides' })
  @ApiResponse({ status: 429, description: 'Trop de requêtes' })
  async loginPassword(
    @Body() dto: LoginPasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.loginWithPassword(dto.email, dto.motDePasse);
    return this.handleTokenResponse(result, req, res);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotation du jeton de rafraîchissement' })
  @ApiResponse({ status: 200, description: 'Jeton rafraîchi avec succès' })
  @ApiResponse({ status: 401, description: 'Identifiants invalides' })
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = (req.cookies && req.cookies['refresh_token']) || dto?.refreshToken;
    if (!refreshToken) {
      throw new UnauthorizedException('Identifiants invalides');
    }

    const result = await this.authService.refresh(refreshToken);
    return this.handleTokenResponse(result, req, res);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Déconnexion et révocation du refresh token' })
  @ApiResponse({ status: 200, description: 'Déconnexion réussie' })
  @ApiResponse({ status: 401, description: 'Non autorisé' })
  async logout(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = (req.cookies && req.cookies['refresh_token']) || dto?.refreshToken;
    await this.authService.logout(refreshToken);

    if (req.cookies && req.cookies['refresh_token']) {
      res.clearCookie('refresh_token', { path: '/auth' });
    }

    return { message: 'Déconnexion réussie' };
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Profil de l’utilisateur authentifié' })
  @ApiResponse({ status: 200, description: 'Données utilisateur' })
  @ApiResponse({ status: 401, description: 'Non autorisé' })
  async me(@CurrentUser() user: { id: string }) {
    return this.authService.me(user.id);
  }
}
