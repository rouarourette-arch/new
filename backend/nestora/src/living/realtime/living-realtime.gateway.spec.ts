import { LivingRealtimeGateway } from './living-realtime.gateway.js';
import { LivingRealtimePublisher, livingConversationRoom, livingForumRoom } from './living-realtime.publisher.js';
import { NotFoundException } from '@nestjs/common';

const workspaceA = '11111111-1111-4111-8111-111111111111';
const workspaceB = '22222222-2222-4222-8222-222222222222';
const conversationId = '33333333-3333-4333-8333-333333333333';

describe('LivingRealtimeGateway', () => {
  let gateway: LivingRealtimeGateway;
  let jwt: any;
  let prisma: any;
  let chat: any;
  let publisher: any;
  let namespace: any;

  const createSocket = (userId = 'user-a') => ({
    id: 'socket-a',
    connected: true,
    data: { userId, sessionId: 'session-a', workspaceId: workspaceA, joinedConversationIds: new Set<string>(), lastTypingAt: 0 },
    rooms: new Set<string>(['socket-a']),
    join: vi.fn(async (room: string) => { (socket.rooms as Set<string>).add(room); }),
    leave: vi.fn(async (room: string) => { (socket.rooms as Set<string>).delete(room); }),
    emit: vi.fn(),
    to: vi.fn(() => ({ emit: vi.fn() })),
    disconnect: vi.fn(),
    handshake: { auth: {}, headers: {} },
  } as any);

  let socket: any;

  beforeEach(() => {
    jwt = { verifyAsync: vi.fn().mockResolvedValue({ sub: 'user-a', sid: 'session-a' }) };
    prisma = {
      userSession: { findUnique: vi.fn().mockResolvedValue({ tokenId: 'session-a', expiresAt: new Date(Date.now() + 60_000) }) },
      user: { findUnique: vi.fn().mockResolvedValue({ id: 'user-a', isActive: true }) },
      membership: { findUnique: vi.fn() },
    };
    chat = { getConversationParticipantIds: vi.fn().mockResolvedValue(['user-a', 'user-b']) };
    publisher = { attach: vi.fn() };
    namespace = {
      use: vi.fn(),
      in: vi.fn(() => ({ fetchSockets: vi.fn().mockResolvedValue([{ id: 'socket-a', data: { userId: 'user-a' } }]) })),
      to: vi.fn(() => ({ emit: vi.fn() })),
    };
    gateway = new LivingRealtimeGateway(jwt, prisma, chat, publisher);
    gateway.afterInit(namespace);
    socket = createSocket();
  });

  it('attaches the HTTP publisher to the actual /living gateway namespace', () => {
    expect(publisher.attach).toHaveBeenCalledWith(namespace);
  });

  it('rejects unauthenticated sockets and accepts the existing Nestora session cookie', async () => {
    const middleware = namespace.use.mock.calls[0][0];
    let unauthenticatedError: Error | null = null;
    await middleware({ handshake: { auth: {}, headers: {} }, data: {} }, (error: Error | null) => { unauthenticatedError = error; });
    expect(unauthenticatedError?.message).toBe('Unauthorized');

    let authenticatedError: Error | null = null;
    const authenticatedSocket: any = { handshake: { auth: {}, headers: { cookie: 'nestora_session=valid-token' } }, data: {} };
    await middleware(authenticatedSocket, (error: Error | null) => { authenticatedError = error; });
    expect(authenticatedError).toBeFalsy();
    expect(jwt.verifyAsync).toHaveBeenCalledWith('valid-token');
    expect(authenticatedSocket.data).toMatchObject({ userId: 'user-a', sessionId: 'session-a' });
  });

  it('rejects another workspace room unless the authenticated user has active workspace:view permission', async () => {
    socket.rooms.add(livingForumRoom(workspaceA));
    prisma.membership.findUnique.mockResolvedValue(null);
    await expect(gateway.joinWorkspace(socket, { workspaceId: workspaceB })).rejects.toThrow('Workspace access denied');
    expect(prisma.membership.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId_workspaceId: { userId: 'user-a', workspaceId: workspaceB } },
    }));
    expect(socket.join).not.toHaveBeenCalled();

    prisma.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE', workspace: { status: 'ACTIVE' }, role: { permissions: [{ code: 'interventions:update' }] },
    });
    await expect(gateway.joinWorkspace(socket, { workspaceId: workspaceB })).rejects.toThrow('Workspace access denied');
    expect(socket.join).not.toHaveBeenCalled();

    prisma.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE', workspace: { status: 'ACTIVE' }, role: { permissions: [{ code: 'workspace:view' }] },
    });
    await gateway.joinWorkspace(socket, { workspaceId: workspaceB });
    expect(socket.join).toHaveBeenCalledWith(livingForumRoom(workspaceB));
    expect(socket.data.workspaceId).toBe(workspaceB);
    expect(socket.rooms.has(livingForumRoom(workspaceA))).toBe(false);
  });

  it('provides online presence only after a private conversation participant joins', async () => {
    prisma.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE', workspace: { status: 'ACTIVE' }, role: { permissions: [{ code: 'workspace:view' }] },
    });
    await gateway.joinConversation(socket, { conversationId });
    expect(chat.getConversationParticipantIds).toHaveBeenCalledWith(workspaceA, conversationId, 'user-a');
    expect(socket.join).toHaveBeenCalledWith(livingConversationRoom(conversationId));
    expect(socket.emit).toHaveBeenCalledWith('chat:presence:snapshot', {
      conversationId, onlineUserIds: ['user-a'],
    });
  });

  it('prevents nonparticipants from joining private conversations', async () => {
    prisma.userSession.findUnique.mockResolvedValue({ tokenId: 'session-a', expiresAt: new Date(Date.now() + 60_000) });
    prisma.user.findUnique.mockResolvedValue({ isActive: true });
    prisma.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE', workspace: { status: 'ACTIVE' }, role: { permissions: [{ code: 'workspace:view' }] },
    });
    chat.getConversationParticipantIds.mockRejectedValue(new NotFoundException());
    await expect(gateway.joinConversation(socket, { conversationId })).rejects.toThrow(NotFoundException);
    expect(socket.join).not.toHaveBeenCalled();
  });

  it('limits typing broadcasts to a joined, authorized conversation', async () => {
    prisma.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE', workspace: { status: 'ACTIVE' }, role: { permissions: [{ code: 'workspace:view' }] },
    });
    socket.rooms.add(livingConversationRoom(conversationId));
    const roomEmit = vi.fn();
    socket.to.mockReturnValue({ emit: roomEmit });
    await gateway.typing(socket, { conversationId, isTyping: true });
    expect(chat.getConversationParticipantIds).toHaveBeenCalledWith(workspaceA, conversationId, 'user-a');
    expect(roomEmit).toHaveBeenCalledWith('chat:typing', { conversationId, userId: 'user-a', isTyping: true });
    socket.rooms.delete(livingConversationRoom(conversationId));
    await expect(gateway.typing(socket, { conversationId, isTyping: true })).rejects.toThrow('Join the conversation first');
  });

  it('publishes forum and chat updates only to authorized room recipients', async () => {
    const server = { to: vi.fn(() => ({ emit: vi.fn() })) } as any;
    const participantSocket = { id: 'socket-a', data: { userId: 'user-a', sessionId: 'session-a' } };
    const sockets = [participantSocket];
    const publisherPrisma: any = {
      membership: { findMany: vi.fn().mockResolvedValue([{
        userId: 'user-a', status: 'ACTIVE', workspace: { status: 'ACTIVE' }, user: { isActive: true },
        role: { permissions: [{ code: 'workspace:view' }] },
      }]) },
      userSession: { findMany: vi.fn().mockResolvedValue([{ userId: 'user-a', tokenId: 'session-a' }]) },
      conversation: { findFirst: vi.fn().mockResolvedValue({ participants: [{ userId: 'user-a' }] }) },
    };
    const publisher = new LivingRealtimePublisher(publisherPrisma);
    publisher.attach(server);
    server.in = vi.fn(() => ({ fetchSockets: vi.fn().mockResolvedValue(sockets) }));
    await publisher.publishForum(workspaceA, 'forum:discussion:created', { discussion: { id: 'd1' } });
    await publisher.publishChatMessage(workspaceA, conversationId, { id: 'm1' });
    expect(server.in).toHaveBeenNthCalledWith(1, livingForumRoom(workspaceA));
    expect(server.in).toHaveBeenNthCalledWith(2, livingConversationRoom(conversationId));
    expect(server.to).toHaveBeenNthCalledWith(1, ['socket-a']);
    expect(server.to).toHaveBeenNthCalledWith(2, ['socket-a']);
  });
});
