import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { RolesService } from '../roles.service';
import { PermissionResponseDto } from '../dto/role-response.dto';
import { Permissions } from '../../../shared/decorators/permissions.decorator';

/** Catalogue des permissions : en lecture seule, il est créé par migration. */
@ApiTags('roles')
@ApiBearerAuth()
@Controller('roles/permissions')
export class PermissionsController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @Permissions()
  @ApiOperation({ summary: 'Lister le catalogue des permissions' })
  @ApiResponse({ status: HttpStatus.OK, type: [PermissionResponseDto] })
  async lister(): Promise<PermissionResponseDto[]> {
    return this.rolesService.listerPermissions();
  }
}
