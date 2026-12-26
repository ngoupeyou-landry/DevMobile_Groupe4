import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiPropertyOptional({ description: 'Jeton de rafraîchissement (pour client mobile)', example: 'uuid.secret' })
  @IsOptional()
  @IsString()
  refreshToken?: string;
}
