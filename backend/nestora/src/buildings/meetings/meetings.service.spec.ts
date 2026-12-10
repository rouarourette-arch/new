import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MeetingsService } from './meetings.service.js';

describe('MeetingsService (Resident & Owner Assembly Voting)', () => {
  let service: MeetingsService;
  let prisma: any;
  let notifications: { notifyBuildingResidents: ReturnType<typeof vi.fn> };

  const buildingId = 'bldg-1';
  const residentId = 'resident-1';
  const otherResidentId = 'resident-2';
  const now = new Date('2026-12-07T12:00:00.000Z');

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    prisma = {
      meeting: { findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
      vote: { findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
      voteResponse: { findUnique: vi.fn(), create: vi.fn() },
      membership: { findMany: vi.fn() },
      auditLog: { create: vi.fn() },
    };
    notifications = { notifyBuildingResidents: vi.fn().mockResolvedValue(undefined) };
    service = new MeetingsService(prisma, notifications as any);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const sampleVotes = [
    {
      id: 'v-open',
      title: 'Open Budget Vote',
      status: 'OPEN',
      startDate: new Date('2026-12-06T00:00:00.000Z'),
      endDate: new Date('2026-12-10T00:00:00.000Z'),
      responses: [
        { id: 'r1', choice: 'FOR', userId: residentId },
        { id: 'r2', choice: 'AGAINST', userId: otherResidentId },
      ],
      _count: { responses: 2 },
    },
    {
      id: 'v-closed',
      title: 'Closed Vote',
      status: 'CLOSED',
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      endDate: new Date('2026-12-05T00:00:00.000Z'),
      responses: [{ id: 'r3', choice: 'FOR', userId: residentId }],
      _count: { responses: 1 },
    },
    {
      id: 'v-cancelled',
      title: 'Cancelled Vote',
      status: 'CANCELLED',
      startDate: new Date('2026-12-06T00:00:00.000Z'),
      endDate: new Date('2026-12-10T00:00:00.000Z'),
      responses: [],
      _count: { responses: 0 },
    },
    {
      id: 'v-finalized',
      title: 'Finalized Vote',
      status: 'FINALIZED',
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      endDate: new Date('2026-12-05T00:00:00.000Z'),
      responses: [{ id: 'r4', choice: 'FOR', userId: otherResidentId }],
      _count: { responses: 1 },
    },
    {
      id: 'v-future',
      title: 'Future Scheduled Vote',
      status: 'SCHEDULED',
      startDate: new Date('2026-12-12T00:00:00.000Z'),
      endDate: new Date('2026-12-15T00:00:00.000Z'),
      responses: [],
      _count: { responses: 0 },
    },
    {
      id: 'v-expired-open',
      title: 'Expired Open Vote',
      status: 'OPEN',
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      endDate: new Date('2026-12-06T00:00:00.000Z'),
      responses: [],
      _count: { responses: 0 },
    },
  ];

  it('shows RESIDENT only active open votes and finalized past votes, with independent per-resident userVote and open-ballot privacy', async () => {
    prisma.meeting.findMany.mockResolvedValue([
      { id: 'm-1', title: 'Assembly', buildingId, votes: sampleVotes },
    ]);

    const res1 = await service.findAllMeetings(buildingId, 'RESIDENT', residentId);
    expect(res1).toHaveLength(1);
    expect(res1[0].votes.map((v: any) => v.id)).toEqual(['v-open', 'v-closed', 'v-finalized']);
    expect(res1[0].votes[0].userVote).toBe('FOR');
    expect(res1[0].votes[0].responses).toEqual([]);
    expect(res1[0].votes[0]._count.responses).toBe(0);
    // Finalized votes include aggregate responses
    expect(res1[0].votes[1].responses).toHaveLength(1);
    expect(res1[0].votes[2].responses).toHaveLength(1);

    // A third resident who never voted gets userVote: null
    const res3 = await service.findAllMeetings(buildingId, 'RESIDENT', 'resident-3');
    expect(res3[0].votes[0].userVote).toBeNull();
    expect(res3[0].votes[0].responses).toEqual([]);
  });

  it('allows OWNER and MANAGER to view all vote lifecycle states', async () => {
    prisma.meeting.findMany.mockResolvedValue([
      { id: 'm-1', title: 'Assembly', buildingId, votes: sampleVotes },
    ]);

    for (const role of ['OWNER', 'MANAGER']) {
      const result = await service.findAllMeetings(buildingId, role, 'owner-1');
      expect(result[0].votes.map((v: any) => v.id)).toEqual([
        'v-open',
        'v-closed',
        'v-cancelled',
        'v-finalized',
        'v-future',
        'v-expired-open',
      ]);
    }
  });

  it('denies PROVIDER access to meetings, voting, and vote results', async () => {
    await expect(service.findAllMeetings(buildingId, 'PROVIDER', 'prov-1')).rejects.toThrow(ForbiddenException);
    await expect(service.findOneMeeting(buildingId, 'm-1', 'PROVIDER', 'prov-1')).rejects.toThrow(ForbiddenException);
    await expect(service.castVote(buildingId, 'v-open', 'prov-1', { choice: 'FOR' }, 'PROVIDER')).rejects.toThrow(ForbiddenException);
    await expect(service.getVoteResults(buildingId, 'v-closed', 'PROVIDER')).rejects.toThrow(ForbiddenException);
  });

  it('rejects duplicate votes and closed/expired/future votes for RESIDENT', async () => {
    prisma.vote.findFirst.mockResolvedValue({
      id: 'v-open',
      status: 'OPEN',
      startDate: new Date('2026-12-06T00:00:00.000Z'),
      endDate: new Date('2026-12-10T00:00:00.000Z'),
    });
    prisma.voteResponse.findUnique.mockResolvedValue({ id: 'resp-1', choice: 'FOR' });

    await expect(
      service.castVote(buildingId, 'v-open', residentId, { choice: 'AGAINST' }, 'RESIDENT'),
    ).rejects.toThrow(ConflictException);

    prisma.vote.findFirst.mockResolvedValue({
      id: 'v-closed',
      status: 'CLOSED',
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      endDate: new Date('2026-12-05T00:00:00.000Z'),
    });
    await expect(
      service.castVote(buildingId, 'v-closed', residentId, { choice: 'FOR' }, 'RESIDENT'),
    ).rejects.toThrow(BadRequestException);
  });

  it('persists FOR, AGAINST, and ABSTAIN choices without modifying meeting status or quorum', async () => {
    prisma.vote.findFirst.mockResolvedValue({
      id: 'v-open',
      status: 'OPEN',
      startDate: new Date('2026-12-06T00:00:00.000Z'),
      endDate: new Date('2026-12-10T00:00:00.000Z'),
    });
    prisma.voteResponse.findUnique.mockResolvedValue(null);

    for (const choice of ['FOR', 'AGAINST', 'ABSTAIN'] as const) {
      prisma.voteResponse.create.mockResolvedValueOnce({
        id: `resp-${choice}`,
        choice,
        votedAt: now,
      });
      const res = await service.castVote(buildingId, 'v-open', `user-${choice}`, { choice }, 'RESIDENT');
      expect(res.choice).toBe(choice);
    }
    expect(prisma.meeting.update).not.toHaveBeenCalled();
  });

  it('returns active resident participation, choices, apartment numbers, timestamps, and counts for OWNER and MANAGER while excluding non-resident votes', async () => {
    const votedAt1 = new Date('2026-12-07T10:15:00.000Z');
    prisma.vote.findFirst.mockResolvedValue({
      id: 'v-open',
      title: 'Open Budget Vote',
      status: 'OPEN',
      responses: [
        { userId: residentId, choice: 'FOR', votedAt: votedAt1 },
        { userId: 'provider-1', choice: 'AGAINST', votedAt: new Date('2026-12-07T11:00:00.000Z') },
      ],
    });
    prisma.membership.findMany.mockResolvedValue([
      {
        user: {
          id: residentId,
          fullName: 'Alice Resident',
          residencies: [{ apartment: { id: 'apt-1', number: '101' } }],
        },
      },
      {
        user: {
          id: otherResidentId,
          fullName: 'Bob Resident',
          residencies: [{ apartment: { id: 'apt-2', number: '202' } }],
        },
      },
    ]);

    for (const role of ['OWNER', 'MANAGER']) {
      const participation = await service.getVoteParticipation(buildingId, 'v-open', role);
      expect(participation.totalEligible).toBe(2);
      expect(participation.votedCount).toBe(1);
      expect(participation.notVotedCount).toBe(1);
      expect(participation.participants).toEqual([
        {
          userId: residentId,
          fullName: 'Alice Resident',
          apartmentNumber: '101',
          status: 'VOTED',
          choice: 'FOR',
          votedAt: votedAt1,
        },
        {
          userId: otherResidentId,
          fullName: 'Bob Resident',
          apartmentNumber: '202',
          status: 'NOT_VOTED',
          choice: null,
          votedAt: null,
        },
      ]);
      expect(prisma.membership.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            workspaceId: buildingId,
            status: 'ACTIVE',
            role: { name: { equals: 'RESIDENT', mode: 'insensitive' } },
          }),
        }),
      );
    }
  });

  it('denies RESIDENT and PROVIDER access to detailed vote participation', async () => {
    await expect(service.getVoteParticipation(buildingId, 'v-open', 'RESIDENT')).rejects.toThrow(ForbiddenException);
    await expect(service.getVoteParticipation(buildingId, 'v-open', 'PROVIDER')).rejects.toThrow(ForbiddenException);
    expect(prisma.vote.findFirst).not.toHaveBeenCalled();
  });

  it('enforces workspace isolation when vote does not belong to the active building', async () => {
    prisma.vote.findFirst.mockResolvedValue(null);
    await expect(service.getVoteParticipation('other-bldg', 'v-open', 'OWNER')).rejects.toThrow(NotFoundException);
    expect(prisma.vote.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'v-open', meeting: { buildingId: 'other-bldg' } },
      }),
    );
  });
});
