import { Ecole } from '../entities/ecole.entity';

export class EcoleDesactiveeEvent {
  static readonly EVENT_NAME = 'ecole.desactivee';

  constructor(
    public readonly ecole: Ecole,
    public readonly motif?: string,
    public readonly auteurId?: string,
  ) {}
}

