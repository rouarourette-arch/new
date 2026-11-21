import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { InvitationsService } from './invitations.service.js';
import { CreateInvitationDto } from './dto/create-invitation.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Public } from '../common/decorators/public.decorator.js';

@ApiTags('Invitations')
@Controller()
export class InvitationsController {
  constructor(private readonly invitationsService: InvitationsService) {}

  @Post('workspaces/:workspaceId/invitations')
  @ApiBearerAuth()
  @ApiCookieAuth()
  @UseGuards(JwtAuthGuard, WorkspaceGuard, PermissionsGuard)
  @RequirePermissions('members:invite')
  @ApiOperation({
    summary: 'Invite a user to the workspace (requires members:invite)',
  })
  @ApiParam({ name: 'workspaceId', description: 'Workspace ID' })
  @ApiCreatedResponse({ description: 'Invitation created and token generated' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateInvitationDto,
  ) {
    const invitation = await this.invitationsService.create(
      workspaceId,
      userId,
      dto,
    );
    return { invitation };
  }

  @Get('workspaces/:workspaceId/invitations')
  @ApiBearerAuth()
  @ApiCookieAuth()
  @UseGuards(JwtAuthGuard, WorkspaceGuard, PermissionsGuard)
  @RequirePermissions('members:view')
  @ApiOperation({ summary: 'List workspace invitations' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace ID' })
  @ApiOkResponse({ description: 'Invitations retrieved successfully' })
  async findAll(@Param('workspaceId') workspaceId: string) {
    const invitations =
      await this.invitationsService.findAllForWorkspace(workspaceId);
    return { invitations };
  }

  @Delete('workspaces/:workspaceId/invitations/:id')
  @ApiBearerAuth()
  @ApiCookieAuth()
  @UseGuards(JwtAuthGuard, WorkspaceGuard, PermissionsGuard)
  @RequirePermissions('members:invite')
  @ApiOperation({ summary: 'Revoke a pending workspace invitation' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace ID' })
  @ApiParam({ name: 'id', description: 'Invitation ID' })
  @ApiOkResponse({ description: 'Invitation revoked successfully' })
  async revoke(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.invitationsService.revoke(workspaceId, id, userId);
  }

  @Post('workspaces/:workspaceId/invitations/:id/resend')
  @ApiBearerAuth()
  @ApiCookieAuth()
  @UseGuards(JwtAuthGuard, WorkspaceGuard, PermissionsGuard)
  @RequirePermissions('members:invite')
  @ApiOperation({ summary: 'Resend / refresh a pending workspace invitation' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace ID' })
  @ApiParam({ name: 'id', description: 'Invitation ID' })
  @ApiOkResponse({ description: 'Invitation resent successfully' })
  async resend(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.invitationsService.resend(workspaceId, id, userId);
  }

  @Public()
  @Get('invitations/:token')
  @ApiOperation({
    summary: 'Public preview of invitation details by secure token',
  })
  @ApiParam({ name: 'token', description: 'Invitation token' })
  @ApiOkResponse({ description: 'Invitation details for recipient preview' })
  async getByToken(@Param('token') token: string) {
    const invitation = await this.invitationsService.getByToken(token);
    return { invitation };
  }

  @Post('invitations/:token/accept')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Accept workspace invitation (authenticated user)' })
  @ApiParam({ name: 'token', description: 'Invitation token' })
  @ApiOkResponse({ description: 'Invitation accepted, workspace membership active' })
  async accept(
    @Param('token') token: string,
    @CurrentUser() user: { id: string; email: string },
  ) {
    return this.invitationsService.accept(token, user.id, user.email);
  }

  @Public()
  @Post('invitations/:token/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject workspace invitation' })
  @ApiParam({ name: 'token', description: 'Invitation token' })
  @ApiOkResponse({ description: 'Invitation rejected successfully' })
  async reject(
    @Param('token') token: string,
    @CurrentUser('id') userId?: string,
  ) {
    return this.invitationsService.reject(token, userId);
  }
}

