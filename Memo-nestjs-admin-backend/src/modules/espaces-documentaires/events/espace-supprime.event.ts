export class EspaceSupprimeEvent {
  static readonly EVENT_NAME = 'espace.deleted';

  constructor(
    public readonly espaceId: string,
    public readonly ecoleId: string,
    public readonly auteurId?: string,
  ) {}
}

