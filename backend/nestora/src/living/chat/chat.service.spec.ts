import { Test, TestingModule } from '@nestjs/testing';
import { ChatService } from './chat.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { NotFoundException } from '@nestjs/common';

describe('ChatService', () => {
  let service: ChatService;
  let prisma: any;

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
      },
      membership: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      notification: {
        createMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      $transaction: vi.fn().mockImplementation(async (cb) => cb(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChatService,
        { provide: PrismaService, useValue: prisma },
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
    expect(prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'conv-1' },
      data: expect.objectContaining({ updatedAt: expect.any(Date) }),
    });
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
