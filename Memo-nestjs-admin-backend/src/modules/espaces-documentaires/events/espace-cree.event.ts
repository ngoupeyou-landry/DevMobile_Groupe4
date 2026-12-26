import { Espace } from '../entities/espace.entity';

export class EspaceCreeEvent {
  static readonly EVENT_NAME = 'espace.cree';

  constructor(
    public readonly espace: Espace,
    public readonly auteurId?: string,
  ) {}
}

