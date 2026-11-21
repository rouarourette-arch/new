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

@ApiTags('Buildings - Contributions')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('buildings/:workspaceId/contributions')
export class ContributionsController {
  constructor(private readonly contributionsService: ContributionsService) {}

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'List all contributions in building with status/apartment filters' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiQuery({ name: 'status', enum: ContributionStatus, required: false })
  @ApiQuery({ name: 'apartmentId', required: false })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @Query('status') status?: ContributionStatus,
    @Query('apartmentId') apartmentId?: string,
  ) {
    const contributions = await this.contributionsService.findAll(workspaceId, {
      status,
      apartmentId,
    });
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
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'Get single contribution with breakdown and payment history' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Contribution ID' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    const contribution = await this.contributionsService.findOne(workspaceId, id);
    return { contribution };
  }
}

