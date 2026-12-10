
/**
 * Authentication Service
 * Connects the frontend to the NestJS authentication endpoints.
 */

import { apiClient, ApiError } from './apiClient';

// ======================================================
// TYPES
// ======================================================

export interface LoginCredentials {
  email: string;
  password?: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password?: string;
  confirmPassword?: string;
  onboardingJourney?: 'OWNER' | 'LIVING_MEMBER' | 'BUILDINGS_MEMBER' | 'PROVIDER';
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  phone?: string | null;
  emergencyContact?: { name?: string | null; relation?: string | null; phone?: string | null } | null;
  role?: string;
  isPlatformAdmin?: boolean;
  onboardingJourney?: 'OWNER' | 'LIVING_MEMBER' | 'BUILDINGS_MEMBER' | 'PROVIDER' | null;
}

export interface AuthSessionResponse {
  success: boolean;
  user?: AuthUser;
  error?: string;
}

export interface PasswordActionResult {
  success: boolean;
  message?: string;
  error?: string;
}

interface BackendUser {
  id: string;
  fullName?: string;
  name?: string;
  email: string;
  avatar?: string | null;
  phone?: string | null;
  emergencyContact?: AuthUser['emergencyContact'];
  role?: string;
  isPlatformAdmin?: boolean;
  platformAdmin?: boolean;
  onboardingJourney?: AuthUser['onboardingJourney'];
}

interface BackendAuthResponse {
  user?: BackendUser;
  accessToken?: string;
}

// ======================================================
// HELPERS
// ======================================================

function normalizeUser(user: BackendUser): AuthUser {
  return {
    id: user.id,
    name: user.fullName || user.name || '',
    email: user.email,
    avatarUrl: user.avatar ?? null,
    phone: user.phone ?? null,
    emergencyContact: user.emergencyContact ?? null,
    role: user.role,
    isPlatformAdmin: user.isPlatformAdmin === true || user.platformAdmin === true,
    onboardingJourney: user.onboardingJourney ?? null,
  };
}

function getErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof ApiError) {
    return error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
}

// ======================================================
// AUTH SERVICE
// ======================================================

export const authService = {
  validateEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  },

  validatePassword(
    password: string,
  ): { valid: boolean; message?: string } {
    if (!password) {
      return {
        valid: false,
        message: 'Password is required.',
      };
    }

    const byteLength = new TextEncoder().encode(password).length;

    if (password.length < 8) {
      return {
        valid: false,
        message: 'Password must be at least 8 characters long.',
      };
    }

    if (byteLength > 72) {
      return {
        valid: false,
        message: 'Password must not exceed 72 bytes.',
      };
    }

    if (!/[A-Z]/.test(password)) {
      return {
        valid: false,
        message: 'Password must contain at least one uppercase letter.',
      };
    }

    if (!/[a-z]/.test(password)) {
      return {
        valid: false,
        message: 'Password must contain at least one lowercase letter.',
      };
    }

    if (!/[0-9]/.test(password)) {
      return {
        valid: false,
        message: 'Password must contain at least one number.',
      };
    }

    return { valid: true };
  },

  // ====================================================
  // LOGIN
  // ====================================================

  async login(
    credentials: LoginCredentials,
  ): Promise<AuthSessionResponse> {
    const email = credentials.email?.trim().toLowerCase();
    const password = credentials.password;

    if (!email) {
      return {
        success: false,
        error: 'Email address is required.',
      };
    }

    if (!this.validateEmail(email)) {
      return {
        success: false,
        error: 'Please enter a valid email address.',
      };
    }

    if (!password) {
      return {
        success: false,
        error: 'Password is required.',
      };
    }

    try {
      const response = await apiClient.post<BackendAuthResponse>(
        '/auth/login',
        {
          email,
          password,
        },
      );

      if (!response?.user?.id || !response.user.email) {
        return {
          success: false,
          error: 'Invalid authentication response from server.',
        };
      }

      if (response.accessToken) {
        apiClient.setToken(response.accessToken);
      }

      // Normalize admin status from the verified backend response, and refresh
      // identity through /auth/me when that endpoint is reachable.
      let user = normalizeUser(response.user);
      try {
        const current = await this.getCurrentUser();
        if (!current) {
          return {
            success: false,
            error: 'The login session could not be verified. Please try again.',
          };
        }
        user = current;
      } catch {
        // A successful login response includes the backend's safe user fields;
        // retain it when /auth/me is temporarily unreachable.
      }

      return {
        success: true,
        user,
      };
    } catch (error: unknown) {
      return {
        success: false,
        error: getErrorMessage(error, 'Login failed.'),
      };
    }
  },

  // ====================================================
  // REGISTER
  // ====================================================

  async register(
    payload: RegisterPayload,
  ): Promise<AuthSessionResponse> {
    const name = payload.name?.trim();
    const email = payload.email?.trim().toLowerCase();
    const password = payload.password;

    if (!name) {
      return {
        success: false,
        error: 'Full name is required.',
      };
    }

    if (!email || !this.validateEmail(email)) {
      return {
        success: false,
        error: 'A valid email address is required.',
      };
    }

    const passwordValidation = this.validatePassword(password || '');

    if (!passwordValidation.valid) {
      return {
        success: false,
        error: passwordValidation.message,
      };
    }

    try {
      const requestBody: Record<string, unknown> = {
        fullName: name,
        email,
        password,
      };

      if (payload.confirmPassword !== undefined) {
        requestBody.confirmPassword = payload.confirmPassword;
      }
      if (payload.onboardingJourney !== undefined) {
        requestBody.onboardingJourney = payload.onboardingJourney;
      }

      const response = await apiClient.post<BackendAuthResponse>(
        '/auth/register',
        requestBody,
      );

      if (!response?.user?.id || !response.user.email) {
        return {
          success: false,
          error: 'Invalid registration response from server.',
        };
      }

      if (response.accessToken) {
        apiClient.setToken(response.accessToken);
      }

      return {
        success: true,
        user: normalizeUser(response.user),
      };
    } catch (error: unknown) {
      return {
        success: false,
        error: getErrorMessage(error, 'Registration failed.'),
      };
    }
  },

  // ====================================================
  // CURRENT USER
  // ====================================================

  async getCurrentUser(): Promise<AuthUser | null> {
    try {
      const response = await apiClient.get<{ user?: BackendUser }>(
        '/auth/me',
      );

      if (!response?.user?.id || !response.user.email) {
        throw new Error('Invalid current-user response from server.');
      }

      return normalizeUser(response.user);
    } catch (error: unknown) {
      if (error instanceof ApiError && error.statusCode === 401) {
        apiClient.clearSession();
        return null;
      }

      // Network/server errors are not proof that the session is invalid.
      throw error;
    }
  },

  // ====================================================
  // LOGOUT
  // ====================================================

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout');
    } catch (error: unknown) {
      // Local session cleanup must happen even if the server is unavailable.
      console.warn(
        'Logout API request failed:',
        getErrorMessage(error, 'Unknown logout error.'),
      );
    } finally {
      apiClient.clearSession();
    }
  },

  // ====================================================
  // PASSWORD RESET
  // ====================================================

  async requestPasswordReset(
    email: string,
  ): Promise<PasswordActionResult> {
    const normalizedEmail = email?.trim().toLowerCase();
    if (!normalizedEmail || normalizedEmail.length > 255 || !this.validateEmail(normalizedEmail)) {
      return { success: false, error: 'Enter a valid email address of 255 characters or fewer.' };
    }
    try {
      await apiClient.post<{ message: string }>('/auth/forgot-password', { email: normalizedEmail });
      return {
        success: true,
        message: 'If an account matches that email, password reset instructions may arrive shortly. This message is the same whether or not an account exists.',
      };
    } catch (error: unknown) {
      return { success: false, error: getErrorMessage(error, 'Password recovery could not be requested. Check your connection and try again.') };
    }
  },

  async resetPasswordWithToken(token: string, password: string, confirmPassword: string): Promise<PasswordActionResult> {
    if (!token?.trim()) return { success: false, error: 'This reset link is missing its token. Request a new reset link.' };
    const passwordValidation = this.validatePassword(password);
    if (!passwordValidation.valid) return { success: false, error: passwordValidation.message };
    if (password !== confirmPassword) return { success: false, error: 'Passwords do not match.' };
    try {
      const response = await apiClient.post<{ message: string }>('/auth/reset-password', {
        token,
        password,
        confirmPassword,
      });
      if (!response?.message) return { success: false, error: 'The backend did not confirm the password reset.' };
      return { success: true, message: response.message };
    } catch (error: unknown) {
      const message = getErrorMessage(error, 'Password could not be reset. Try again or request a new link.');
      return {
        success: false,
        error: /invalid or expired|reset token/i.test(message)
          ? 'This reset link is invalid, expired, or has already been used. Request a new reset link.'
          : message,
      };
    }
  },

  async validatePasswordResetToken(token: string): Promise<{ valid: boolean }> {
    if (!token?.trim()) return { valid: false };
    try {
      const response = await apiClient.post<{ valid: boolean }>('/auth/reset-password/validate', { token });
      if (typeof response?.valid !== 'boolean') throw new Error('The server returned an invalid token validation response.');
      return { valid: response.valid };
    } catch {
      throw new Error('The password reset link could not be verified. Check your connection and try again.');
    }
  },

  async getDevelopmentPasswordResetLink(email: string): Promise<string | null> {
    try {
      const response = await apiClient.get<{ url?: unknown }>('/auth/dev/password-reset-link', {
        params: { email: email.trim().toLowerCase() },
      });
      return typeof response?.url === 'string' ? response.url : null;
    } catch {
      return null;
    }
  },

  async changePassword(currentPassword: string, newPassword: string, confirmPassword: string): Promise<PasswordActionResult> {
    if (!currentPassword) return { success: false, error: 'Enter your current password.' };
    const passwordValidation = this.validatePassword(newPassword);
    if (!passwordValidation.valid) return { success: false, error: passwordValidation.message };
    if (newPassword !== confirmPassword) return { success: false, error: 'Passwords do not match.' };
    if (currentPassword === newPassword) return { success: false, error: 'Choose a new password different from your current password.' };
    try {
      const response = await apiClient.patch<{ message: string }>('/auth/change-password', {
        currentPassword,
        newPassword,
        confirmPassword,
      });
      if (!response?.message) return { success: false, error: 'The backend did not confirm the password change.' };
      return { success: true, message: response.message };
    } catch (error: unknown) {
      return { success: false, error: getErrorMessage(error, 'Password could not be changed. Check your connection and try again.') };
    }
  },
};
