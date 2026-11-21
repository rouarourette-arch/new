import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  CastVoteDto,
  CreateMeetingDto,
  CreateVoteDto,
  UpdateMeetingDto,
} from './dto/meeting.dto.js';

@Injectable()
export class MeetingsService {
  constructor(private readonly prisma: PrismaService) {}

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

    return meeting;
  }

  async findAllMeetings(buildingId: string) {
    return this.prisma.meeting.findMany({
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
  }

  async findOneMeeting(buildingId: string, meetingId: string) {
    const meeting = await this.prisma.meeting.findFirst({
      where: { id: meetingId, buildingId },
      include: {
        votes: {
          include: {
            _count: { select: { responses: true } },
          },
        },
      },
    });

    if (!meeting) {
      throw new NotFoundException(`Meeting ${meetingId} not found`);
    }

    return meeting;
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

    const vote = await this.prisma.vote.create({
      data: {
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        startDate,
        endDate,
        status: 'OPEN',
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

    if (meeting.status === 'PLANNED' || meeting.status === 'SCHEDULED') {
      await this.prisma.meeting.update({
        where: { id: meetingId },
        data: { status: 'VOTING_OPEN' },
      });
    }

    return vote;
  }

  async castVote(
    buildingId: string,
    voteId: string,
    userId: string,
    dto: CastVoteDto,
  ) {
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
    if (vote.status !== 'OPEN' || now < vote.startDate || now > vote.endDate) {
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

    const response = await this.prisma.voteResponse.create({
      data: {
        voteId,
        userId,
        choice: dto.choice,
      },
    });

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

  async getVoteResults(buildingId: string, voteId: string) {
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
}

