import { MeetingsService } from './meetings.service.js';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';

describe('MeetingsService', () => {
  let service: MeetingsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      meeting: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      vote: {
        create: vi.fn(),
        findFirst: vi.fn(),
      },
      voteResponse: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    service = new MeetingsService(mockPrisma);
  });

  it('creates general assembly meeting successfully', async () => {
    mockPrisma.meeting.create.mockResolvedValue({
      id: 'm-1',
      title: 'AG 2026',
      status: 'PLANNED',
    });

    const result = await service.createMeeting('b-1', 'admin-1', {
      title: 'AG 2026',
      meetingDate: '2026-04-15T18:00:00Z',
    });

    expect(result.id).toBe('m-1');
    expect(mockPrisma.meeting.create).toHaveBeenCalled();
  });

  it('creates vote resolution for meeting', async () => {
    mockPrisma.meeting.findFirst.mockResolvedValue({ id: 'm-1', buildingId: 'b-1' });
    mockPrisma.vote.create.mockResolvedValue({
      id: 'v-1',
      title: 'Motion 1',
      status: 'OPEN',
    });

    const result = await service.createVote('b-1', 'm-1', 'admin-1', {
      title: 'Motion 1',
      startDate: '2026-04-15T18:00:00Z',
      endDate: '2026-04-20T18:00:00Z',
    });

    expect(result.id).toBe('v-1');
  });

  it('prevents duplicate vote responses from the same user', async () => {
    mockPrisma.vote.findFirst.mockResolvedValue({
      id: 'v-1',
      status: 'OPEN',
      startDate: new Date(Date.now() - 3600000),
      endDate: new Date(Date.now() + 3600000),
    });

    mockPrisma.voteResponse.findUnique.mockResolvedValue({
      id: 'resp-existing',
      voteId: 'v-1',
      userId: 'user-1',
      choice: 'FOR',
    });

    await expect(
      service.castVote('b-1', 'v-1', 'user-1', { choice: 'FOR' }),
    ).rejects.toThrow(ConflictException);
  });

  it('tabulates vote results and calculates majority correctly', async () => {
    mockPrisma.vote.findFirst.mockResolvedValue({
      id: 'v-1',
      title: 'Motion 1',
      status: 'OPEN',
      responses: [
        { choice: 'FOR' },
        { choice: 'FOR' },
        { choice: 'AGAINST' },
        { choice: 'ABSTAIN' },
      ],
      meeting: { id: 'm-1', title: 'AG 2026' },
    });

    const result = await service.getVoteResults('b-1', 'v-1');

    expect(result.results.totalVotes).toBe(4);
    expect(result.results.for.count).toBe(2);
    expect(result.results.for.percentage).toBe(50);
    expect(result.results.against.count).toBe(1);
    expect(result.results.against.percentage).toBe(25);
    expect(result.results.abstain.count).toBe(1);
    expect(result.results.abstain.percentage).toBe(25);
    expect(result.results.isApproved).toBe(true);
  });
});

