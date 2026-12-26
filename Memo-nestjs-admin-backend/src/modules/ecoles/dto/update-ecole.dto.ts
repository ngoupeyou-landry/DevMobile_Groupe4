import { PartialType } from '@nestjs/swagger';
import { CreateEcoleDto } from './create-ecole.dto';

export class UpdateEcoleDto extends PartialType(CreateEcoleDto) {}

