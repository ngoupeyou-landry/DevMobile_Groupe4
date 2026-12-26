import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateRoleDto } from './create-role.dto';

/** L'école d'un rôle ne change jamais (un rôle ne couvre qu'une école). */
export class UpdateRoleDto extends PartialType(OmitType(CreateRoleDto, ['ecole_id'] as const)) {}
