import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../contexts/AuthContext';
import { ChangePasswordPage } from '../pages/shared-core/ChangePasswordPage';
import { PasswordResetPage } from '../pages/shared-core/PasswordResetPage';
import { PasswordResetLandingPage } from '../pages/shared-core/PasswordResetLandingPage';
import { ApiError, apiClient } from '../services/apiClient';
import { authService } from '../services/authService';
import { invalidatePasswordSessionAfterSuccess, PasswordSubmissionLock } from '../services/passwordFlow';

afterEach(() => {
  vi.restoreAllMocks();
  apiClient.clearSession();
});

function renderPage(element: React.ReactNode, path: string): string {
  return renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><AuthProvider>{element}</AuthProvider></MemoryRouter>);
}

describe('password recovery API contracts', () => {
  it('sends normalized email and returns generic success without exposing account existence', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ message: 'A specific backend message is ignored.' });
    const result = await authService.requestPasswordReset(' MEMBER@EXAMPLE.COM ');
    expect(post).toHaveBeenCalledWith('/auth/forgot-password', { email: 'member@example.com' });
    expect(result.success).toBe(true);
    expect(result.message).toContain('same whether or not an account exists');
    expect(result.message).not.toContain('member@example.com');
  });

  it('shows a failure when forgot-password API is unavailable and validates email locally', async () => {
    const post = vi.spyOn(apiClient, 'post').mockRejectedValueOnce(new ApiError('Service unavailable', 503));
    await expect(authService.requestPasswordReset('member@example.com')).resolves.toMatchObject({ success: false, error: 'Service unavailable' });
    await expect(authService.requestPasswordReset('invalid')).resolves.toMatchObject({ success: false, error: expect.stringContaining('valid email') });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('submits the verified reset DTO and does not authenticate after confirmation', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ message: 'Password has been reset successfully.' });
    await expect(authService.resetPasswordWithToken('raw-reset-token', 'StrongPass123', 'StrongPass123')).resolves.toMatchObject({ success: true });
    expect(post).toHaveBeenCalledWith('/auth/reset-password', { token: 'raw-reset-token', password: 'StrongPass123', confirmPassword: 'StrongPass123' });
    expect(apiClient.getToken()).toBeNull();
  });

  it('validates a reset token without consuming it or exposing the raw token', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ valid: true });
    await expect(authService.validatePasswordResetToken('raw-reset-token')).resolves.toEqual({ valid: true });
    expect(post).toHaveBeenCalledWith('/auth/reset-password/validate', { token: 'raw-reset-token' });
    expect(apiClient.getToken()).toBeNull();
  });

  it('retrieves a development reset link through the separate development-only endpoint', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ url: 'http://localhost:3001/mail/local-token' });
    await expect(authService.getDevelopmentPasswordResetLink(' MEMBER@EXAMPLE.COM ')).resolves.toBe('http://localhost:3001/mail/local-token');
    expect(get).toHaveBeenCalledWith('/auth/dev/password-reset-link', { params: { email: 'member@example.com' } });
  });

  it('handles missing, invalid, expired, used tokens and frontend password validation', async () => {
    const post = vi.spyOn(apiClient, 'post')
      .mockRejectedValueOnce(new ApiError('Invalid or expired password reset token', 400))
      .mockRejectedValueOnce(new ApiError('Invalid or expired password reset token', 400))
      .mockRejectedValueOnce(new ApiError('Invalid or expired password reset token', 400));
    await expect(authService.resetPasswordWithToken('', 'StrongPass123', 'StrongPass123')).resolves.toMatchObject({ success: false, error: expect.stringContaining('missing') });
    await expect(authService.resetPasswordWithToken('bad-token', 'StrongPass123', 'StrongPass123')).resolves.toMatchObject({ success: false, error: expect.stringContaining('invalid, expired, or has already been used') });
    await expect(authService.resetPasswordWithToken('expired-token', 'StrongPass123', 'StrongPass123')).resolves.toMatchObject({ success: false, error: expect.stringContaining('invalid, expired, or has already been used') });
    await expect(authService.resetPasswordWithToken('used-token', 'StrongPass123', 'StrongPass123')).resolves.toMatchObject({ success: false, error: expect.stringContaining('invalid, expired, or has already been used') });
    await expect(authService.resetPasswordWithToken('token', 'StrongPass123', 'DifferentPass123')).resolves.toMatchObject({ success: false, error: 'Passwords do not match.' });
    await expect(authService.resetPasswordWithToken('token', 'Ä'.repeat(40), 'Ä'.repeat(40))).resolves.toMatchObject({ success: false, error: expect.stringContaining('72 bytes') });
    expect(post).toHaveBeenCalledTimes(3);
  });

  it('sends the verified change-password DTO and surfaces incorrect current password errors', async () => {
    const patch = vi.spyOn(apiClient, 'patch')
      .mockResolvedValueOnce({ message: 'Password changed successfully. Please log in again.' })
      .mockRejectedValueOnce(new ApiError('Current password is incorrect', 400));
    await expect(authService.changePassword('OldPass123', 'NewStrong123', 'NewStrong123')).resolves.toMatchObject({ success: true });
    expect(patch).toHaveBeenNthCalledWith(1, '/auth/change-password', { currentPassword: 'OldPass123', newPassword: 'NewStrong123', confirmPassword: 'NewStrong123' });
    await expect(authService.changePassword('wrong', 'NewStrong123', 'NewStrong123')).resolves.toMatchObject({ success: false, error: 'Current password is incorrect' });
    await expect(authService.changePassword('SamePass123', 'SamePass123', 'SamePass123')).resolves.toMatchObject({ success: false, error: expect.stringContaining('different from your current password') });
    expect(patch).toHaveBeenCalledTimes(2);
  });
});

describe('password page behavior and session invalidation', () => {
  it('renders the public forgot form without account-specific text or an SMTP-unavailable claim', () => {
    const markup = renderPage(<PasswordResetPage />, '/auth/forgot-password');
    expect(markup).toContain('Reset your password');
    expect(markup).toContain('Email Address');
    expect(markup).toContain('Send Recovery Link');
    expect(markup).not.toContain('not yet available');
    expect(markup).not.toContain('registered email');
  });

  it('keeps the Forgot Password page email-only and does not show a password form from a token query', () => {
    const markup = renderPage(<PasswordResetPage />, '/auth/forgot-password?token=one-time-token');
    expect(markup).toContain('Email Address');
    expect(markup).toContain('Send Recovery Link');
    expect(markup).not.toContain('New Password');
    expect(markup).not.toContain('one-time-token');
  });

  it('shows the standalone /mail/:token validation state before any password fields', () => {
    const markup = renderToStaticMarkup(<MemoryRouter initialEntries={['/mail/raw-secret']}><AuthProvider><Routes><Route path="/mail/:token" element={<PasswordResetLandingPage />} /></Routes></AuthProvider></MemoryRouter>);
    expect(markup).toContain('Verifying password reset link');
    expect(markup).not.toContain('New Password');
    expect(markup).not.toContain('raw-secret');
  });

  it('renders an authenticated change-password form with accessible visibility controls', () => {
    const markup = renderPage(<ChangePasswordPage />, '/app/settings/security');
    expect(markup).toContain('Current Password');
    expect(markup).toContain('New Password');
    expect(markup).toContain('Confirm New Password');
    expect(markup).toContain('Show current password');
    expect(markup).toContain('signs out active sessions');
  });

  it('blocks duplicate submissions and clears/broadcasts session only after backend success', () => {
    const lock = new PasswordSubmissionLock();
    expect(lock.acquire()).toBe(true);
    expect(lock.acquire()).toBe(false);
    lock.release();
    expect(lock.acquire()).toBe(true);

    const clear = vi.fn();
    const broadcast = vi.fn();
    invalidatePasswordSessionAfterSuccess({ success: false, error: 'No change' }, clear, broadcast, 'change');
    expect(clear).not.toHaveBeenCalled();
    invalidatePasswordSessionAfterSuccess({ success: true }, clear, broadcast, 'change');
    expect(clear).toHaveBeenCalledWith('Your password was changed. Please sign in again.');
    expect(broadcast).toHaveBeenCalledWith('Your password was changed. Please sign in again.');
    clear.mockClear();
    broadcast.mockClear();
    invalidatePasswordSessionAfterSuccess({ success: true }, clear, broadcast, 'reset');
    expect(clear).toHaveBeenCalledWith('Your password was reset. Please sign in with your new password.');
    expect(broadcast).toHaveBeenCalledWith('Your password was reset. Please sign in with your new password.');
  });
});
