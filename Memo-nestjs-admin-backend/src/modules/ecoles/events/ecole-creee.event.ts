import { Ecole } from '../entities/ecole.entity';

export class EcoleCreeeEvent {
  static readonly EVENT_NAME = 'ecole.creee';

  constructor(
    public readonly ecole: Ecole,
    public readonly auteurId?: string,
  ) {}
}

