import { useEffect, useState } from 'react';
import { acquireLivingRealtime, type LivingRealtimeSocket } from '../services/livingRealtime';

export type LivingRealtimeState = 'connecting' | 'connected' | 'offline';

export function useLivingRealtime(workspaceId?: string | null, authenticated = false, identityId?: string | null) {
  const [socket, setSocket] = useState<LivingRealtimeSocket | null>(null);
  const [state, setState] = useState<LivingRealtimeState>('offline');
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [recoveryVersion, setRecoveryVersion] = useState(0);

  useEffect(() => {
    if (!workspaceId || !authenticated) {
      setSocket(null);
      setState('offline');
      setWorkspaceReady(false);
      return;
    }

    setState('connecting');
    const lease = acquireLivingRealtime(workspaceId);
    let hasConnected = false;
    const onConnect = () => {
      setState('connected');
      setWorkspaceReady(false);
      if (import.meta.env.DEV) console.debug('[living-realtime] connected', { socketId: lease.socket.id, userId: identityId, workspaceId });
      if (hasConnected) setRecoveryVersion((version) => version + 1);
      hasConnected = true;
    };
    const onDisconnect = () => { setState('connecting'); setWorkspaceReady(false); };
    const onError = () => { setState('offline'); setWorkspaceReady(false); };
    const onJoined = (payload: { workspaceId: string }) => {
      const ok = payload.workspaceId === workspaceId;
      setWorkspaceReady(ok);
      if (import.meta.env.DEV) console.debug('[living-realtime] workspace acknowledgement', { socketId: lease.socket.id, userId: identityId, workspaceId: payload.workspaceId, ok });
    };
    const onRevoked = () => { setState('offline'); setWorkspaceReady(false); };
    const onException = () => { setState('offline'); setWorkspaceReady(false); };
    lease.socket.on('connect', onConnect);
    lease.socket.on('disconnect', onDisconnect);
    lease.socket.on('connect_error', onError);
    lease.socket.on('workspace:joined', onJoined);
    lease.socket.on('workspace:revoked', onRevoked);
    lease.socket.on('exception', onException);
    setSocket(lease.socket);
    // Bind lifecycle listeners before opening the transport so the initial connect/join cannot race React effects.
    lease.connect();
    if (lease.socket.connected) {
      onConnect();
      if (lease.isWorkspaceReady()) setWorkspaceReady(true);
    }

    return () => {
      lease.socket.off('connect', onConnect);
      lease.socket.off('disconnect', onDisconnect);
      lease.socket.off('connect_error', onError);
      lease.socket.off('workspace:joined', onJoined);
      lease.socket.off('workspace:revoked', onRevoked);
      lease.socket.off('exception', onException);
      lease.release();
      setWorkspaceReady(false);
    };
  }, [workspaceId, authenticated, identityId]);

  return { socket, state, workspaceReady, recoveryVersion };
}
