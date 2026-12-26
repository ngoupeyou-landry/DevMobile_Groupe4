import { Ecole } from '../entities/ecole.entity';

export class EcoleReactiveeEvent {
  static readonly EVENT_NAME = 'ecole.reactivee';

  constructor(
    public readonly ecole: Ecole,
    public readonly auteurId?: string,
  ) {}
}

