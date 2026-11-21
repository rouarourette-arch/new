import React, { createContext, useContext, useState, useEffect } from 'react';
import { storage } from '../services/storage';
import { authService, RegisterPayload } from '../services/authService';
import { apiClient } from '../services/apiClient';

interface AuthContextType {
  isAuthenticated: boolean;
  isDemoAuth: boolean;
  currentUser: any | null;
  login: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  register: (payload: RegisterPayload) => Promise<{ success: boolean; error?: string; workspace?: any }>;
  resetPassword: (email: string) => Promise<{ success: boolean; message?: string; error?: string }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return !!apiClient.getToken() || storage.get<boolean>('auth_session_active', false);
  });
  const [currentUser, setCurrentUser] = useState<any | null>(null);

  // Validate active session against backend on mount
  useEffect(() => {
    let isMounted = true;
    async function checkSession() {
      try {
        const user = await authService.getCurrentUser();
        if (isMounted) {
          if (user) {
            setIsAuthenticated(true);
            setCurrentUser(user);
            storage.set('auth_session_active', true);
          } else if (!apiClient.getToken()) {
            setIsAuthenticated(false);
            storage.set('auth_session_active', false);
          }
        }
      } catch {
        if (isMounted && !apiClient.getToken()) {
          setIsAuthenticated(false);
          storage.set('auth_session_active', false);
        }
      }
    }
    checkSession();
    return () => {
      isMounted = false;
    };
  }, []);

  const login = async (email: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    if (!email || !email.trim()) {
      return { success: false, error: 'Please enter your email address.' };
    }
    if (!authService.validateEmail(email)) {
      return { success: false, error: 'Please enter a valid email format (e.g. name@domain.com).' };
    }
    if (!pass || pass.trim().length < 6) {
      return { success: false, error: 'Password must be at least 6 characters long.' };
    }

    const res = await authService.login({ email, password: pass });
    if (res.success && res.user) {
      setIsAuthenticated(true);
      setCurrentUser(res.user);
      storage.set('auth_session_active', true);
      return { success: true };
    }
    return { success: false, error: res.error || 'Authentication failed.' };
  };

  const logout = async () => {
    setIsAuthenticated(false);
    setCurrentUser(null);
    storage.set('auth_session_active', false);
    storage.remove('workspaces');
    storage.remove('active_workspace_id');
    storage.remove('current_user');
    await authService.logout();
  };

  const register = async (payload: RegisterPayload): Promise<{ success: boolean; error?: string; workspace?: any }> => {
    if (!payload.name || !payload.name.trim()) {
      return { success: false, error: 'Full name is required.' };
    }
    if (!payload.email || !authService.validateEmail(payload.email)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }
    if (!payload.password || payload.password.trim().length < 6) {
      return { success: false, error: 'Password must be at least 6 characters long.' };
    }
    if (!payload.workspaceName || !payload.workspaceName.trim()) {
      return { success: false, error: 'Workspace or residence name is required.' };
    }

    const res = await authService.register(payload);
    if (res.success && res.user) {
      setIsAuthenticated(true);
      setCurrentUser(res.user);
      storage.set('auth_session_active', true);
      return { success: true, workspace: res.workspace };
    }
    return { success: false, error: res.error || 'Registration failed.' };
  };

  const resetPassword = async (email: string): Promise<{ success: boolean; message?: string; error?: string }> => {
    if (!email || !authService.validateEmail(email)) {
      return { success: false, error: 'Please enter a valid registered email address.' };
    }
    const res = await authService.requestPasswordReset(email);
    return res;
  };

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        isDemoAuth: false,
        currentUser,
        login,
        logout,
        register,
        resetPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
