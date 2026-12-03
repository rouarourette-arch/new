import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { RolesService } from './roles.service.js';
import { CreateCustomRoleDto } from './dto/create-custom-role.dto.js';
import { UpdateCustomRoleDto } from './dto/update-custom-role.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@ApiTags('Roles & Permissions')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get('permissions')
  @ApiOperation({ summary: 'Get all system permissions' })
  @ApiOkResponse({ description: 'List of all system permissions' })
  async getAllPermissions() {
    const permissions = await this.rolesService.getAllPermissions();
    return { permissions };
  }

  @Get('workspaces/:workspaceId/roles')
  @UseGuards(WorkspaceGuard, PermissionsGuard)
  @RequirePermissions('roles:view')
  @ApiOperation({ summary: 'List all available roles for a workspace' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace ID' })
  @ApiOkResponse({ description: 'List of workspace roles' })
  async getAvailableRoles(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
  ) {
    const roles = await this.rolesService.getAvailableRoles(
      workspaceId,
      user.id,
      user.isPlatformAdmin,
    );
    return { roles };
  }

  @Get('workspaces/:workspaceId/invitation-roles')
  @UseGuards(WorkspaceGuard, PermissionsGuard)
  @RequirePermissions('members:invite')
  @ApiOperation({ summary: 'List roles that may be assigned through workspace invitations' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace ID' })
  @ApiOkResponse({ description: 'Invitation-assignable roles for this workspace' })
  async getInvitationRoles(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
  ) {
    const roles = await this.rolesService.getInvitationRoles(workspaceId, user.id, user.isPlatformAdmin);
    return { roles };
  }

  @Get('workspaces/:workspaceId/roles/:id')
  @UseGuards(WorkspaceGuard, PermissionsGuard)
  @RequirePermissions('roles:view')
  @ApiOperation({ summary: 'Get single role details and permissions' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace ID' })
  @ApiParam({ name: 'id', description: 'Role ID' })
  @ApiOkResponse({ description: 'Role details retrieved' })
  async getRole(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    const role = await this.rolesService.getRole(workspaceId, id);
    return { role };
  }

  @Post('workspaces/:workspaceId/roles')
  @UseGuards(WorkspaceGuard, PermissionsGuard)
  @RequirePermissions('roles:customize')
  @ApiOperation({
    summary: 'Create custom workspace role (requires roles:customize)',
  })
  @ApiParam({ name: 'workspaceId', description: 'Workspace ID' })
  @ApiCreatedResponse({ description: 'Custom role created successfully' })
  async createCustomRole(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
    @Body() dto: CreateCustomRoleDto,
  ) {
    const role = await this.rolesService.createCustomRole(
      workspaceId,
      user.id,
      dto,
      user.isPlatformAdmin,
    );
    return { role };
  }

  @Patch('workspaces/:workspaceId/roles/:id')
  @UseGuards(WorkspaceGuard, PermissionsGuard)
  @RequirePermissions('roles:customize')
  @ApiOperation({
    summary: 'Update custom workspace role (requires roles:customize)',
  })
  @ApiParam({ name: 'workspaceId', description: 'Workspace ID' })
  @ApiParam({ name: 'id', description: 'Role ID' })
  @ApiOkResponse({ description: 'Custom role updated successfully' })
  async updateCustomRole(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
    @Body() dto: UpdateCustomRoleDto,
  ) {
    const role = await this.rolesService.updateCustomRole(
      workspaceId,
      id,
      user.id,
      dto,
      user.isPlatformAdmin,
    );
    return { role };
  }

  @Delete('workspaces/:workspaceId/roles/:id')
  @UseGuards(WorkspaceGuard, PermissionsGuard)
  @RequirePermissions('roles:customize')
  @ApiOperation({
    summary: 'Delete custom workspace role (requires roles:customize)',
  })
  @ApiParam({ name: 'workspaceId', description: 'Workspace ID' })
  @ApiParam({ name: 'id', description: 'Role ID' })
  @ApiOkResponse({ description: 'Custom role deleted successfully' })
  async deleteCustomRole(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
  ) {
    return this.rolesService.deleteCustomRole(
      workspaceId,
      id,
      user.id,
      user.isPlatformAdmin,
    );
  }
}

