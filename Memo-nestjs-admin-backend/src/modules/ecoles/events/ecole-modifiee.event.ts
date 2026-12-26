import { Ecole } from '../entities/ecole.entity';

export class EcoleModifieeEvent {
  static readonly EVENT_NAME = 'ecole.modifiee';

  constructor(
    public readonly ecole: Ecole,
    public readonly modifications: Partial<Ecole>,
    public readonly auteurId?: string,
  ) {}
}

