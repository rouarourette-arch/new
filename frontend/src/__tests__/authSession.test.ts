import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../services/apiClient';
import { authService } from '../services/authService';
import { providerService } from '../services/providerService';
import { RequestSequence } from '../services/requestSequence';
import { resolveAuthenticatedLanding, resolveLoginRedirect } from '../app/onboardingRouting';
import type { Workspace } from '../types';

afterEach(() => {
  vi.restoreAllMocks();
  apiClient.clearSession();
});

const workspace = (id: string, type: 'LIVING' | 'BUILDING'): Workspace => ({
  id,
  name: id,
  type,
  role: 'RESIDENT',
});

describe('unified authentication and session handling', () => {
  it('normalizes email and submits the verified login payload', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      user: { id: 'u1', fullName: 'Member', email: 'member@example.com', platformAdmin: true },
      accessToken: 'verified-token',
    });
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      user: { id: 'u1', fullName: 'Member', email: 'member@example.com', isPlatformAdmin: true },
    });

    const result = await authService.login({ email: ' MEMBER@EXAMPLE.COM ', password: 'StrongPass123' });
    expect(post).toHaveBeenCalledWith('/auth/login', { email: 'member@example.com', password: 'StrongPass123' });
    expect(result).toMatchObject({ success: true, user: { id: 'u1', isPlatformAdmin: true } });
    expect(apiClient.getToken()).toBe('verified-token');
  });

  it('returns backend login errors without fabricating authentication', async () => {
    vi.spyOn(apiClient, 'post').mockRejectedValueOnce(new ApiError('Invalid email or password', 401));
    const result = await authService.login({ email: 'member@example.com', password: 'StrongPass123' });
    expect(result).toEqual({ success: false, error: 'Invalid email or password' });
    expect(apiClient.getToken()).toBeNull();
  });

  it('restores the normalized current identity from /auth/me', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      user: { id: 'admin-1', fullName: 'Platform Admin', email: 'admin@example.com', platformAdmin: true },
    });
    await expect(authService.getCurrentUser()).resolves.toMatchObject({
      id: 'admin-1',
      name: 'Platform Admin',
      isPlatformAdmin: true,
    });
    expect(get).toHaveBeenCalledWith('/auth/me');
  });

  it('clears an expired session on 401 but preserves credentials after a network failure', async () => {
    apiClient.setToken('session-token');
    const get = vi.spyOn(apiClient, 'get')
      .mockRejectedValueOnce(new ApiError('Session expired', 401))
      .mockRejectedValueOnce(new ApiError('Network unavailable', 0));

    await expect(authService.getCurrentUser()).resolves.toBeNull();
    expect(apiClient.getToken()).toBeNull();

    apiClient.setToken('session-token');
    await expect(authService.getCurrentUser()).rejects.toThrow('Network unavailable');
    expect(apiClient.getToken()).toBe('session-token');
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('clears local credentials and workspace headers when logout succeeds or fails', async () => {
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ message: 'Logged out successfully' })
      .mockRejectedValueOnce(new ApiError('Network unavailable', 0));
    apiClient.setToken('session-token');
    apiClient.setActiveWorkspaceId('workspace-1');
    await authService.logout();
    expect(post).toHaveBeenNthCalledWith(1, '/auth/logout');
    expect(apiClient.getToken()).toBeNull();
    expect(apiClient.getActiveWorkspaceId()).toBeNull();

    apiClient.setToken('session-token');
    apiClient.setActiveWorkspaceId('workspace-2');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await authService.logout();
    expect(warn).toHaveBeenCalled();
    expect(apiClient.getToken()).toBeNull();
    expect(apiClient.getActiveWorkspaceId()).toBeNull();
  });

  it('does not let a stale session restoration commit after logout invalidates its request', async () => {
    const requests = new RequestSequence();
    const restoring = requests.next();
    let identity = '';
    requests.invalidate();
    if (requests.isCurrent(restoring)) identity = 'previous-user';
    expect(identity).toBe('');
  });

  it('uses verified provider assignments only when there are no ordinary workspaces', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      assignments: [{ id: 'assignment-1', workspaceId: 'workspace-1', status: 'APPROVED', workspace: { id: 'workspace-1', name: 'Workspace', status: 'ACTIVE', building: { workspaceId: 'workspace-1' } } }],
    });
    await expect(providerService.getMyAssignments()).resolves.toMatchObject([
      { id: 'assignment-1', workspaceId: 'workspace-1', status: 'APPROVED', workspace: { type: 'BUILDING' } },
    ]);
    expect(get).toHaveBeenCalledWith('/providers/assignments');
    expect(resolveAuthenticatedLanding([], false, null, true)).toBe('/app/provider/setup');
    expect(resolveAuthenticatedLanding([workspace('w1', 'LIVING')], false, null, true)).toBe('/app/living');
  });

  it('preserves invitation redirects and rejects unsafe external or auth-loop destinations', () => {
    expect(resolveLoginRedirect('/invitations/invite-token')).toBe('/invitations/invite-token');
    expect(resolveLoginRedirect(null, '/invitations/invite-token')).toBe('/invitations/invite-token');
    expect(resolveLoginRedirect('//outside.example')).toBeNull();
    expect(resolveLoginRedirect('/auth/login')).toBeNull();
  });
});
