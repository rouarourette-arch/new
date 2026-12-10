import { Injectable } from '@nestjs/common';
import type { Namespace } from 'socket.io';
import { PrismaService } from '../../prisma/prisma.service.js';

export const livingForumRoom = (workspaceId: string) => `living:forum:${workspaceId}`;
export const livingConversationRoom = (conversationId: string) => `living:chat:${conversationId}`;

@Injectable()
export class LivingRealtimePublisher {
  private namespace?: Namespace;

  constructor(private readonly prisma: PrismaService) {}

  attach(namespace: Namespace) {
    this.namespace = namespace;
  }

  async publishChatMessage(workspaceId: string, conversationId: string, message: unknown) {
    if (!this.namespace) return;
    try {
      const [participants, sockets] = await Promise.all([
        this.prisma.conversation.findFirst({
          where: { id: conversationId, householdId: workspaceId },
          select: { participants: { select: { userId: true } } },
        }),
        this.namespace.in(livingConversationRoom(conversationId)).fetchSockets(),
      ]);
      const participantIds = new Set(participants?.participants.map((participant) => participant.userId) ?? []);
      const recipients = await this.authorizedRecipients(workspaceId, sockets, participantIds);
      if (recipients.length) this.namespace.to(recipients).emit('chat:message:new', { workspaceId, conversationId, message });
    } catch {
      // Realtime is best-effort. REST history remains the recovery source.
    }
  }

  publishChatRead(conversationId: string, userId: string) {
    this.namespace?.to(livingConversationRoom(conversationId)).emit('chat:read', { conversationId, userId });
  }

  async publishForum(workspaceId: string, event: string, data: Record<string, unknown>) {
    if (!this.namespace) return;
    try {
      const sockets = await this.namespace.in(livingForumRoom(workspaceId)).fetchSockets();
      const recipients = await this.authorizedRecipients(workspaceId, sockets);
      if (recipients.length) this.namespace.to(recipients).emit(event, { workspaceId, ...data });
    } catch {
      // Realtime is best-effort. REST history remains the recovery source.
    }
  }

  private async authorizedRecipients(workspaceId: string, sockets: any[], participantIds?: Set<string>) {
    if (!sockets.length) return [];
    const userIds = [...new Set(sockets.map((socket) => socket.data.userId).filter((id): id is string => typeof id === 'string'))];
    if (!userIds.length) return [];
    const now = new Date();
    const [memberships, sessions] = await Promise.all([
      this.prisma.membership.findMany({
        where: { workspaceId, userId: { in: userIds }, status: 'ACTIVE' },
        include: {
          workspace: { select: { status: true } },
          user: { select: { isActive: true } },
          role: { include: { permissions: { select: { code: true } } } },
        },
      }),
      this.prisma.userSession.findMany({ where: { userId: { in: userIds }, expiresAt: { gt: now } } }),
    ]);
    const validSessions = new Map(sessions.map((session) => [session.userId, session.tokenId]));
    const validUsers = new Set(memberships.filter((membership) =>
      membership.workspace.status === 'ACTIVE' && membership.user.isActive &&
      membership.role.permissions.some((permission) => permission.code === 'workspace:view' || permission.code === '*'),
    ).map((membership) => membership.userId));
    return sockets.filter((socket) => {
      const userId = socket.data.userId;
      return validUsers.has(userId) && validSessions.get(userId) === socket.data.sessionId &&
        (!participantIds || participantIds.has(userId));
    }).map((socket) => socket.id);
  }
}
