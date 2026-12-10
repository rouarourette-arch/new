import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { UpdateInterventionDto } from '../buildings/maintenance/dto/maintenance.dto.js';
import { ProviderAssignmentDecisionDto, ProviderAssignmentRequestDto, ProviderProfileDto } from './dto/provider.dto.js';
import { ProvidersService } from './providers.service.js';

@ApiTags('Providers')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller('providers')
export class ProvidersController {
  constructor(private readonly providers: ProvidersService) {}

  @Post('profile')
  async createOrUpdateProfile(@CurrentUser('id') userId: string, @Body() dto: ProviderProfileDto) { return { profile: await this.providers.saveProfile(userId, dto) }; }

  @Get('profile')
  async getProfile(@CurrentUser('id') userId: string) { return { profile: await this.providers.getProfile(userId) }; }

  @Patch('profile')
  async updateProfile(@CurrentUser('id') userId: string, @Body() dto: ProviderProfileDto) { return { profile: await this.providers.saveProfile(userId, dto) }; }

  @Get('ratings')
  async myRatings(@CurrentUser('id') userId: string) { return { ratings: await this.providers.myReviews(userId) }; }

  @Get('workspaces')
  async discover(@Query('type') type?: 'BUILDING' | 'LIVING', @Query('search') search?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.providers.discoverWorkspaces({ type, search, page: page ? Number(page) : undefined, limit: limit ? Number(limit) : undefined });
  }

  @Post('workspaces/:workspaceId/assignments')
  async submit(@CurrentUser('id') userId: string, @Param('workspaceId') workspaceId: string, @Body() dto: ProviderAssignmentRequestDto) { return { assignment: await this.providers.submit(userId, workspaceId, dto) }; }

  @Get('assignments')
  async mine(@CurrentUser('id') userId: string) { return { assignments: await this.providers.myAssignments(userId) }; }

  @Get('assignments/:assignmentId')
  async getMine(@CurrentUser('id') userId: string, @Param('assignmentId') assignmentId: string) { return { assignment: await this.providers.getMyAssignment(userId, assignmentId) }; }

  @Get('assignments/:assignmentId/select')
  async selectAssignment(@CurrentUser('id') userId: string, @Param('assignmentId') assignmentId: string) { return { context: await this.providers.selectAssignment(userId, assignmentId) }; }

  @Post('assignments/:assignmentId/cancel')
  async cancel(@CurrentUser('id') userId: string, @Param('assignmentId') assignmentId: string) { return { assignment: await this.providers.cancel(userId, assignmentId) }; }

  @Get('assignments/:assignmentId/operations')
  async operations(@CurrentUser('id') userId: string, @Param('assignmentId') assignmentId: string) { return { interventions: await this.providers.operations(userId, assignmentId) }; }

  @Get('assignments/:assignmentId/household-requests')
  async householdRequests(@CurrentUser('id') userId: string, @Param('assignmentId') assignmentId: string) { return { requests: await this.providers.householdRequests(userId, assignmentId) }; }

  @Patch('assignments/:assignmentId/operations/:interventionId')
  async updateOperation(@CurrentUser('id') userId: string, @Param('assignmentId') assignmentId: string, @Param('interventionId') interventionId: string, @Body() dto: UpdateInterventionDto) {
    return { intervention: await this.providers.updateOperation(userId, assignmentId, interventionId, dto) };
  }

  @Patch('assignments/:assignmentId/household-requests/:requestId')
  async updateLivingRequest(@CurrentUser('id') userId: string, @Param('assignmentId') assignmentId: string, @Param('requestId') requestId: string, @Body('status') status: string) {
    return { request: await this.providers.updateLivingRequest(userId, assignmentId, requestId, status) };
  }

  @Get('workspaces/:workspaceId/assignments')
  async workspaceRequests(@CurrentUser() user: { id: string; isPlatformAdmin: boolean }, @Param('workspaceId') workspaceId: string, @Query('status') status?: string) {
    return { assignments: await this.providers.listWorkspaceRequests(workspaceId, user.id, user.isPlatformAdmin, status as 'PENDING' | 'APPROVED' | undefined) };
  }

  @Post('workspaces/:workspaceId/assignments/:assignmentId/approve')
  async approve(@CurrentUser() user: { id: string; isPlatformAdmin: boolean }, @Param('workspaceId') workspaceId: string, @Param('assignmentId') assignmentId: string) { return { assignment: await this.providers.decide(workspaceId, assignmentId, user.id, 'APPROVED', {}, user.isPlatformAdmin) }; }

  @Post('workspaces/:workspaceId/assignments/:assignmentId/reject')
  async reject(@CurrentUser() user: { id: string; isPlatformAdmin: boolean }, @Param('workspaceId') workspaceId: string, @Param('assignmentId') assignmentId: string, @Body() dto: ProviderAssignmentDecisionDto) { return { assignment: await this.providers.decide(workspaceId, assignmentId, user.id, 'REJECTED', dto, user.isPlatformAdmin) }; }

  @Post('workspaces/:workspaceId/assignments/:assignmentId/revoke')
  async revoke(@CurrentUser() user: { id: string; isPlatformAdmin: boolean }, @Param('workspaceId') workspaceId: string, @Param('assignmentId') assignmentId: string) { return { assignment: await this.providers.decide(workspaceId, assignmentId, user.id, 'REVOKED', {}, user.isPlatformAdmin) }; }
}
