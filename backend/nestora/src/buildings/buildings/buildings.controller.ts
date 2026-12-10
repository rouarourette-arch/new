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
import { BuildingsService } from './buildings.service.js';
import { UpdateBuildingDto } from './dto/update-building.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Buildings - Building Info')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('buildings/:workspaceId')
export class BuildingsController {
  constructor(private readonly buildingsService: BuildingsService) {}

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Get building operational overview, apartment counts, and stats' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiOkResponse({ description: 'Building details retrieved successfully' })
  async getBuilding(@Param('workspaceId') workspaceId: string) {
    const building = await this.buildingsService.getBuilding(workspaceId);
    return { building };
  }

  @Patch()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Update building address, city, or floor count (requires workspace:edit)' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiOkResponse({ description: 'Building updated successfully' })
  async updateBuilding(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateBuildingDto,
  ) {
    const building = await this.buildingsService.updateBuilding(
      workspaceId,
      userId,
      dto,
    );
    return { building };
  }
}

