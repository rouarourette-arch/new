import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import type { Namespace, Socket } from 'socket.io';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ChatService } from '../chat/chat.service.js';
import { LivingRealtimePublisher, livingConversationRoom, livingForumRoom } from './living-realtime.publisher.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_TYPING_INTERVAL = 900;
const allowedOrigins = [...new Set([
  'http://localhost:3000', 'http://localhost:3001', 'http://localhost:5173', 'http://localhost:19006',
  ...(process.env.ALLOWED_ORIGINS?.split(',').map((origin) => origin.trim()).filter(Boolean) ?? []),
])];

function cookieToken(header?: string) {
  const token = header?.split(';').map((part) => part.trim()).find((part) => part.startsWith('nestora_session='));
  if (!token) return undefined;
  try { return decodeURIComponent(token.slice('nestora_session='.length)); } catch { return undefined; }
}

@WebSocketGateway({
  namespace: '/living',
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
  allowRequest: (request: { headers: { origin?: string } }, callback: (error: string | null, allow?: boolean) => void) => {
    const origin = request.headers.origin;
    callback(null, !origin || allowedOrigins.includes(origin));
  },
  maxHttpBufferSize: 16 * 1024,
})
export class LivingRealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() namespace!: Namespace;

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
    private readonly publisher: LivingRealtimePublisher,
  ) {}

  afterInit(namespace: Namespace) {
    this.namespace = namespace;
    // Keep HTTP-triggered persistence broadcasts on this exact /living server namespace.
    this.publisher.attach(namespace);
    namespace.use(async (socket, next) => {
      try {
        const auth = socket.handshake.auth as Record<string, unknown> | undefined;
        const bearer = socket.handshake.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
        const token = (typeof auth?.token === 'string' && auth.token.trim()) || bearer || cookieToken(socket.handshake.headers.cookie);
        if (!token) throw new Error('Authentication required');
        const payload = await this.jwt.verifyAsync<{ sub?: string; sid?: string }>(token);
        if (!payload?.sub || !payload.sid) throw new Error('Invalid session');
        const [session, user] = await Promise.all([
          this.prisma.userSession.findUnique({ where: { userId: payload.sub } }),
          this.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, isActive: true } }),
        ]);
        if (!session || session.tokenId !== payload.sid || session.expiresAt <= new Date() || !user?.isActive) {
          throw new Error('Session expired or inactive');
        }
        socket.data.userId = user.id;
        socket.data.sessionId = payload.sid;
        next();
      } catch {
        next(new Error('Unauthorized'));
      }
    });
  }

  handleConnection(socket: Socket) {
    socket.data.joinedConversationIds = new Set<string>();
    socket.data.lastTypingAt = 0;
    const timer = setInterval(() => void this.revalidateSocket(socket), 30_000);
    timer.unref?.();
    socket.data.authTimer = timer;
  }

  async handleDisconnect(socket: Socket) {
    clearInterval(socket.data.authTimer);
    const conversations = [...(socket.data.joinedConversationIds as Set<string>)];
    for (const conversationId of conversations) {
      await this.emitPresenceIfChanged(conversationId, socket.data.userId, false);
    }
  }

  @SubscribeMessage('workspace:join')
  async joinWorkspace(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown) {
    const workspaceId = this.record(body).workspaceId;
    if (typeof workspaceId !== 'string' || !UUID.test(workspaceId)) throw new WsException('Invalid workspace');
    await this.assertSession(socket);
    const membership = await this.membership(socket.data.userId, workspaceId);
    if (!membership || !this.canView(membership)) throw new WsException('Workspace access denied');

    await this.leaveAllLivingRooms(socket);
    socket.data.workspaceId = workspaceId;
    socket.data.permissions = membership.role.permissions.map((permission: { code: string }) => permission.code);
    await socket.join(livingForumRoom(workspaceId));
    socket.emit('workspace:joined', { workspaceId });
    return { ok: true };
  }

  @SubscribeMessage('workspace:leave')
  async leaveWorkspace(@ConnectedSocket() socket: Socket) {
    await this.leaveAllLivingRooms(socket);
    socket.emit('workspace:left');
    return { ok: true };
  }

  @SubscribeMessage('chat:join')
  async joinConversation(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown) {
    await this.assertActiveWorkspace(socket);
    const conversationId = this.record(body).conversationId;
    if (typeof conversationId !== 'string' || !UUID.test(conversationId)) throw new WsException('Invalid conversation');
    const participants = await this.chat.getConversationParticipantIds(socket.data.workspaceId, conversationId, socket.data.userId);
    const room = livingConversationRoom(conversationId);
    await socket.join(room);
    (socket.data.joinedConversationIds as Set<string>).add(conversationId);
    const peers = await this.namespace.in(room).fetchSockets();
    socket.emit('chat:presence:snapshot', {
      conversationId,
      onlineUserIds: [...new Set(peers.map((peer) => peer.data.userId).filter((userId) => participants.includes(userId)))],
    });
    const alreadyOnline = peers.some((peer) => peer.id !== socket.id && peer.data.userId === socket.data.userId);
    if (!alreadyOnline) socket.to(room).emit('chat:presence', { conversationId, userId: socket.data.userId, online: true });
    return { ok: true };
  }

  @SubscribeMessage('chat:leave')
  async leaveConversation(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown) {
    const conversationId = this.record(body).conversationId;
    if (typeof conversationId !== 'string') return { ok: true };
    const room = livingConversationRoom(conversationId);
    if (socket.rooms.has(room)) {
      await socket.leave(room);
      (socket.data.joinedConversationIds as Set<string>).delete(conversationId);
      await this.emitPresenceIfChanged(conversationId, socket.data.userId, false);
    }
    return { ok: true };
  }

  @SubscribeMessage('chat:typing')
  async typing(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown) {
    await this.assertActiveWorkspace(socket);
    const record = this.record(body);
    if (typeof record.conversationId !== 'string' || !UUID.test(record.conversationId) || typeof record.isTyping !== 'boolean') {
      throw new WsException('Invalid typing event');
    }
    const conversationId = record.conversationId;
    if (!socket.rooms.has(livingConversationRoom(conversationId))) throw new WsException('Join the conversation first');
    const now = Date.now();
    if (record.isTyping && now - Number(socket.data.lastTypingAt) < MAX_TYPING_INTERVAL) return { ok: true, throttled: true };
    await this.chat.getConversationParticipantIds(socket.data.workspaceId, conversationId, socket.data.userId);
    socket.data.lastTypingAt = now;
    socket.to(livingConversationRoom(conversationId)).emit('chat:typing', {
      conversationId,
      userId: socket.data.userId,
      isTyping: record.isTyping,
    });
    return { ok: true };
  }

  private record(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new WsException('Invalid event payload');
    return value as Record<string, unknown>;
  }

  private canView(membership: any) {
    return membership.status === 'ACTIVE' && membership.workspace.status === 'ACTIVE' &&
      (membership.role.permissions.some((permission: { code: string }) => permission.code === 'workspace:view') ||
       membership.role.permissions.some((permission: { code: string }) => permission.code === '*'));
  }

  private async membership(userId: string, workspaceId: string) {
    return this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      include: { workspace: { select: { status: true } }, role: { include: { permissions: { select: { code: true } } } } },
    });
  }

  private async assertSession(socket: Socket) {
    const userId = socket.data.userId;
    const [session, user] = await Promise.all([
      this.prisma.userSession.findUnique({ where: { userId } }),
      this.prisma.user.findUnique({ where: { id: userId }, select: { isActive: true } }),
    ]);
    if (!session || session.tokenId !== socket.data.sessionId || session.expiresAt <= new Date() || !user?.isActive) {
      socket.disconnect(true);
      throw new WsException('Session expired');
    }
  }

  private async assertActiveWorkspace(socket: Socket) {
    await this.assertSession(socket);
    const workspaceId = socket.data.workspaceId;
    if (typeof workspaceId !== 'string') throw new WsException('Join a workspace first');
    const membership = await this.membership(socket.data.userId, workspaceId);
    if (!membership || !this.canView(membership)) {
      await this.leaveAllLivingRooms(socket);
      throw new WsException('Workspace access revoked');
    }
  }

  private async revalidateSocket(socket: Socket) {
    if (!socket.connected) return;
    try {
      await this.assertSession(socket);
      if (typeof socket.data.workspaceId === 'string') {
        const membership = await this.membership(socket.data.userId, socket.data.workspaceId);
        if (!membership || !this.canView(membership)) {
          socket.emit('workspace:revoked');
          await this.leaveAllLivingRooms(socket);
        }
      }
    } catch {
      socket.disconnect(true);
    }
  }

  private async leaveAllLivingRooms(socket: Socket) {
    const conversations = [...(socket.data.joinedConversationIds as Set<string>)];
    for (const conversationId of conversations) {
      await socket.leave(livingConversationRoom(conversationId));
      await this.emitPresenceIfChanged(conversationId, socket.data.userId, false);
    }
    socket.data.joinedConversationIds.clear();
    for (const room of socket.rooms) {
      if (room.startsWith('living:forum:')) await socket.leave(room);
    }
    socket.data.workspaceId = undefined;
    socket.data.permissions = [];
  }

  private async emitPresenceIfChanged(conversationId: string, userId: string, online: boolean) {
    const room = livingConversationRoom(conversationId);
    const peers = await this.namespace.in(room).fetchSockets();
    if (peers.some((peer) => peer.data.userId === userId)) return;
    this.namespace.to(room).emit('chat:presence', { conversationId, userId, online });
  }
}
