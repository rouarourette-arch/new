import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from 'react';

import { storage } from '../services/storage';
import {
  authService,
  RegisterPayload,
  AuthUser,
  PasswordActionResult,
} from '../services/authService';
import { apiClient } from '../services/apiClient';
import { RequestSequence } from '../services/requestSequence';
import { invalidatePasswordSessionAfterSuccess } from '../services/passwordFlow';

// ======================================================
// TYPES
// ======================================================

interface AuthContextType {
  isAuthenticated: boolean;
  isInitializing: boolean;
  currentUser: AuthUser | null;
  sessionRestoreError: string | null;
  sessionExpiredReason: string | null;
  clearSessionExpiredReason: () => void;
  retrySessionRestore: () => Promise<AuthUser | null>;

  login: (
    email: string,
    pass: string,
  ) => Promise<{ success: boolean; user?: AuthUser; error?: string }>;

  logout: () => Promise<void>;

  register: (
    payload: RegisterPayload,
  ) => Promise<{
    success: boolean;
    error?: string;
  }>;

  resetPassword: (email: string) => Promise<PasswordActionResult>;
  resetAccountPassword: (token: string, password: string, confirmPassword: string) => Promise<PasswordActionResult>;
  changePassword: (currentPassword: string, newPassword: string, confirmPassword: string) => Promise<PasswordActionResult>;
}

const AuthContext = createContext<AuthContextType | undefined>(
  undefined,
);

const BROADCAST_CHANNEL_NAME = 'nestora_auth_sync';

type AuthSyncMessage =
  | { type: 'LOGIN'; user: AuthUser; workspaceId?: string | null }
  | { type: 'LOGOUT' }
  | { type: 'SESSION_INVALIDATED'; reason?: string };

// ======================================================
// PROVIDER
// ======================================================

export function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [sessionRestoreError, setSessionRestoreError] = useState<string | null>(null);
  const [sessionExpiredReason, setSessionExpiredReason] = useState<string | null>(null);

  const channelRef = useRef<BroadcastChannel | null>(null);
  const sessionRequest = useRef(new RequestSequence());

  const clearSessionExpiredReason = useCallback(() => {
    setSessionExpiredReason(null);
  }, []);

  // Post messages to other browser tabs
  const broadcast = useCallback((message: AuthSyncMessage) => {
    try {
      if (channelRef.current) {
        channelRef.current.postMessage(message);
      }
    } catch {
      // BroadcastChannel unavailable or restricted
    }
  }, []);

  // Local state cleanup helper
  const clearLocalSession = useCallback((reason?: string) => {
    sessionRequest.current.invalidate();
    setIsAuthenticated(false);
    setCurrentUser(null);
    setSessionRestoreError(null);
    setSessionExpiredReason(reason || null);

    storage.remove('active_workspace_id');

    apiClient.clearSession();
  }, []);

  // Handler when session is invalidated (e.g. 401 received or another tab replaced it)
  const handleSessionInvalidated = useCallback(
    (reason = 'Your session has expired or was replaced by a login on another device.') => {
      clearLocalSession(reason);
      broadcast({ type: 'SESSION_INVALIDATED', reason });
    },
    [clearLocalSession, broadcast],
  );

  // ====================================================
  // SESSION INITIALIZATION & VERIFICATION
  // ====================================================

  const verifySession = useCallback(async (): Promise<AuthUser | null> => {
    const requestId = sessionRequest.current.next();
    setSessionRestoreError(null);
    try {
      const user = await authService.getCurrentUser();
      if (!sessionRequest.current.isCurrent(requestId)) return null;
      if (user) {
        setCurrentUser(user);
        setIsAuthenticated(true);
        setSessionRestoreError(null);
        setSessionExpiredReason(null);
        return user;
      } else {
        clearLocalSession();
        return null;
      }
    } catch (error) {
      if (!sessionRequest.current.isCurrent(requestId)) return null;
      setSessionRestoreError(
        error instanceof Error
          ? error.message
          : 'Unable to verify your saved session. Check your connection and retry.',
      );
      return null;
    }
  }, [clearLocalSession]);

  useEffect(() => {
    let isMounted = true;

    const init = async () => {
      try {
        await verifySession();
      } finally {
        if (isMounted) {
          setIsInitializing(false);
        }
      }
    };

    init();

    return () => {
      isMounted = false;
    };
  }, [verifySession]);

  // ====================================================
  // MULTI-TAB SYNCHRONIZATION VIA BROADCASTCHANNEL
  // ====================================================

  useEffect(() => {
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        channelRef.current = channel;

        channel.onmessage = (event: MessageEvent<AuthSyncMessage>) => {
          const msg = event.data;
          if (!msg || typeof msg !== 'object') return;

          switch (msg.type) {
            case 'LOGIN':
              sessionRequest.current.invalidate();
              setCurrentUser(msg.user);
              setIsAuthenticated(true);
              setSessionRestoreError(null);
              setSessionExpiredReason(null);
              apiClient.setActiveWorkspaceId(msg.workspaceId ?? null);
              if (msg.workspaceId) {
                storage.set('active_workspace_id', msg.workspaceId);
              } else {
                storage.remove('active_workspace_id');
              }
              break;

            case 'LOGOUT':
              clearLocalSession();
              break;

            case 'SESSION_INVALIDATED':
              clearLocalSession(msg.reason);
              break;
          }
        };

        return () => {
          channel.close();
          channelRef.current = null;
        };
      } catch {
        // BroadcastChannel setup fallback
      }
    }
  }, [clearLocalSession]);

  // ====================================================
  // API CLIENT 401 INTERCEPTION
  // ====================================================

  useEffect(() => {
    const unsubscribe = apiClient.onUnauthorized((error) => {
      const message =
        error.message ||
        'Session expired or replaced. Please log in again.';
      handleSessionInvalidated(message);
    });

    return () => {
      unsubscribe();
    };
  }, [handleSessionInvalidated]);

  // ====================================================
  // DETECT SESSION REPLACEMENT ON WINDOW FOCUS & INTERVAL
  // ====================================================

  useEffect(() => {
    if (!isAuthenticated) return;

    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        void verifySession();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);

    // Periodic heartbeat to detect if another device logged in
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void verifySession();
      }
    }, 30000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
      clearInterval(interval);
    };
  }, [isAuthenticated, verifySession]);

  // ====================================================
  // LOGIN
  // ====================================================

  const login = async (
    email: string,
    pass: string,
  ): Promise<{ success: boolean; user?: AuthUser; error?: string }> => {
    const requestId = sessionRequest.current.next();
    setSessionRestoreError(null);
    const normalizedEmail = email?.trim();

    if (!normalizedEmail) {
      return {
        success: false,
        error: 'Please enter your email address.',
      };
    }

    if (!authService.validateEmail(normalizedEmail)) {
      return {
        success: false,
        error: 'Please enter a valid email address.',
      };
    }

    if (!pass) {
      return {
        success: false,
        error: 'Password is required.',
      };
    }

    const response = await authService.login({
      email: normalizedEmail,
      password: pass,
    });

    if (!sessionRequest.current.isCurrent(requestId)) {
      return { success: false, error: 'Sign-in was cancelled. Please try again.' };
    }

    if (!response.success || !response.user) {
      return {
        success: false,
        error: response.error || 'Authentication failed.',
      };
    }

    setCurrentUser(response.user);
    setIsAuthenticated(true);
    setSessionExpiredReason(null);


    const workspaceId: string | null = null;
    apiClient.setActiveWorkspaceId(null);
    storage.remove('active_workspace_id');

    // Notify other tabs about the successful login
    broadcast({
      type: 'LOGIN',
      user: response.user,
      workspaceId,
    });

    return { success: true, user: response.user };
  };

  // ====================================================
  // LOGOUT
  // ====================================================

  const logout = async (): Promise<void> => {
    const logoutRequest = authService.logout();
    clearLocalSession();
    broadcast({ type: 'LOGOUT' });
    await logoutRequest;
  };

  // ====================================================
  // REGISTER
  // ====================================================

  const register = async (
    payload: RegisterPayload,
  ): Promise<{
    success: boolean;
    error?: string;
  }> => {
    const requestId = sessionRequest.current.next();
    setSessionRestoreError(null);
    if (!payload.name?.trim()) {
      return {
        success: false,
        error: 'Full name is required.',
      };
    }

    if (
      !payload.email ||
      !authService.validateEmail(payload.email)
    ) {
      return {
        success: false,
        error: 'Please enter a valid email address.',
      };
    }

    const passwordValidation = authService.validatePassword(
      payload.password || '',
    );

    if (!passwordValidation.valid) {
      return {
        success: false,
        error:
          passwordValidation.message ||
          'Please enter a valid password.',
      };
    }

    const response = await authService.register(payload);

    if (!sessionRequest.current.isCurrent(requestId)) {
      return { success: false, error: 'Registration session was cancelled. Please try again.' };
    }

    if (!response.success || !response.user) {
      return {
        success: false,
        error: response.error || 'Registration failed.',
      };
    }

    setCurrentUser(response.user);
    setIsAuthenticated(true);
    setSessionExpiredReason(null);


    const workspaceId: string | null = null;
    apiClient.setActiveWorkspaceId(null);
    storage.remove('active_workspace_id');

    broadcast({
      type: 'LOGIN',
      user: response.user,
      workspaceId,
    });

    return {
      success: true,
    };
  };

  // ====================================================
  // PASSWORD RESET
  // ====================================================

  const resetPassword = async (
    email: string,
  ): Promise<PasswordActionResult> => {
    const normalizedEmail = email?.trim();

    if (
      !normalizedEmail ||
      !authService.validateEmail(normalizedEmail)
    ) {
      return {
        success: false,
        error: 'Please enter a valid email address.',
      };
    }

    return authService.requestPasswordReset(normalizedEmail);
  };

  const resetAccountPassword = async (
    token: string,
    password: string,
    confirmPassword: string,
  ): Promise<PasswordActionResult> => {
    const result = await authService.resetPasswordWithToken(token, password, confirmPassword);
    invalidatePasswordSessionAfterSuccess(result, clearLocalSession, (reason) => broadcast({ type: 'SESSION_INVALIDATED', reason }), 'reset');
    return result;
  };

  const changePassword = async (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string,
  ): Promise<PasswordActionResult> => {
    const result = await authService.changePassword(currentPassword, newPassword, confirmPassword);
    invalidatePasswordSessionAfterSuccess(result, clearLocalSession, (reason) => broadcast({ type: 'SESSION_INVALIDATED', reason }), 'change');
    return result;
  };

  // ====================================================
  // CONTEXT
  // ====================================================

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        isInitializing,
        currentUser,
        sessionRestoreError,
        sessionExpiredReason,
        clearSessionExpiredReason,
        retrySessionRestore: verifySession,
        login,
        logout,
        register,
        resetPassword,
        resetAccountPassword,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// ======================================================
// HOOK
// ======================================================

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      'useAuth must be used within an AuthProvider',
    );
  }

  return context;
}
