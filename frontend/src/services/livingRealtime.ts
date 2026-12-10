import { io, type Socket } from 'socket.io-client';
import { apiClient } from './apiClient';
import type { DiscussionTopic, DiscussionComment } from '../types';

type ServerEvents = {
  exception: (payload: { message?: string }) => void;
  'workspace:joined': (payload: { workspaceId: string }) => void;
  'workspace:revoked': () => void;
  'chat:message:new': (payload: { workspaceId: string; conversationId: string; message: unknown }) => void;
  'chat:presence:snapshot': (payload: { conversationId: string; onlineUserIds: string[] }) => void;
  'chat:presence': (payload: { conversationId: string; userId: string; online: boolean }) => void;
  'chat:typing': (payload: { conversationId: string; userId: string; isTyping: boolean }) => void;
  'chat:read': (payload: { conversationId: string; userId: string }) => void;
  'forum:discussion:created': (payload: { workspaceId: string; discussion: DiscussionTopic }) => void;
  'forum:discussion:updated': (payload: { workspaceId: string; discussion: DiscussionTopic }) => void;
  'forum:discussion:deleted': (payload: { workspaceId: string; discussionId: string }) => void;
  'forum:reply:created': (payload: { workspaceId: string; discussionId: string; comment: DiscussionComment }) => void;
  'forum:reply:deleted': (payload: { workspaceId: string; discussionId: string; commentId: string }) => void;
};

type ClientEvents = {
  'workspace:join': (payload: { workspaceId: string }, acknowledgement?: (result: { ok?: boolean } | Error) => void) => void;
  'workspace:leave': (payload?: Record<string, never>, acknowledgement?: (result: { ok?: boolean } | Error) => void) => void;
  'chat:join': (payload: { conversationId: string }, acknowledgement?: (result: { ok?: boolean } | Error) => void) => void;
  'chat:leave': (payload: { conversationId: string }) => void;
  'chat:typing': (payload: { conversationId: string; isTyping: boolean }) => void;
};

export type LivingRealtimeSocket = Socket<ServerEvents, ClientEvents>;

export function bindLivingRealtimeEvents(
  socket: LivingRealtimeSocket,
  listeners: Record<string, (...args: any[]) => void>,
) {
  const entries = Object.entries(listeners);
  entries.forEach(([event, listener]) => socket.on(event as keyof ServerEvents, listener as never));
  return () => entries.forEach(([event, listener]) => socket.off(event as keyof ServerEvents, listener as never));
}

let sharedSocket: LivingRealtimeSocket | null = null;
let activeWorkspaceId: string | null = null;
let consumers = 0;
let workspaceReady = false;

function socketOrigin() {
  const apiUrl = import.meta.env.VITE_API_URL || '/api';
  try { return new URL(apiUrl, window.location.origin).origin; }
  catch { return window.location.origin; }
}

export function acquireLivingRealtime(workspaceId: string): { socket: LivingRealtimeSocket; isWorkspaceReady: () => boolean; connect: () => void; release: () => void } {
  if (typeof window === 'undefined') throw new Error('Realtime transport requires a browser');

  if (sharedSocket && activeWorkspaceId !== workspaceId) {
    const previousWorkspaceId = activeWorkspaceId;
    workspaceReady = false;
    activeWorkspaceId = workspaceId;
    if (sharedSocket.connected) {
      sharedSocket.emit('workspace:leave', {}, () => {
        if (activeWorkspaceId !== workspaceId || !sharedSocket?.connected) return;
        sharedSocket.emit('workspace:join', { workspaceId }, (result: { ok?: boolean } | Error) => {
          workspaceReady = !(result instanceof Error) && result?.ok === true && activeWorkspaceId === workspaceId;
          if (import.meta.env.DEV) console.debug('[living-realtime] workspace acknowledgement', { socketId: sharedSocket?.id, workspaceId, ok: workspaceReady });
        });
      });
    }
    if (import.meta.env.DEV) console.debug('[living-realtime] workspace switch', { from: previousWorkspaceId, to: workspaceId });
  }

  if (!sharedSocket) {
    activeWorkspaceId = workspaceId;
    const token = apiClient.getToken();
    sharedSocket = io(`${socketOrigin()}/living`, {
      path: '/socket.io',
      autoConnect: false,
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      auth: token ? { token } : {},
    });
    const socket = sharedSocket;
    const joinWorkspace = () => {
      workspaceReady = false;
      const latestToken = apiClient.getToken();
      socket.auth = latestToken ? { token: latestToken } : {};
      const targetWorkspaceId = activeWorkspaceId;
      if (!targetWorkspaceId) return;
      socket.emit('workspace:join', { workspaceId: targetWorkspaceId }, (result: { ok?: boolean } | Error) => {
        workspaceReady = !(result instanceof Error) && result?.ok === true && activeWorkspaceId === targetWorkspaceId;
        if (import.meta.env.DEV) console.debug('[living-realtime] workspace acknowledgement', { socketId: socket.id, workspaceId: targetWorkspaceId, ok: workspaceReady });
      });
    };
    socket.on('connect', joinWorkspace);
    socket.on('workspace:joined', (payload) => { workspaceReady = payload.workspaceId === activeWorkspaceId; });
    socket.on('workspace:revoked', () => { workspaceReady = false; });
    socket.on('exception', () => { workspaceReady = false; });
    socket.io.on('reconnect_attempt', () => {
      const latestToken = apiClient.getToken();
      socket.auth = latestToken ? { token: latestToken } : {};
    });
  }

  consumers += 1;

  const socket = sharedSocket;
  let released = false;
  return {
    socket,
    isWorkspaceReady: () => workspaceReady && activeWorkspaceId === workspaceId,
    connect: () => { if (!socket.connected) socket.connect(); },
    release: () => {
      if (released) return;
      released = true;
      if (sharedSocket !== socket) return;
      consumers = Math.max(0, consumers - 1);
      if (consumers === 0) {
        socket.emit('workspace:leave', {}, () => {});
        socket.disconnect();
        sharedSocket = null;
        activeWorkspaceId = null;
        workspaceReady = false;
      }
    },
  };
}
