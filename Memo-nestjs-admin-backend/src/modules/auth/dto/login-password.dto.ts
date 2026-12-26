import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class LoginPasswordDto {
  @ApiProperty({ description: 'Adresse email', example: 'admin@memo.local' })
  @IsNotEmpty()
  @IsEmail()
  email: string;

  @ApiProperty({ description: 'Mot de passe', example: 'SecretPassword123!' })
  @IsNotEmpty()
  @IsString()
  motDePasse: string;
}
