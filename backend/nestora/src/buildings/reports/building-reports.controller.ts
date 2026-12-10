import {
  Controller,
  Get,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { BuildingReportsService } from './building-reports.service.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';

@ApiTags('Buildings - Financial Reporting')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('buildings/:workspaceId/reports')
export class BuildingReportsController {
  constructor(private readonly reportsService: BuildingReportsService) {}

  @Get('financial')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Get building financial summary, collection rate, and unpaid unit balances (B-US13)' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async getFinancialReport(
    @Param('workspaceId') workspaceId: string,
    @Req() request: { user?: { id?: string }; workspaceRole?: string; workspacePermissions?: string[] },
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const report = await this.reportsService.getFinancialReport(workspaceId, {
      userId: request.user?.id ?? '',
      role: request.workspaceRole ?? '',
      permissions: request.workspacePermissions ?? [],
    }, startDate, endDate);
    return { report };
  }
}

