import { Espace } from '../entities/espace.entity';

export class EspaceDeplaceEvent {
  static readonly EVENT_NAME = 'espace.deplace';

  constructor(
    public readonly espace: Espace,
    public readonly ancienParentId: string | null,
    public readonly nouveauParentId: string | null,
    public readonly auteurId?: string,
  ) {}
}

