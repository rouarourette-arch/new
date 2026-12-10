import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { ContributionsService } from './contributions.service.js';
import { ContributionStatus } from '../../../../generated/prisma/client.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { AdjustMonthlyDuesDto } from './dto/adjust-monthly-dues.dto.js';

@ApiTags('Buildings - Contributions')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('buildings/:workspaceId/contributions')
export class ContributionsController {
  constructor(private readonly contributionsService: ContributionsService) {}

  @Post('monthly-dues/generate')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Finalize monthly shared dues from eligible expenses and effective residency dates' })
  async generateMonthlyDues(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Query('month') month: string,
  ) {
    return this.contributionsService.generateMonthlyDues(workspaceId, userId, month);
  }

  @Post(':id/adjustments')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Record an explicit, auditable monthly dues correction without changing payment history' })
  async adjustMonthlyDues(
    @Param('workspaceId') workspaceId: string,
    @Param('id') contributionId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: AdjustMonthlyDuesDto,
  ) {
    return this.contributionsService.adjustMonthlyDues(workspaceId, contributionId, userId, dto);
  }

  @Post('monthly-rent/generate')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Generate monthly rent bills for occupied apartments with configured rent amounts' })
  async generateMonthlyRent(@Param('workspaceId') workspaceId: string, @CurrentUser('id') userId: string, @Query('month') month: string) {
    return this.contributionsService.generateMonthlyRent(workspaceId, userId, month);
  }

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'List all contributions in building with status/apartment filters' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiQuery({ name: 'status', enum: ContributionStatus, required: false })
  @ApiQuery({ name: 'apartmentId', required: false })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Query('status') status?: ContributionStatus,
    @Query('apartmentId') apartmentId?: string,
  ) {
    const contributions = await this.contributionsService.findAll(workspaceId, {
      status,
      apartmentId,
    }, userId);
    return { contributions };
  }

  @Get('my-units')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Get contributions for apartments owned or inhabited by current user (B-US06)' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async findMyContributions(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
  ) {
    const contributions = await this.contributionsService.findMyContributions(
      workspaceId,
      userId,
    );
    return { contributions };
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Get single contribution with breakdown and payment history' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Contribution ID' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    const contribution = await this.contributionsService.findOne(workspaceId, id, userId);
    return { contribution };
  }
}

