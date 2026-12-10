import {
  Controller,
  Get,
  Param,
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
import { AuditLogsService } from './audit-logs.service.js';
import { QueryAuditLogsDto } from './dto/query-audit-logs.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator.js';
import { WorkspaceOwnerGuard } from '../common/guards/workspace-owner.guard.js';

@ApiTags('Audit Logs')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('workspaces/:workspaceId/audit-logs')
export class WorkspaceAuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @UseGuards(PermissionsGuard, WorkspaceOwnerGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Query workspace audit trail with filters and pagination' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace ID' })
  async findWorkspaceAuditLogs(
    @Param('workspaceId') workspaceId: string,
    @Query() query: QueryAuditLogsDto,
  ) {
    return this.auditLogsService.findAll({
      ...query,
      workspaceId,
    });
  }
}

