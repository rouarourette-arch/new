import { Test, TestingModule } from '@nestjs/testing';
import { DiscussionsService } from './discussions.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { LivingRealtimePublisher } from '../realtime/living-realtime.publisher.js';

describe('DiscussionsService', () => {
  let service: DiscussionsService;
  let prisma: any;
  let realtime: { publishForum: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    prisma = {
      household: {
        findUnique: vi.fn(),
      },
      discussion: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      discussionComment: {
        create: vi.fn(),
        findFirst: vi.fn(),
        delete: vi.fn(),
      },
      membership: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      notification: {
        createMany: vi.fn().mockResolvedValue({ count: 0 }),
        create: vi.fn().mockResolvedValue({}),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({}),
      },
    };
    realtime = { publishForum: vi.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DiscussionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: LivingRealtimePublisher, useValue: realtime },
      ],
    }).compile();

    service = module.get<DiscussionsService>(DiscussionsService);
  });

  it('creates discussion and dispatches audit log', async () => {
    prisma.household.findUnique.mockResolvedValue({ workspaceId: 'h-1', name: 'Villa Carthage' });
    prisma.discussion.create.mockResolvedValue({
      id: 'd-1',
      title: 'Noise Policy',
      content: 'Quiet hours after 11 PM',
      category: 'RULES',
      isPinned: true,
      householdId: 'h-1',
      authorId: 'u-1',
    });

    const result = await service.createDiscussion('h-1', 'u-1', {
      title: 'Noise Policy',
      content: 'Quiet hours after 11 PM',
      category: 'RULES',
      isPinned: true,
    });

    expect(result.id).toBe('d-1');
    expect(prisma.discussion.create).toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalled();
    expect(realtime.publishForum).toHaveBeenCalledWith('h-1', 'forum:discussion:created', expect.objectContaining({ discussion: expect.objectContaining({ id: 'd-1' }) }));
  });

  it('returns an existing discussion when a creation request is retried', async () => {
    prisma.household.findUnique.mockResolvedValue({ workspaceId: 'h-1', name: 'Villa Carthage' });
    const existing = { id: 'dempotency-1', householdId: 'h-1', authorId: 'u-1' };
    prisma.discussion.findFirst.mockResolvedValue(existing);

    await expect(service.createDiscussion('h-1', 'u-1', {
      title: 'Noise Policy', content: 'Quiet hours', clientRequestId: existing.id,
    })).resolves.toBe(existing);
    expect(prisma.discussion.create).not.toHaveBeenCalled();
    expect(realtime.publishForum).not.toHaveBeenCalled();
  });

  it('throws NotFoundException when household does not exist', async () => {
    prisma.household.findUnique.mockResolvedValue(null);

    await expect(
      service.createDiscussion('non-existent', 'u-1', {
        title: 'Test',
        content: 'Test content',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('prevents non-author non-manager from editing discussion', async () => {
    prisma.discussion.findFirst.mockResolvedValue({
      id: 'd-1',
      authorId: 'u-owner-1',
      householdId: 'h-1',
    });

    await expect(
      service.update('h-1', 'd-1', 'u-other-user', { title: 'New Title' }, false),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows author to update their discussion', async () => {
    prisma.discussion.findFirst.mockResolvedValue({
      id: 'd-1',
      authorId: 'u-1',
      householdId: 'h-1',
    });
    prisma.discussion.update.mockResolvedValue({
      id: 'd-1',
      title: 'Updated Title',
    });

    const res = await service.update('h-1', 'd-1', 'u-1', { title: 'Updated Title' }, false);
    expect(res.title).toBe('Updated Title');
    expect(realtime.publishForum).toHaveBeenCalledWith('h-1', 'forum:discussion:updated', expect.objectContaining({ discussion: expect.objectContaining({ id: 'd-1' }) }));
  });

  it('adds comment to discussion', async () => {
    prisma.discussion.findFirst.mockResolvedValue({
      id: 'd-1',
      authorId: 'u-author',
      householdId: 'h-1',
      title: 'Cleaning Rota',
    });
    prisma.discussionComment.create.mockResolvedValue({
      id: 'c-1',
      content: 'I agree',
      author: { fullName: 'Ali' },
    });

    const res = await service.addComment('h-1', 'd-1', 'u-commenter', {
      content: 'I agree',
    });

    expect(res.id).toBe('c-1');
    expect(prisma.discussionComment.create).toHaveBeenCalled();
    expect(realtime.publishForum).toHaveBeenCalledWith('h-1', 'forum:reply:created', expect.objectContaining({ discussionId: 'd-1', comment: expect.objectContaining({ id: 'c-1' }) }));
  });

  it('does not recreate or rebroadcast an already persisted reply request', async () => {
    prisma.discussion.findFirst.mockResolvedValue({ id: 'd-1', householdId: 'h-1', authorId: 'u-author' });
    const existing = { id: '50000000-0000-4000-8000-000000000002', discussionId: 'd-1', authorId: 'u-commenter', content: 'I agree' };
    prisma.discussionComment.findFirst.mockResolvedValue(existing);
    await expect(service.addComment('h-1', 'd-1', 'u-commenter', {
      content: 'I agree', clientRequestId: existing.id,
    })).resolves.toBe(existing);
    expect(prisma.discussionComment.create).not.toHaveBeenCalled();
    expect(realtime.publishForum).not.toHaveBeenCalled();
  });
});
