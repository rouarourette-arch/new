import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from 'socket.io';
import { io as createClient, type Socket } from 'socket.io-client';
import { LivingRealtimeGateway } from './living-realtime.gateway.js';
import { LivingRealtimePublisher, livingConversationRoom } from './living-realtime.publisher.js';

const workspaceA = '11111111-1111-4111-8111-111111111111';
const workspaceB = '22222222-2222-4222-8222-222222222222';
const conversationId = '33333333-3333-4333-8333-333333333333';

function waitForEvent<T>(socket: Socket, event: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), 3000);
    socket.once(event, (payload: T) => { clearTimeout(timeout); resolve(payload); });
  });
}

function emitAndAck(socket: Socket, event: string, payload: unknown) {
  return new Promise<void>((resolve, reject) => {
    socket.emit(event, payload, (result: { ok?: boolean; error?: string }) => {
      if (result?.ok) resolve(); else reject(new Error(result?.error || `${event} rejected`));
    });
  });
}

describe('Living realtime delivery over Socket.IO', () => {
  let httpServer: ReturnType<typeof createServer>;
  let socketServer: Server;
  let clients: Socket[];
  let publisher: LivingRealtimePublisher;

  beforeEach(async () => {
    clients = [];
    httpServer = createServer();
    socketServer = new Server(httpServer, { cors: { origin: '*' } });
    const namespace = socketServer.of('/living');
    const jwt = { verifyAsync: vi.fn(async (token: string) => ({ sub: token, sid: `session-${token}` })) } as any;
    const prisma: any = {
      userSession: {
        findUnique: vi.fn(async ({ where }: any) => ({ userId: where.userId, tokenId: `session-${where.userId}`, expiresAt: new Date(Date.now() + 60_000) })),
        findMany: vi.fn(async ({ where }: any) => where.userId.in.map((userId: string) => ({ userId, tokenId: `session-${userId}`, expiresAt: new Date(Date.now() + 60_000) }))),
      },
      user: { findUnique: vi.fn(async ({ where }: any) => ({ id: where.id, isActive: true })) },
      membership: {
        findUnique: vi.fn(async ({ where }: any) => ({
          userId: where.userId_workspaceId.userId,
          status: 'ACTIVE',
          workspace: { status: 'ACTIVE' },
          role: { permissions: [{ code: 'workspace:view' }] },
        })),
        findMany: vi.fn(async ({ where }: any) => where.userId.in
          .filter((userId: string) => where.workspaceId === workspaceA ? userId === 'user-a' || userId === 'user-b' : userId === 'user-c')
          .map((userId: string) => ({ userId, status: 'ACTIVE', workspace: { status: 'ACTIVE' }, user: { isActive: true }, role: { permissions: [{ code: 'workspace:view' }] } }))),
      },
      conversation: {
        findFirst: vi.fn(async () => ({ participants: [{ userId: 'user-a' }, { userId: 'user-b' }] })),
      },
    };
    const chat = {
      getConversationParticipantIds: vi.fn(async (_workspaceId: string, _conversationId: string, userId: string) => {
        if (userId !== 'user-a' && userId !== 'user-b') throw new Error('Not a participant');
        return ['user-a', 'user-b'];
      }),
    };
    publisher = new LivingRealtimePublisher(prisma);
    const gateway = new LivingRealtimeGateway(jwt, prisma, chat as any, publisher);
    gateway.afterInit(namespace);

    namespace.on('connection', (socket) => {
      gateway.handleConnection(socket);
      socket.on('workspace:join', async (payload, ack) => {
        try { await gateway.joinWorkspace(socket, payload); ack?.({ ok: true }); }
        catch (error) { ack?.({ error: (error as Error).message }); }
      });
      socket.on('workspace:leave', async (_payload, ack) => {
        await gateway.leaveWorkspace(socket);
        ack?.({ ok: true });
      });
      socket.on('chat:join', async (payload, ack) => {
        try { await gateway.joinConversation(socket, payload); ack?.({ ok: true }); }
        catch (error) { ack?.({ error: (error as Error).message }); }
      });
      socket.on('chat:leave', async (payload, ack) => {
        await gateway.leaveConversation(socket, payload);
        ack?.({ ok: true });
      });
      socket.on('chat:typing', async (payload, ack) => {
        try { await gateway.typing(socket, payload); ack?.({ ok: true }); }
        catch (error) { ack?.({ error: (error as Error).message }); }
      });
    });

    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  });

  afterEach(async () => {
    for (const client of clients) client.disconnect();
    await new Promise<void>((resolve) => socketServer.close(() => resolve()));
  });

  async function connect(userId: string) {
    const address = httpServer.address() as AddressInfo;
    const client = createClient(`http://127.0.0.1:${address.port}/living`, {
      auth: { token: userId }, forceNew: true, reconnection: false,
    });
    clients.push(client);
    await waitForEvent(client, 'connect');
    return client;
  }

  it('delivers persisted chat and forum application events to authorized clients and isolates other workspaces', async () => {
    const clientA = await connect('user-a');
    const clientB = await connect('user-b');
    const clientC = await connect('user-c');
    await Promise.all([
      emitAndAck(clientA, 'workspace:join', { workspaceId: workspaceA }),
      emitAndAck(clientB, 'workspace:join', { workspaceId: workspaceA }),
      emitAndAck(clientC, 'workspace:join', { workspaceId: workspaceB }),
    ]);
    await Promise.all([
      emitAndAck(clientA, 'chat:join', { conversationId }),
      emitAndAck(clientB, 'chat:join', { conversationId }),
    ]);
    await expect(emitAndAck(clientC, 'chat:join', { conversationId })).rejects.toThrow();

    const chatEvent = waitForEvent<any>(clientB, 'chat:message:new');
    const persistedMessage = {
      id: 'message-persisted-1', conversationId, senderId: 'user-a',
      content: 'persisted before emit', createdAt: new Date().toISOString(),
    };
    await publisher.publishChatMessage(workspaceA, conversationId, persistedMessage);
    await expect(chatEvent).resolves.toMatchObject({ workspaceId: workspaceA, conversationId, message: persistedMessage });

    const forumEvent = waitForEvent<any>(clientB, 'forum:discussion:created');
    await publisher.publishForum(workspaceA, 'forum:discussion:created', { discussion: { id: 'thread-persisted-1' } });
    await expect(forumEvent).resolves.toMatchObject({ workspaceId: workspaceA, discussion: { id: 'thread-persisted-1' } });

    const replyEvent = waitForEvent<any>(clientA, 'forum:reply:created');
    await publisher.publishForum(workspaceA, 'forum:reply:created', { discussionId: 'thread-persisted-1', comment: { id: 'reply-persisted-1' } });
    await expect(replyEvent).resolves.toMatchObject({ workspaceId: workspaceA, discussionId: 'thread-persisted-1', comment: { id: 'reply-persisted-1' } });

    const workspaceIsolatedListener = vi.fn();
    clientC.on('forum:discussion:created', workspaceIsolatedListener);
    await publisher.publishForum(workspaceA, 'forum:discussion:created', { discussion: { id: 'thread-persisted-2' } });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(workspaceIsolatedListener).not.toHaveBeenCalled();
    expect(socketServer.of('/living').adapter.rooms.has(livingConversationRoom(conversationId))).toBe(true);

    clientB.disconnect();
    const reconnected = waitForEvent(clientB, 'connect');
    clientB.connect();
    await reconnected;
    await emitAndAck(clientB, 'workspace:join', { workspaceId: workspaceA });
    await emitAndAck(clientB, 'chat:join', { conversationId });
    const recoveredRoomEvent = waitForEvent<any>(clientB, 'chat:message:new');
    await publisher.publishChatMessage(workspaceA, conversationId, { ...persistedMessage, id: 'message-after-reconnect' });
    await expect(recoveredRoomEvent).resolves.toMatchObject({ message: { id: 'message-after-reconnect' } });
  });
});
