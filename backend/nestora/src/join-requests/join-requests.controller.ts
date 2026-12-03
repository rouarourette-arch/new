import {
  Body,
  Controller,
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
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { JoinRequestsService } from './join-requests.service.js';
import { RejectJoinRequestDto } from './dto/reject-join-request.dto.js';

@ApiTags('Join Requests')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller('join-requests')
export class UserJoinRequestsController {
  constructor(private readonly joinRequestsService: JoinRequestsService) {}

  @Get()
  @ApiOperation({ summary: 'List the authenticated user’s join requests' })
  async listMine(@CurrentUser('id') userId: string) {
    return this.joinRequestsService.listMine(userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one of the authenticated user’s join requests' })
  async findMine(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
  ) {
    return { request: await this.joinRequestsService.findMine(userId, id) };
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel the authenticated user’s pending request' })
  async cancel(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
  ) {
    return { request: await this.joinRequestsService.cancel(userId, id) };
  }
}

@ApiTags('Workspace Join Requests')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller('workspaces/:workspaceId/join-requests')
export class WorkspaceJoinRequestsController {
  constructor(private readonly joinRequestsService: JoinRequestsService) {}

  @Post()
  @ApiOperation({ summary: 'Request membership in a discoverable workspace' })
  async submit(
    @CurrentUser('id') userId: string,
    @Param('workspaceId') workspaceId: string,
  ) {
    return { request: await this.joinRequestsService.submit(userId, workspaceId) };
  }

  @Get()
  @ApiOperation({ summary: 'List pending requests for a workspace (OWNER or authorized reviewer)' })
  async listPending(
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.joinRequestsService.listPending(
      workspaceId,
      user.id,
      user.isPlatformAdmin,
    );
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve a pending request (OWNER or authorized reviewer)' })
  async approve(
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
    @Param('workspaceId') workspaceId: string,
    @Param('id') requestId: string,
  ) {
    return this.joinRequestsService.approve(
      workspaceId,
      requestId,
      user.id,
      user.isPlatformAdmin,
    );
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject a pending request with an optional reason' })
  async reject(
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
    @Param('workspaceId') workspaceId: string,
    @Param('id') requestId: string,
    @Body() dto: RejectJoinRequestDto,
  ) {
    return this.joinRequestsService.reject(
      workspaceId,
      requestId,
      user.id,
      dto,
      user.isPlatformAdmin,
    );
  }
}
