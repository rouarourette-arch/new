import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { MeetingsService } from './meetings.service.js';
import {
  CastVoteDto,
  CreateMeetingDto,
  CreateVoteDto,
  UpdateMeetingDto,
} from './dto/meeting.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Buildings - Meetings & GA Voting')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('buildings/:workspaceId')
export class MeetingsController {
  constructor(private readonly meetingsService: MeetingsService) {}

  @Post('meetings')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('meetings:organize')
  @ApiOperation({ summary: 'Create a new General Assembly meeting' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async createMeeting(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateMeetingDto,
  ) {
    const meeting = await this.meetingsService.createMeeting(
      workspaceId,
      userId,
      dto,
    );
    return { meeting };
  }

  @Get('meetings')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'List all meetings in building' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async findAllMeetings(@Param('workspaceId') workspaceId: string) {
    const meetings = await this.meetingsService.findAllMeetings(workspaceId);
    return { meetings };
  }

  @Get('meetings/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Get single meeting with votes' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Meeting ID' })
  async findOneMeeting(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    const meeting = await this.meetingsService.findOneMeeting(workspaceId, id);
    return { meeting };
  }

  @Patch('meetings/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('meetings:organize')
  @ApiOperation({ summary: 'Update meeting details or status' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Meeting ID' })
  async updateMeeting(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateMeetingDto,
  ) {
    const meeting = await this.meetingsService.updateMeeting(
      workspaceId,
      id,
      userId,
      dto,
    );
    return { meeting };
  }

  @Delete('meetings/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('meetings:organize')
  @ApiOperation({ summary: 'Delete a General Assembly meeting' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Meeting ID' })
  async deleteMeeting(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    const result = await this.meetingsService.deleteMeeting(workspaceId, id, userId);
    return result;
  }

  @Post('meetings/:meetingId/votes')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('meetings:organize')
  @ApiOperation({ summary: 'Create a new vote resolution for a meeting' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'meetingId', description: 'Meeting ID' })
  async createVote(
    @Param('workspaceId') workspaceId: string,
    @Param('meetingId') meetingId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateVoteDto,
  ) {
    const vote = await this.meetingsService.createVote(
      workspaceId,
      meetingId,
      userId,
      dto,
    );
    return { vote };
  }

  @Post('votes/:voteId/respond')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('votes:participate')
  @ApiOperation({ summary: 'Cast ballot response for a vote resolution (single response per user enforced)' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'voteId', description: 'Vote ID' })
  async castVote(
    @Param('workspaceId') workspaceId: string,
    @Param('voteId') voteId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CastVoteDto,
  ) {
    const result = await this.meetingsService.castVote(
      workspaceId,
      voteId,
      userId,
      dto,
    );
    return result;
  }

  @Get('votes/:voteId/results')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Get tabulated vote results with percentage breakdown' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'voteId', description: 'Vote ID' })
  async getVoteResults(
    @Param('workspaceId') workspaceId: string,
    @Param('voteId') voteId: string,
  ) {
    const results = await this.meetingsService.getVoteResults(workspaceId, voteId);
    return results;
  }
}

