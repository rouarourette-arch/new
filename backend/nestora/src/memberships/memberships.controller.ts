import {
  Body,
  Controller,
  Delete,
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
import { MembershipsService } from './memberships.service.js';
import { UpdateMembershipDto } from './dto/update-membership.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@ApiTags('Memberships')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('workspaces/:workspaceId/members')
export class MembershipsController {
  constructor(private readonly membershipsService: MembershipsService) {}

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('members:view')
  @ApiOperation({
    summary: 'List workspace members (requires members:view)',
  })
  @ApiParam({ name: 'workspaceId', description: 'Workspace ID' })
  @ApiOkResponse({ description: 'List of workspace members retrieved' })
  async findAll(@Param('workspaceId') workspaceId: string) {
    const members = await this.membershipsService.findAll(workspaceId);
    return { members };
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('members:view')
  @ApiOperation({ summary: 'Get one member and their effective workspace permissions' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace ID' })
  @ApiParam({ name: 'id', description: 'Membership ID' })
  @ApiOkResponse({ description: 'Workspace membership retrieved' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    const member = await this.membershipsService.findOne(workspaceId, id);
    return { member };
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('members:update_status')
  @ApiOperation({
    summary: 'Update member status or role (requires members:update_status)',
  })
  @ApiParam({ name: 'workspaceId', description: 'Workspace ID' })
  @ApiParam({ name: 'id', description: 'Membership ID' })
  @ApiOkResponse({ description: 'Membership updated successfully' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
    @Body() dto: UpdateMembershipDto,
  ) {
    const member = await this.membershipsService.update(
      workspaceId,
      id,
      user.id,
      dto,
      user.isPlatformAdmin,
    );
    return { member };
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('members:remove')
  @ApiOperation({
    summary: 'Remove member from workspace (requires members:remove)',
  })
  @ApiParam({ name: 'workspaceId', description: 'Workspace ID' })
  @ApiParam({ name: 'id', description: 'Membership ID' })
  @ApiOkResponse({ description: 'Member removed successfully' })
  async remove(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
  ) {
    return this.membershipsService.remove(
      workspaceId,
      id,
      user.id,
      user.isPlatformAdmin,
    );
  }
}

