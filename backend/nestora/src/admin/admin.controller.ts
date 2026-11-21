import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { PlatformAdminService } from './admin.service.js';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import {
  QueryAdminUsersDto,
  QueryAdminWorkspacesDto,
  UpdateUserStatusDto,
  UpdateWorkspaceStatusDto,
} from './dto/admin.dto.js';
import { QueryAuditLogsDto } from '../audit-logs/dto/query-audit-logs.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { PlatformAdminGuard } from '../common/guards/platform-admin.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@ApiTags('Platform Administration (SC-US12)')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
@Controller('admin')
export class PlatformAdminController {
  constructor(
    private readonly adminService: PlatformAdminService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  @Get('stats')
  @ApiOperation({ summary: 'Platform monitoring overview and statistics' })
  async getStats() {
    return this.adminService.getStats();
  }

  @Get('users')
  @ApiOperation({ summary: 'List platform users with search and status filters' })
  async findAllUsers(@Query() query: QueryAdminUsersDto) {
    return this.adminService.findAllUsers(query);
  }

  @Get('users/:id')
  @ApiOperation({ summary: 'Get full user profile details, memberships, and admin status' })
  @ApiParam({ name: 'id', description: 'User ID' })
  async findOneUser(@Param('id') id: string) {
    return this.adminService.findOneUser(id);
  }

  @Patch('users/:id/status')
  @ApiOperation({ summary: 'Activate or suspend user account' })
  @ApiParam({ name: 'id', description: 'User ID' })
  async updateUserStatus(
    @CurrentUser('id') adminUserId: string,
    @Param('id') targetUserId: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.adminService.updateUserStatus(adminUserId, targetUserId, dto);
  }

  @Get('workspaces')
  @ApiOperation({ summary: 'List platform workspaces with type and status filters' })
  async findAllWorkspaces(@Query() query: QueryAdminWorkspacesDto) {
    return this.adminService.findAllWorkspaces(query);
  }

  @Patch('workspaces/:id/status')
  @ApiOperation({ summary: 'Update workspace operational status (ACTIVE, ARCHIVED, SUSPENDED)' })
  @ApiParam({ name: 'id', description: 'Workspace ID' })
  async updateWorkspaceStatus(
    @CurrentUser('id') adminUserId: string,
    @Param('id') workspaceId: string,
    @Body() dto: UpdateWorkspaceStatusDto,
  ) {
    return this.adminService.updateWorkspaceStatus(
      adminUserId,
      workspaceId,
      dto,
    );
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Global platform audit logs query' })
  async getPlatformAuditLogs(@Query() query: QueryAuditLogsDto) {
    return this.auditLogsService.findAll(query);
  }

  @Get('roles')
  @ApiOperation({ summary: 'List predefined and custom roles across the platform' })
  async listRoles() {
    return this.adminService.listRoles();
  }
}

