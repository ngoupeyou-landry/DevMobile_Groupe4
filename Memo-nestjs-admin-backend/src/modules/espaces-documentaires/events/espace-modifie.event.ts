import { Espace } from '../entities/espace.entity';

export class EspaceModifieEvent {
  static readonly EVENT_NAME = 'espace.modifie';

  constructor(
    public readonly espace: Espace,
    public readonly modifications: Partial<Espace>,
    public readonly auteurId?: string,
  ) {}
}

