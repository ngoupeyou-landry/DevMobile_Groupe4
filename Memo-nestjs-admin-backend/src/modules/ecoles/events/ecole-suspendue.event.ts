import { Ecole } from '../entities/ecole.entity';

export class EcoleSuspendueEvent {
  static readonly EVENT_NAME = 'ecole.suspendue';

  constructor(
    public readonly ecole: Ecole,
    public readonly motif?: string,
    public readonly auteurId?: string,
  ) {}
}

