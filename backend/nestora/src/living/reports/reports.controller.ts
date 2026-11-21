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
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { ReportsService } from './reports.service.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';

@ApiTags('Living - Reports & Analytics')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('households/:workspaceId/reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('spending')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('reports:export')
  @ApiOperation({
    summary: 'Aggregate spending analytics, category breakdowns, and participant shares',
  })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiOkResponse({ description: 'Spending report aggregated successfully' })
  async getSpendingReport(
    @Param('workspaceId') workspaceId: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    const report = await this.reportsService.getSpendingReport(workspaceId, {
      fromDate,
      toDate,
    });
    return { report };
  }
}

