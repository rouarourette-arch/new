import { Test, TestingModule } from '@nestjs/testing';
import { ChatService } from './chat.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { LivingRealtimePublisher } from '../realtime/living-realtime.publisher.js';

describe('ChatService', () => {
  let service: ChatService;
  let prisma: any;
  let realtime: { publishChatMessage: ReturnType<typeof vi.fn>; publishChatRead: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    prisma = {
      household: {
        findUnique: vi.fn(),
      },
      conversation: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      conversationParticipant: {
        create: vi.fn(),
        updateMany: vi.fn(),
      },
      chatMessage: {
        create: vi.fn(),
        findUnique: vi.fn(),
        count: vi.fn().mockResolvedValue(0),
      },
      membership: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      notification: {
        createMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
      $transaction: vi.fn().mockImplementation(async (cb) => cb(prisma)),
    };
    realtime = { publishChatMessage: vi.fn(), publishChatRead: vi.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChatService,
        { provide: PrismaService, useValue: prisma },
        { provide: LivingRealtimePublisher, useValue: realtime },
      ],
    }).compile();

    service = module.get<ChatService>(ChatService);
  });

  it('creates or retrieves main household group chat', async () => {
    prisma.household.findUnique.mockResolvedValue({
      workspaceId: 'h-1',
      name: 'Co-Living Tunis',
    });
    prisma.conversation.findFirst.mockResolvedValue({
      id: 'conv-main-1',
      type: 'HOUSEHOLD',
      participants: [{ userId: 'u-1' }],
    });

    const conv = await service.getOrCreateMainHouseholdConversation('h-1', 'u-1');
    expect(conv.id).toBe('conv-main-1');
  });

  it('sends message and updates conversation timestamp', async () => {
    prisma.conversation.findFirst.mockResolvedValue({
      id: 'conv-1',
      householdId: 'h-1',
      participants: [{ userId: 'u-sender' }, { userId: 'u-receiver' }],
    });
    prisma.chatMessage.create.mockResolvedValue({
      id: 'msg-1',
      content: 'Hello roommates!',
      conversationId: 'conv-1',
      sender: { fullName: 'Sarah' },
    });

    const msg = await service.sendMessage('h-1', 'conv-1', 'u-sender', {
      content: 'Hello roommates!',
    });

    expect(msg.id).toBe('msg-1');
    expect(realtime.publishChatMessage).toHaveBeenCalledWith('h-1', 'conv-1', expect.objectContaining({ id: 'msg-1' }));
    expect(prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'conv-1' },
      data: expect.objectContaining({ updatedAt: expect.any(Date) }),
    });
  });

  it('returns the prior persisted message for a retried request ID without broadcasting twice', async () => {
    prisma.conversation.findFirst.mockResolvedValue({
      id: 'conv-1', householdId: 'h-1', participants: [{ userId: 'u-sender' }],
    });
    const prior = { id: '50000000-0000-4000-8000-000000000001', conversationId: 'conv-1', senderId: 'u-sender', content: 'Hello', sender: { id: 'u-sender', fullName: 'Sarah' } };
    prisma.chatMessage.findUnique.mockResolvedValue(prior);

    await expect(service.sendMessage('h-1', 'conv-1', 'u-sender', {
      content: 'Hello', clientMessageId: prior.id,
    })).resolves.toBe(prior);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(realtime.publishChatMessage).not.toHaveBeenCalled();
  });

  it('rejects conversation participants who are not active members of the household', async () => {
    prisma.household.findUnique.mockResolvedValue({ workspaceId: 'h-1', name: 'Home' });
    prisma.membership.findMany.mockResolvedValue([{ userId: 'u-owner' }]);

    await expect(service.createConversation('h-1', 'u-owner', {
      participantUserIds: ['u-from-another-household'],
    })).rejects.toThrow(BadRequestException);
    expect(prisma.conversation.create).not.toHaveBeenCalled();
  });

  it('returns the newest 100 messages in chronological order', async () => {
    const messages = [
      { id: 'newest', createdAt: new Date('2026-12-02T10:02:00Z') },
      { id: 'older', createdAt: new Date('2026-12-02T10:01:00Z') },
    ];
    prisma.conversation.findFirst.mockResolvedValue({
      id: 'conv-1',
      messages,
    });

    const conversation = await service.findOneConversation('h-1', 'conv-1', 'u-1');

    expect(prisma.conversation.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({
        messages: expect.objectContaining({ orderBy: { createdAt: 'desc' }, take: 100 }),
      }),
    }));
    expect(conversation.messages.map((message) => message.id)).toEqual(['older', 'newest']);
  });

  it('throws NotFoundException when user is not a participant in conversation', async () => {
    prisma.conversation.findFirst.mockResolvedValue(null);

    await expect(
      service.sendMessage('h-1', 'conv-private', 'u-outsider', {
        content: 'Intruder message',
      }),
    ).rejects.toThrow(NotFoundException);
  });
});
