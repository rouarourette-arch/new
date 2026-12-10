import { acquireLivingRealtime, bindLivingRealtimeEvents } from './livingRealtime';
import { livingService } from './livingService';
import { apiClient } from './apiClient';

const { ioMock } = vi.hoisted(() => ({ ioMock: vi.fn() }));
vi.mock('socket.io-client', () => ({ io: ioMock }));

function fakeSocket() {
  const handlers = new Map<string, Set<(...args: any[]) => void>>();
  const managerHandlers = new Map<string, Set<(...args: any[]) => void>>();
  const socket: any = {
    connected: false,
    auth: {},
    io: { on: (event: string, listener: (...args: any[]) => void) => {
      const values = managerHandlers.get(event) ?? new Set(); values.add(listener); managerHandlers.set(event, values);
    } },
    on: vi.fn((event: string, listener: (...args: any[]) => void) => {
      const values = handlers.get(event) ?? new Set(); values.add(listener); handlers.set(event, values); return socket;
    }),
    off: vi.fn((event: string, listener: (...args: any[]) => void) => {
      handlers.get(event)?.delete(listener); return socket;
    }),
    emit: vi.fn((event: string, _payload?: unknown, acknowledgement?: (result: { ok: boolean }) => void) => {
      if (event === 'workspace:join') acknowledgement?.({ ok: true });
      if (event === 'workspace:leave') acknowledgement?.({ ok: true });
    }),
    connect: vi.fn(() => { socket.connected = true; handlers.get('connect')?.forEach((listener) => listener()); }),
    disconnect: vi.fn(() => { socket.connected = false; }),
    fire: (event: string, payload?: unknown) => handlers.get(event)?.forEach((listener) => listener(payload)),
    fireManager: (event: string) => managerHandlers.get(event)?.forEach((listener) => listener()),
    listenerCount: (event: string) => handlers.get(event)?.size ?? 0,
  };
  return socket;
}

describe('Living Socket.IO client', () => {
  const workspaceA = '11111111-1111-4111-8111-111111111111';
  const workspaceB = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    ioMock.mockReset();
    vi.stubGlobal('window', { location: { origin: 'http://localhost:5173' } });
    apiClient.setToken('session-token');
  });

  afterEach(() => { apiClient.setToken(null); vi.unstubAllGlobals(); });

  it('shares one authenticated socket, rejoins after reconnect, and releases it after the final consumer', () => {
    const socket = fakeSocket();
    ioMock.mockReturnValue(socket);
    const first = acquireLivingRealtime(workspaceA);
    const second = acquireLivingRealtime(workspaceA);

    expect(first.socket).toBe(second.socket);
    expect(ioMock).toHaveBeenCalledTimes(1);
    expect(ioMock).toHaveBeenCalledWith(expect.stringMatching(/\/living$/), expect.objectContaining({
      path: '/socket.io', withCredentials: true, auth: { token: 'session-token' }, reconnection: true,
    }));
    first.connect();
    expect(socket.emit).toHaveBeenCalledWith('workspace:join', { workspaceId: workspaceA }, expect.any(Function));

    socket.fireManager('reconnect_attempt');
    socket.connected = false;
    first.connect();
    expect(socket.emit).toHaveBeenLastCalledWith('workspace:join', { workspaceId: workspaceA }, expect.any(Function));

    first.release();
    expect(socket.disconnect).not.toHaveBeenCalled();
    second.release();
    expect(socket.emit).toHaveBeenLastCalledWith('workspace:leave', {}, expect.any(Function));
    expect(socket.disconnect).toHaveBeenCalledTimes(1);
  });

  it('switches workspaces on the shared socket without retaining old-room subscriptions', () => {
    const oldSocket = fakeSocket();
    const newSocket = fakeSocket();
    ioMock.mockReturnValueOnce(oldSocket);
    const oldLease = acquireLivingRealtime(workspaceA);
    oldLease.connect();
    const newLease = acquireLivingRealtime(workspaceB);
    expect(newLease.socket).toBe(oldLease.socket);
    expect(oldSocket.emit).toHaveBeenCalledWith('workspace:leave', {}, expect.any(Function));
    oldSocket.emit.mock.calls.find(([event]: [string, ...unknown[]]) => event === 'workspace:leave')?.[2]();
    expect(oldSocket.emit).toHaveBeenCalledWith('workspace:join', { workspaceId: workspaceB }, expect.any(Function));
    oldLease.release();
    newLease.release();
  });

  it('removes each module event listener on cleanup', () => {
    const socket: any = fakeSocket();
    const onMessage = vi.fn();
    const onReply = vi.fn();
    const cleanup = bindLivingRealtimeEvents(socket, {
      'chat:message:new': onMessage,
      'forum:reply:created': onReply,
    });
    expect(socket.listenerCount('chat:message:new')).toBe(1);
    expect(socket.listenerCount('forum:reply:created')).toBe(1);
    cleanup();
    expect(socket.listenerCount('chat:message:new')).toBe(0);
    expect(socket.listenerCount('forum:reply:created')).toBe(0);
  });

  it('keeps REST chat message delivery available when no socket connection exists', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      message: { id: 'message-1', conversationId: 'conversation-1', senderId: 'user-1', content: 'still sent', createdAt: '2026-12-06T10:00:00Z' },
    });
    const message = await livingService.sendChatMessage(workspaceA, 'conversation-1', 'still sent');
    expect(message.id).toBe('message-1');
    expect(postSpy).toHaveBeenCalledWith('/households/11111111-1111-4111-8111-111111111111/chat/conversations/conversation-1/messages', { content: 'still sent' });
    postSpy.mockRestore();
  });
});
