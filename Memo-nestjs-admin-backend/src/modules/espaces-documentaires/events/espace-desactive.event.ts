import { Espace } from '../entities/espace.entity';

export class EspaceDesactiveEvent {
  static readonly EVENT_NAME = 'espace.desactive';

  constructor(
    public readonly espace: Espace,
    public readonly auteurId?: string,
  ) {}
}

