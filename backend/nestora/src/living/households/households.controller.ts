import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { HouseholdsService } from './households.service.js';
import { UpdateHouseholdDto } from './dto/update-household.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Living - Households')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('households/:workspaceId')
export class HouseholdsController {
  constructor(private readonly householdsService: HouseholdsService) {}

  @Get()
  @ApiOperation({ summary: 'Get household details and operational overview' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiOkResponse({ description: 'Household details retrieved successfully' })
  async getHousehold(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
  ) {
    const household = await this.householdsService.getHousehold(
      workspaceId,
      userId,
    );
    return { household };
  }

  @Patch()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:edit')
  @ApiOperation({
    summary: 'Update household details (requires workspace:edit)',
  })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiOkResponse({ description: 'Household updated successfully' })
  async updateHousehold(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateHouseholdDto,
  ) {
    const household = await this.householdsService.updateHousehold(
      workspaceId,
      userId,
      dto,
    );
    return { household };
  }

  @Get('members')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('members:view')
  @ApiOperation({ summary: 'List all household roommates/members' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiOkResponse({ description: 'Household members retrieved' })
  async getMembers(@Param('workspaceId') workspaceId: string) {
    const members = await this.householdsService.getMembers(workspaceId);
    return { members };
  }
}

