import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import {
  CastVoteDto,
  CreateMeetingDto,
  CreateVoteDto,
  UpdateMeetingDto,
  UpdateVoteDto,
} from './dto/meeting.dto.js';

@Injectable()
export class MeetingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  // -------------------------------------------------------------
  // Meetings
  // -------------------------------------------------------------

  async createMeeting(
    buildingId: string,
    userId: string,
    dto: CreateMeetingDto,
  ) {
    const meeting = await this.prisma.meeting.create({
      data: {
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        meetingDate: new Date(dto.meetingDate),
        status: 'PLANNED',
        buildingId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'MEETING_CREATED',
        entityType: 'MEETING',
        entityId: meeting.id,
        userId,
        workspaceId: buildingId,
      },
    });

    await this.notifications.notifyBuildingResidents(this.prisma, {
      workspaceId: buildingId, actorId: userId, entityType: 'MEETING', entityId: meeting.id,
      eventKey: 'published', title: `New assembly: ${meeting.title}`,
      message: `A building assembly is scheduled for ${meeting.meetingDate.toISOString()}.`,
      notificationType: 'BUILDING_ASSEMBLY_PUBLISHED',
    });

    return meeting;
  }

  async findAllMeetings(buildingId: string, workspaceRole: string, currentUserId?: string) {
    this.assertCalendarReadable(workspaceRole);
    const meetings = await this.prisma.meeting.findMany({
      where: { buildingId },
      include: {
        votes: {
          select: {
            id: true,
            title: true,
            description: true,
            status: true,
            startDate: true,
            endDate: true,
            responses: {
              select: {
                id: true,
                choice: true,
                userId: true,
              },
            },
            _count: { select: { responses: true } },
          },
        },
      },
      orderBy: { meetingDate: 'desc' },
    });
    // Ballots are private while voting is in progress; publish aggregates only
    // after the vote is finalized.
    const isResident = workspaceRole.toUpperCase() === 'RESIDENT';
    const now = new Date();
    return meetings.map((meeting: any) => {
      const visibleVotes = isResident
        ? meeting.votes.filter((vote: any) => this.isResidentVisibleVote(vote, now))
        : meeting.votes;
      return {
        ...meeting,
        votes: visibleVotes.map((vote: any) => {
          const isFinalized = ['CLOSED', 'FINALIZED'].includes((vote.status ?? '').toUpperCase());
          return {
            ...vote,
            // Return only the current member's choice while a ballot is open. This
            // lets the UI show that the ballot was persisted without exposing any
            // other member's identity or vote before finalization.
            userVote: currentUserId
              ? vote.responses.find((response: any) => response.userId === currentUserId)?.choice ?? null
              : null,
            responses: isFinalized
              ? vote.responses.map((response: any) => ({ choice: response.choice }))
              : [],
            _count: { responses: isFinalized ? vote._count.responses : 0 },
          };
        }),
      };
    });
  }

  async findOneMeeting(buildingId: string, meetingId: string, workspaceRole: string, currentUserId?: string) {
    this.assertCalendarReadable(workspaceRole);
    const meeting = await this.prisma.meeting.findFirst({
      where: { id: meetingId, buildingId },
      include: {
        votes: {
          include: {
            responses: { select: { choice: true, userId: true } },
            _count: { select: { responses: true } },
          },
        },
      },
    });

    if (!meeting) {
      throw new NotFoundException(`Meeting ${meetingId} not found`);
    }
    const isResident = workspaceRole.toUpperCase() === 'RESIDENT';
    const now = new Date();
    const visibleVotes = isResident
      ? meeting.votes.filter((vote: any) => this.isResidentVisibleVote(vote, now))
      : meeting.votes;
    return {
      ...meeting,
      votes: visibleVotes.map((vote: any) => {
        const isFinalized = ['CLOSED', 'FINALIZED'].includes((vote.status ?? '').toUpperCase());
        return {
          ...vote,
          userVote: currentUserId
            ? vote.responses.find((response: any) => response.userId === currentUserId)?.choice ?? null
            : null,
          responses: isFinalized
            ? vote.responses.map((response: any) => ({ choice: response.choice }))
            : [],
          _count: { responses: isFinalized ? vote._count.responses : 0 },
        };
      }),
    };
  }

  private isResidentVisibleVote(
    vote: { status?: string; startDate: Date | string; endDate: Date | string },
    now = new Date(),
  ): boolean {
    const status = (vote.status ?? '').toUpperCase();
    if (['CLOSED', 'FINALIZED'].includes(status)) return true;
    return this.isResidentActiveVote(vote, now);
  }

  private isResidentActiveVote(
    vote: { status?: string; startDate: Date | string; endDate: Date | string },
    now = new Date(),
  ): boolean {
    const status = (vote.status ?? '').toUpperCase();
    if (!['OPEN', 'ACTIVE'].includes(status)) return false;
    const start = new Date(vote.startDate).getTime();
    const end = new Date(vote.endDate).getTime();
    const current = now.getTime();
    return Number.isFinite(start) && Number.isFinite(end) && current >= start && current < end;
  }

  private assertCalendarReadable(workspaceRole: string) {
    if (!['OWNER', 'MANAGER', 'RESIDENT', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER', 'PLATFORM_ADMIN'].includes(workspaceRole.toUpperCase())) {
      throw new ForbiddenException('Building meetings are not available to this workspace role');
    }
  }

  private assertManagementRole(workspaceRole: string) {
    if (!['OWNER', 'MANAGER', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER', 'PLATFORM_ADMIN'].includes(workspaceRole.toUpperCase())) {
      throw new ForbiddenException('Vote participation details are restricted to building owners and managers');
    }
  }

  async updateMeeting(
    buildingId: string,
    meetingId: string,
    userId: string,
    dto: UpdateMeetingDto,
  ) {
    const meeting = await this.prisma.meeting.findFirst({
      where: { id: meetingId, buildingId },
    });

    if (!meeting) {
      throw new NotFoundException(`Meeting ${meetingId} not found`);
    }

    const updated = await this.prisma.meeting.update({
      where: { id: meetingId },
      data: {
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.meetingDate ? { meetingDate: new Date(dto.meetingDate) } : {}),
        ...(dto.status ? { status: dto.status } : {}),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'MEETING_UPDATED',
        entityType: 'MEETING',
        entityId: meetingId,
        userId,
        workspaceId: buildingId,
      },
    });

    return updated;
  }

  async deleteMeeting(
    buildingId: string,
    meetingId: string,
    userId: string,
  ) {
    const meeting = await this.prisma.meeting.findFirst({
      where: { id: meetingId, buildingId },
    });

    if (!meeting) {
      throw new NotFoundException(`Meeting ${meetingId} not found`);
    }

    await this.prisma.meeting.delete({
      where: { id: meetingId },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'MEETING_DELETED',
        entityType: 'MEETING',
        entityId: meetingId,
        userId,
        workspaceId: buildingId,
      },
    });

    return { message: 'Meeting successfully deleted' };
  }

  // -------------------------------------------------------------
  // Voting
  // -------------------------------------------------------------

  async createVote(
    buildingId: string,
    meetingId: string,
    userId: string,
    dto: CreateVoteDto,
  ) {
    const meeting = await this.prisma.meeting.findFirst({
      where: { id: meetingId, buildingId },
    });

    if (!meeting) {
      throw new NotFoundException(`Meeting ${meetingId} not found`);
    }

    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);

    if (endDate <= startDate) {
      throw new BadRequestException('Vote end date must be strictly after start date');
    }
    if (endDate <= new Date()) throw new BadRequestException('A vote cannot be created after its closing deadline');

    const status = startDate > new Date() ? 'SCHEDULED' : 'OPEN';
    const vote = await this.prisma.vote.create({
      data: {
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        startDate,
        endDate,
        status,
        meetingId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'VOTE_CREATED',
        entityType: 'VOTE',
        entityId: vote.id,
        userId,
        workspaceId: buildingId,
      },
    });

    if (status === 'OPEN' && (meeting.status === 'PLANNED' || meeting.status === 'SCHEDULED')) {
      await this.prisma.meeting.update({
        where: { id: meetingId },
        data: { status: 'VOTING_OPEN' },
      });
    }

    await this.notifications.notifyBuildingResidents(this.prisma, {
      workspaceId: buildingId, actorId: userId, entityType: 'VOTE', entityId: vote.id,
      eventKey: 'published', title: `New vote: ${vote.title}`,
      message: `Voting opens ${startDate.toISOString()} and closes ${endDate.toISOString()}.`,
      notificationType: 'BUILDING_VOTE_PUBLISHED',
    });
    if (status === 'OPEN') {
      await this.notifyVoteResidents(buildingId, userId, vote.id, 'started', `Voting has started for “${vote.title}”.`, 'BUILDING_VOTE_STARTED');
    }

    return vote;
  }

  async updateVote(buildingId: string, voteId: string, userId: string, dto: UpdateVoteDto) {
    const existing = await this.prisma.vote.findFirst({ where: { id: voteId, meeting: { buildingId } }, include: { meeting: true } });
    if (!existing) throw new NotFoundException(`Vote ${voteId} not found in this building`);

    const startDate = dto.startDate ? new Date(dto.startDate) : existing.startDate;
    const endDate = dto.endDate ? new Date(dto.endDate) : existing.endDate;
    if (endDate <= startDate) throw new BadRequestException('Vote end date must be strictly after start date');
    if (existing.status === 'CLOSED' && dto.status && dto.status !== 'CLOSED') {
      throw new BadRequestException('A finalized vote cannot be reopened');
    }
    const now = new Date();
    // A scheduled window is authoritative. Manual status changes may finalize a vote,
    // but cannot open it before its start or leave it open after its deadline.
    const nextStatus = existing.status === 'CLOSED' || dto.status === 'CLOSED'
      ? 'CLOSED'
      : startDate > now
        ? 'SCHEDULED'
        : endDate <= now
          ? 'CLOSED'
          : 'OPEN';
    const updated = await this.prisma.vote.update({
      where: { id: voteId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.startDate !== undefined ? { startDate } : {}),
        ...(dto.endDate !== undefined ? { endDate } : {}),
        ...(nextStatus !== existing.status ? { status: nextStatus } : {}),
      },
    });
    await this.prisma.auditLog.create({
      data: { action: 'VOTE_UPDATED', entityType: 'VOTE', entityId: voteId, userId, workspaceId: buildingId },
    });

    const deadlineChanged = startDate.getTime() !== existing.startDate.getTime() || endDate.getTime() !== existing.endDate.getTime();
    if (deadlineChanged) {
      const digest = createHash('sha256').update(`${startDate.toISOString()}|${endDate.toISOString()}`).digest('hex');
      await this.notifyVoteResidents(buildingId, userId, voteId, `schedule-${digest}`, `The schedule for “${updated.title}” has changed. It opens ${startDate.toISOString()} and closes ${endDate.toISOString()}.`, 'BUILDING_VOTE_UPDATED');
    }
    if (nextStatus !== existing.status && nextStatus === 'OPEN') {
      await this.notifyVoteResidents(buildingId, userId, voteId, 'started', `Voting has started for “${updated.title}”.`, 'BUILDING_VOTE_STARTED');
    }
    if (nextStatus !== existing.status && nextStatus === 'CLOSED') {
      await this.notifyVoteResidents(buildingId, userId, voteId, 'finalized', `Results for “${updated.title}” have been finalized.`, 'BUILDING_VOTE_RESULTS_PUBLISHED');
    }
    if (nextStatus !== existing.status && nextStatus === 'SCHEDULED') {
      await this.notifyVoteResidents(buildingId, userId, voteId, `status-${existing.status}-to-${nextStatus}`, `The status of “${updated.title}” changed to ${nextStatus}.`, 'BUILDING_VOTE_UPDATED');
    }
    return updated;
  }

  /** Advance scheduled/open votes and publish start/final results events once per state transition. */
  async advanceVoteLifecycle(now = new Date()) {
    const votes = await this.prisma.vote.findMany({
      where: { status: { in: ['SCHEDULED', 'OPEN', 'CLOSED'] }, OR: [{ status: 'CLOSED' }, { startDate: { lte: now } }, { endDate: { lte: now } }] },
      include: { meeting: { select: { buildingId: true } } },
    });
    for (const vote of votes) {
      if (vote.status === 'CLOSED') {
        await this.notifyVoteResidents(vote.meeting.buildingId, null, vote.id, 'finalized', `Results for “${vote.title}” have been finalized.`, 'BUILDING_VOTE_RESULTS_PUBLISHED');
        continue;
      }
      if (vote.endDate <= now) {
        const transition = await this.prisma.vote.updateMany({
          where: { id: vote.id, status: vote.status, endDate: { lte: now } }, data: { status: 'CLOSED' },
        });
        if (transition.count) await this.notifyVoteResidents(vote.meeting.buildingId, null, vote.id, 'finalized', `Results for “${vote.title}” have been finalized.`, 'BUILDING_VOTE_RESULTS_PUBLISHED');
      } else if (vote.startDate <= now) {
        const transition = vote.status === 'OPEN' ? { count: 1 } : await this.prisma.vote.updateMany({
          where: { id: vote.id, status: 'SCHEDULED', startDate: { lte: now }, endDate: { gt: now } }, data: { status: 'OPEN' },
        });
        if (transition.count) {
          if (vote.status === 'SCHEDULED') await this.prisma.meeting.updateMany({ where: { id: vote.meetingId, status: { in: ['PLANNED', 'SCHEDULED'] } }, data: { status: 'VOTING_OPEN' } });
          await this.notifyVoteResidents(vote.meeting.buildingId, null, vote.id, 'started', `Voting has started for “${vote.title}”.`, 'BUILDING_VOTE_STARTED');
        }
      }
    }
    return votes.length;
  }

  private async notifyVoteResidents(buildingId: string, actorId: string | null, voteId: string, eventKey: string, message: string, notificationType: string) {
    await this.notifications.notifyBuildingResidents(this.prisma, {
      workspaceId: buildingId, actorId, entityType: 'VOTE', entityId: voteId,
      eventKey, title: notificationType === 'BUILDING_VOTE_RESULTS_PUBLISHED' ? 'Vote results published' : notificationType === 'BUILDING_VOTE_STARTED' ? 'Voting has started' : 'Vote schedule updated',
      message, notificationType,
    });
  }

  async castVote(
    buildingId: string,
    voteId: string,
    userId: string,
    dto: CastVoteDto,
    workspaceRole = '',
  ) {
    if (workspaceRole && !['OWNER', 'MANAGER', 'RESIDENT', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER'].includes(workspaceRole.toUpperCase())) {
      throw new ForbiddenException('This workspace role cannot participate in building votes');
    }
    const vote = await this.prisma.vote.findFirst({
      where: {
        id: voteId,
        meeting: { buildingId },
      },
    });

    if (!vote) {
      throw new NotFoundException(`Vote ${voteId} not found in this building`);
    }

    const now = new Date();
    if (vote.status !== 'OPEN' || now < vote.startDate || now >= vote.endDate) {
      throw new BadRequestException('This vote is currently closed or outside the active voting window');
    }

    // Check if user already submitted a response
    const existingResponse = await this.prisma.voteResponse.findUnique({
      where: {
        voteId_userId: {
          voteId,
          userId,
        },
      },
    });

    if (existingResponse) {
      throw new ConflictException('You have already cast your vote for this motion');
    }
    let response;
    try {
      response = await this.prisma.voteResponse.create({
        data: { voteId, userId, choice: dto.choice },
      });
    } catch (error: any) {
      // The unique voteId/userId constraint is the race-safe duplicate guard.
      if (error?.code === 'P2002') throw new ConflictException('You have already cast your vote for this motion');
      throw error;
    }

    await this.prisma.auditLog.create({
      data: {
        action: 'VOTE_CAST',
        entityType: 'VOTE_RESPONSE',
        entityId: response.id,
        userId,
        workspaceId: buildingId,
      },
    });

    return {
      message: 'Vote cast successfully',
      responseId: response.id,
      choice: response.choice,
      votedAt: response.votedAt,
    };
  }

  async getVoteResults(buildingId: string, voteId: string, workspaceRole: string) {
    this.assertCalendarReadable(workspaceRole);
    const vote = await this.prisma.vote.findFirst({
      where: {
        id: voteId,
        meeting: { buildingId },
      },
      include: {
        responses: true,
        meeting: { select: { id: true, title: true, meetingDate: true } },
      },
    });

    if (!vote) {
      throw new NotFoundException(`Vote ${voteId} not found in this building`);
    }
    if (vote.status !== 'CLOSED') {
      throw new ForbiddenException('Vote results are available after voting has been finalized');
    }

    const totalVotes = vote.responses.length;
    const forCount = vote.responses.filter((r) => r.choice === 'FOR').length;
    const againstCount = vote.responses.filter((r) => r.choice === 'AGAINST').length;
    const abstainCount = vote.responses.filter((r) => r.choice === 'ABSTAIN').length;

    const forPercentage =
      totalVotes > 0 ? Number(((forCount / totalVotes) * 100).toFixed(2)) : 0;
    const againstPercentage =
      totalVotes > 0 ? Number(((againstCount / totalVotes) * 100).toFixed(2)) : 0;
    const abstainPercentage =
      totalVotes > 0 ? Number(((abstainCount / totalVotes) * 100).toFixed(2)) : 0;

    const isApproved = forCount > againstCount;

    return {
      voteId: vote.id,
      title: vote.title,
      description: vote.description,
      status: vote.status,
      startDate: vote.startDate,
      endDate: vote.endDate,
      meeting: vote.meeting,
      results: {
        totalVotes,
        for: { count: forCount, percentage: forPercentage },
        against: { count: againstCount, percentage: againstPercentage },
        abstain: { count: abstainCount, percentage: abstainPercentage },
        isApproved,
      },
    };
  }

  async getVoteParticipation(buildingId: string, voteId: string, workspaceRole: string) {
    this.assertManagementRole(workspaceRole);

    const vote = await this.prisma.vote.findFirst({
      where: {
        id: voteId,
        meeting: { buildingId },
      },
      include: {
        responses: {
          select: {
            userId: true,
            choice: true,
            votedAt: true,
          },
        },
      },
    });

    if (!vote) {
      throw new NotFoundException(`Vote ${voteId} not found in this building`);
    }

    const residentMemberships = await this.prisma.membership.findMany({
      where: {
        workspaceId: buildingId,
        status: 'ACTIVE',
        role: {
          name: { equals: 'RESIDENT', mode: 'insensitive' },
        },
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            residencies: {
              where: {
                endDate: null,
                apartment: { buildingId },
              },
              include: {
                apartment: {
                  select: { id: true, number: true },
                },
              },
              orderBy: [{ isPrimary: 'desc' }, { startDate: 'desc' }],
            },
          },
        },
      },
      orderBy: {
        user: { fullName: 'asc' },
      },
    });

    const responseByUserId = new Map<string, { choice: string; votedAt: Date | string }>();
    for (const response of vote.responses) {
      responseByUserId.set(response.userId, {
        choice: response.choice,
        votedAt: response.votedAt,
      });
    }

    const participants = residentMemberships.map((membership: any) => {
      const user = membership.user;
      const response = responseByUserId.get(user.id);
      const apartmentNumbers = (user.residencies || [])
        .map((r: any) => r.apartment?.number)
        .filter((num: unknown): num is string => typeof num === 'string' && num.trim().length > 0);
      const apartmentNumber = apartmentNumbers.length > 0 ? Array.from(new Set(apartmentNumbers)).join(', ') : null;

      return {
        userId: user.id,
        fullName: user.fullName,
        apartmentNumber,
        status: response ? ('VOTED' as const) : ('NOT_VOTED' as const),
        choice: response ? response.choice : null,
        votedAt: response ? response.votedAt : null,
      };
    });

    const totalEligible = participants.length;
    const votedCount = participants.filter((p) => p.status === 'VOTED').length;
    const notVotedCount = totalEligible - votedCount;

    return {
      voteId: vote.id,
      title: vote.title,
      status: vote.status,
      totalEligible,
      votedCount,
      notVotedCount,
      participants,
    };
  }
}

