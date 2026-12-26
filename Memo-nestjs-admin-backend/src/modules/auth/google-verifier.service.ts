import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';

export interface GoogleVerifiedPayload {
  email: string;
  sub: string;
  hostedDomain?: string;
}

@Injectable()
export class GoogleVerifierService {
  private readonly client: OAuth2Client;

  constructor(private readonly config: ConfigService) {
    this.client = new OAuth2Client();
  }

  async verify(idToken: string): Promise<GoogleVerifiedPayload> {
    const rawIds =
      this.config.get<string>('GOOGLE_CLIENT_IDS') ||
      this.config.get<string>('GOOGLE_CLIENT_ID') ||
      '';
    const audiences = rawIds
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const ticket = await this.client.verifyIdToken({ idToken, audience: audiences });
      const p = ticket.getPayload();
      if (!p?.email || !p.email_verified || !p.sub) {
        throw new UnauthorizedException('Identifiants invalides');
      }
      return {
        email: p.email.toLowerCase(),
        sub: p.sub,
        hostedDomain: p.hd?.toLowerCase(),
      };
    } catch {
      throw new UnauthorizedException('Identifiants invalides');
    }
  }
}
