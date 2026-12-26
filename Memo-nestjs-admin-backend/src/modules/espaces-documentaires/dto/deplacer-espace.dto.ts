import { IsOptional, IsUUID } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class DeplacerEspaceDto {
  @ApiPropertyOptional({
    description: 'Nouvel ID parent pour l’espace (null pour le détacher vers la racine)',
  })
  @IsUUID()
  @IsOptional()
  nouveau_parent_id?: string | null;
}

