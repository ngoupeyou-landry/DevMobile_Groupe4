import { Espace } from '../entities/espace.entity';

export class EspaceReactiveEvent {
  static readonly EVENT_NAME = 'espace.reactive';

  constructor(
    public readonly espace: Espace,
    public readonly auteurId?: string,
  ) {}
}

