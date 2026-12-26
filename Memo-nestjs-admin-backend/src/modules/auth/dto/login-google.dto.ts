import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class LoginGoogleDto {
  @ApiProperty({ description: "Jeton d'identité Google (idToken)", example: 'eyJhbGciOiJSUzI1NiIs...' })
  @IsNotEmpty()
  @IsString()
  idToken: string;
}
