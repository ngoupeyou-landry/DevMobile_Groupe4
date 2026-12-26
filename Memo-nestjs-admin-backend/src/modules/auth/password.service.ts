import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';

@Injectable()
export class PasswordService implements OnModuleInit {
  private dummyHash: string;
  private readonly rounds: number;

  constructor(private readonly config: ConfigService) {
    this.rounds = Number(this.config.get<number>('BCRYPT_ROUNDS')) || 12;
  }

  async onModuleInit(): Promise<void> {
    this.dummyHash = await bcrypt.hash('dummy_timing_protection_password', this.rounds);
  }

  async hash(motDePasse: string): Promise<string> {
    return bcrypt.hash(motDePasse, this.rounds);
  }

  async verify(motDePasse: string, hash: string): Promise<boolean> {
    return bcrypt.compare(motDePasse, hash);
  }

  async verifyFactice(motDePasse: string): Promise<void> {
    if (!this.dummyHash) {
      this.dummyHash = await bcrypt.hash('dummy_timing_protection_password', this.rounds);
    }
    await bcrypt.compare(motDePasse, this.dummyHash);
  }

  validerPolitique(motDePasse: string): boolean {
    return typeof motDePasse === 'string' && motDePasse.length >= 12;
  }
}
