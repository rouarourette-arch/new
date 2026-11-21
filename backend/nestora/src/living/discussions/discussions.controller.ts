import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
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
import { DiscussionsService } from './discussions.service.js';
import { CreateCommentDto, CreateDiscussionDto, UpdateDiscussionDto } from './dto/create-discussion.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Living - Discussions')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('households/:workspaceId/discussions')
export class DiscussionsController {
  constructor(private readonly discussionsService: DiscussionsService) {}

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Create a new household discussion topic' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateDiscussionDto,
  ) {
    const discussion = await this.discussionsService.createDiscussion(
      workspaceId,
      userId,
      dto,
    );
    return { discussion };
  }

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'List all household discussion topics' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiQuery({ name: 'category', required: false })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @Query('category') category?: string,
  ) {
    const discussions = await this.discussionsService.findAll(workspaceId, category);
    return { discussions };
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Get discussion details with comments' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Discussion ID' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    const discussion = await this.discussionsService.findOne(workspaceId, id);
    return { discussion };
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Update discussion topic' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Discussion ID' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() dto: UpdateDiscussionDto,
  ) {
    const roles = (user.memberships || [])
      .filter((m: any) => m.workspaceId === workspaceId)
      .map((m: any) => m.role?.name || '');
    const isManagerOrAdmin =
      user.isPlatformAdmin || roles.includes('OWNER') || roles.includes('MANAGER');

    const discussion = await this.discussionsService.update(
      workspaceId,
      id,
      user.id,
      dto,
      isManagerOrAdmin,
    );
    return { discussion };
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Delete discussion topic' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Discussion ID' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    const roles = (user.memberships || [])
      .filter((m: any) => m.workspaceId === workspaceId)
      .map((m: any) => m.role?.name || '');
    const isManagerOrAdmin =
      user.isPlatformAdmin || roles.includes('OWNER') || roles.includes('MANAGER');

    return this.discussionsService.delete(
      workspaceId,
      id,
      user.id,
      isManagerOrAdmin,
    );
  }

  @Post(':id/comments')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Post comment or reply on discussion' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Discussion ID' })
  async addComment(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateCommentDto,
  ) {
    const comment = await this.discussionsService.addComment(
      workspaceId,
      id,
      userId,
      dto,
    );
    return { comment };
  }

  @Delete(':discussionId/comments/:commentId')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Delete comment on discussion' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'discussionId', description: 'Discussion ID' })
  @ApiParam({ name: 'commentId', description: 'Comment ID' })
  async deleteComment(
    @Param('workspaceId') workspaceId: string,
    @Param('commentId') commentId: string,
    @CurrentUser() user: any,
  ) {
    const roles = (user.memberships || [])
      .filter((m: any) => m.workspaceId === workspaceId)
      .map((m: any) => m.role?.name || '');
    const isManagerOrAdmin =
      user.isPlatformAdmin || roles.includes('OWNER') || roles.includes('MANAGER');

    return this.discussionsService.deleteComment(
      workspaceId,
      commentId,
      user.id,
      isManagerOrAdmin,
    );
  }
}
