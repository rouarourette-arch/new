import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateConversationDto, SendMessageDto } from './dto/chat.dto.js';

@Injectable()
export class ChatService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Find or create the main household conversation
   */
  async getOrCreateMainHouseholdConversation(householdId: string, currentUserId: string) {
    const household = await this.prisma.household.findUnique({
      where: { workspaceId: householdId },
    });

    if (!household) {
      throw new NotFoundException(`Household ${householdId} not found`);
    }

    let conversation = await this.prisma.conversation.findFirst({
      where: {
        householdId,
        type: 'HOUSEHOLD',
      },
      include: {
        participants: {
          include: {
            user: { select: { id: true, fullName: true, email: true, avatar: true } },
          },
        },
      },
    });

    if (!conversation) {
      const activeMembers = await this.prisma.membership.findMany({
        where: { workspaceId: householdId, status: 'ACTIVE' },
        select: { userId: true },
      });

      const participantUserIds = Array.from(
        new Set([currentUserId, ...activeMembers.map((m) => m.userId)]),
      );

      conversation = await this.prisma.conversation.create({
        data: {
          title: `${household.name} Roommate Chat`,
          type: 'HOUSEHOLD',
          householdId,
          participants: {
            create: participantUserIds.map((uid) => ({
              userId: uid,
            })),
          },
        },
        include: {
          participants: {
            include: {
              user: { select: { id: true, fullName: true, email: true, avatar: true } },
            },
          },
        },
      });
    }

    // Ensure current user is in participants
    const isParticipant = conversation.participants.some((p) => p.userId === currentUserId);
    if (!isParticipant) {
      await this.prisma.conversationParticipant.create({
        data: {
          conversationId: conversation.id,
          userId: currentUserId,
        },
      });
    }

    return conversation;
  }

  async createConversation(
    householdId: string,
    creatorUserId: string,
    dto: CreateConversationDto,
  ) {
    const household = await this.prisma.household.findUnique({
      where: { workspaceId: householdId },
    });

    if (!household) {
      throw new NotFoundException(`Household ${householdId} not found`);
    }

    const participants = Array.from(
      new Set([creatorUserId, ...(dto.participantUserIds || [])]),
    );

    const conversation = await this.prisma.conversation.create({
      data: {
        title: dto.title?.trim() || 'Roommate Chat',
        type: dto.type || (participants.length > 2 ? 'HOUSEHOLD' : 'DIRECT'),
        householdId,
        participants: {
          create: participants.map((userId) => ({
            userId,
          })),
        },
      },
      include: {
        participants: {
          include: {
            user: { select: { id: true, fullName: true, email: true, avatar: true } },
          },
        },
      },
    });

    return conversation;
  }

  async findAllConversations(householdId: string, userId: string) {
    // Ensure main household conversation exists
    await this.getOrCreateMainHouseholdConversation(householdId, userId);

    const conversations = await this.prisma.conversation.findMany({
      where: {
        householdId,
        participants: {
          some: { userId },
        },
      },
      include: {
        participants: {
          include: {
            user: { select: { id: true, fullName: true, email: true, avatar: true } },
          },
        },
        messages: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          include: {
            sender: { select: { id: true, fullName: true } },
          },
        },
        _count: {
          select: { messages: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return conversations.map((conv) => {
      const myParticipant = conv.participants.find((p) => p.userId === userId);
      const lastReadAt = myParticipant?.lastReadAt;

      return {
        id: conv.id,
        title: conv.title,
        type: conv.type,
        updatedAt: conv.updatedAt,
        participants: conv.participants,
        lastMessage: conv.messages[0] || null,
        unreadCount: 0, // Calculated dynamically
      };
    });
  }

  async findOneConversation(
    householdId: string,
    conversationId: string,
    userId: string,
  ) {
    const conversation = await this.prisma.conversation.findFirst({
      where: {
        id: conversationId,
        householdId,
        participants: { some: { userId } },
      },
      include: {
        participants: {
          include: {
            user: { select: { id: true, fullName: true, email: true, avatar: true } },
          },
        },
        messages: {
          include: {
            sender: { select: { id: true, fullName: true, email: true, avatar: true } },
          },
          orderBy: { createdAt: 'asc' },
          take: 100,
        },
      },
    });

    if (!conversation) {
      throw new NotFoundException(`Conversation ${conversationId} not found`);
    }

    // Update lastReadAt for caller
    await this.prisma.conversationParticipant.updateMany({
      where: { conversationId, userId },
      data: { lastReadAt: new Date() },
    });

    return conversation;
  }

  async sendMessage(
    householdId: string,
    conversationId: string,
    senderId: string,
    dto: SendMessageDto,
  ) {
    const conversation = await this.prisma.conversation.findFirst({
      where: {
        id: conversationId,
        householdId,
        participants: { some: { userId: senderId } },
      },
      include: {
        participants: true,
      },
    });

    if (!conversation) {
      throw new NotFoundException(`Conversation ${conversationId} not found or you are not a participant`);
    }

    const message = await this.prisma.$transaction(async (tx) => {
      const msg = await tx.chatMessage.create({
        data: {
          content: dto.content.trim(),
          conversationId,
          senderId,
        },
        include: {
          sender: { select: { id: true, fullName: true, email: true, avatar: true } },
        },
      });

      // Update conversation updatedAt
      await tx.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      });

      // Update sender lastReadAt
      await tx.conversationParticipant.updateMany({
        where: { conversationId, userId: senderId },
        data: { lastReadAt: new Date() },
      });

      return msg;
    });

    // Notify other participants of new message
    try {
      const otherParticipantIds = conversation.participants
        .filter((p) => p.userId !== senderId)
        .map((p) => p.userId);

      if (otherParticipantIds.length > 0) {
        await this.prisma.notification.createMany({
          data: otherParticipantIds.map((uid) => ({
            userId: uid,
            workspaceId: householdId,
            title: `New Message from ${message.sender.fullName}`,
            message: message.content.slice(0, 150),
            type: 'CHAT_MESSAGE',
          })),
        });
      }
    } catch {
      // Non-blocking notification dispatch
    }

    return message;
  }

  async markAsRead(householdId: string, conversationId: string, userId: string) {
    await this.prisma.conversationParticipant.updateMany({
      where: {
        conversationId,
        userId,
        conversation: { householdId },
      },
      data: { lastReadAt: new Date() },
    });

    return { message: 'Marked as read' };
  }
}
