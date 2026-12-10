import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/apiClient', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

import { apiClient } from '../services/apiClient';
import { workspaceService } from '../services/workspaceService';
import type { BackendInvitationResponse } from '../services/workspaceService';
import { getInvitationTokenFromRedirect, invitationEmailMatches } from '../services/invitationFlow';

const preview: BackendInvitationResponse = {
  id: 'inv-1', email: 'member@example.test', status: 'PENDING', expiresAt: '2026-12-01T00:00:00.000Z',
  role: { id: 'role-1', name: 'RESIDENT' }, invitedBy: null,
  workspace: { id: 'workspace-1', name: 'Verified Home', type: 'HOUSEHOLD', workspaceType: 'LIVING' },
};

describe('verified invitation API contracts', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads only fields from a public invitation preview and preserves backend status', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ invitation: preview });
    await expect(workspaceService.getInvitationByToken('token/a')).resolves.toEqual(preview);
    expect(apiClient.get).toHaveBeenCalledWith('/invitations/token%2Fa');

    vi.mocked(apiClient.get).mockResolvedValue({ invitation: { ...preview, status: 'EXPIRED' } });
    await expect(workspaceService.getInvitationByToken('expired')).resolves.toMatchObject({ status: 'EXPIRED' });
  });

  it('rejects incomplete invitation previews instead of filling missing details', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ invitation: { ...preview, workspace: undefined } });
    await expect(workspaceService.getInvitationByToken('token')).rejects.toThrow('incomplete invitation preview');
    vi.mocked(apiClient.get).mockResolvedValue({ invitation: { ...preview, status: 'UNKNOWN' } });
    await expect(workspaceService.getInvitationByToken('token')).rejects.toThrow('invalid invitation preview');
  });

  it('accepts against the token endpoint and requires matching backend workspace context', async () => {
    const accepted = { message: 'Accepted', workspaceId: 'workspace-1', role: 'RESIDENT', workspace: { id: 'workspace-1', name: 'Verified Home', type: 'LIVING' }, workspaceType: 'LIVING' };
    vi.mocked(apiClient.post).mockResolvedValue(accepted);
    await expect(workspaceService.acceptInvitation('secret/token')).resolves.toEqual(accepted);
    expect(apiClient.post).toHaveBeenCalledWith('/invitations/secret%2Ftoken/accept', {});

    vi.mocked(apiClient.post).mockResolvedValue({ ...accepted, workspaceId: 'other-workspace' });
    await expect(workspaceService.acceptInvitation('token')).rejects.toThrow('verified workspace context');
  });

  it('rejects using the public token action and revokes only through the workspace invitation endpoint', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ message: 'Rejected' });
    await workspaceService.rejectInvitation('secret/token');
    expect(apiClient.post).toHaveBeenCalledWith('/invitations/secret%2Ftoken/reject', {});

    await workspaceService.revokeInvitation('workspace/1', 'invite/2');
    expect(apiClient.delete).toHaveBeenCalledWith('/workspaces/workspace%2F1/invitations/invite%2F2');
  });

  it('limits role choices to the verified invitation-role catalog and omits list tokens', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ roles: [
      ...['RESIDENT', 'ROOMMATE', 'OWNER', 'MANAGER', 'PROVIDER', 'PLATFORM_ADMIN'].map((name, index) => ({ id: `role-${index}`, name, permissions: [] as string[] })),
    ] });
    const roles = await workspaceService.getInvitationRoles('workspace-1');
    expect(roles.map((role) => role.name)).toEqual(['RESIDENT', 'ROOMMATE']);
    expect(apiClient.get).toHaveBeenCalledWith('/workspaces/workspace-1/invitation-roles');

    vi.mocked(apiClient.get).mockResolvedValueOnce({ invitations: [{ id: 'inv-1', email: 'member@example.test', status: 'REJECTED', role: { name: 'ROOMMATE' }, token: 'never-list-this' }] });
    const invitations = await workspaceService.getInvitations('workspace-1');
    expect(invitations[0]).toMatchObject({ status: 'REJECTED', roleName: 'ROOMMATE' });
    expect(invitations[0]).not.toHaveProperty('token');
  });

  it('requires the rotated one-time token for resend and propagates revoked or duplicate conflicts', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ message: 'Resent', invitation: { id: 'inv-1', email: 'member@example.test', expiresAt: '2026-12-01', token: 'rotated-token' } });
    await expect(workspaceService.resendInvitation('workspace-1', 'inv-1')).resolves.toMatchObject({ invitation: { token: 'rotated-token' } });
    expect(apiClient.post).toHaveBeenCalledWith('/workspaces/workspace-1/invitations/inv-1/resend', {});

    vi.mocked(apiClient.post).mockRejectedValue(new Error('Invitation already exists'));
    await expect(workspaceService.resendInvitation('workspace-1', 'inv-1')).rejects.toThrow('already exists');
  });
});

describe('workspace activity history API contract', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns persisted actor, affected record, workspace and timestamp fields', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      items: [{
        id: 'audit-1', action: 'EXPENSE_CREATED', entityType: 'EXPENSE', entityId: 'expense-1',
        createdAt: '2026-12-02T10:00:00.000Z',
        user: { id: 'user-1', fullName: 'Household Owner', email: 'owner@example.test' },
        workspace: { id: 'ws-1', name: 'Shared Home' },
      }], total: 1, page: 1, limit: 50, totalPages: 1,
    });

    await expect(workspaceService.getWorkspaceAuditLogs('ws-1')).resolves.toMatchObject({
      items: [{ action: 'EXPENSE_CREATED', entityId: 'expense-1', user: { fullName: 'Household Owner' } }],
      total: 1,
    });
    expect(apiClient.get).toHaveBeenCalledWith('/workspaces/ws-1/audit-logs', { params: { page: 1, limit: 50 } });
  });
});

describe('invitation journey helpers', () => {
  it('extracts a token only from a safe invitation return path', () => {
    expect(getInvitationTokenFromRedirect('/invitations/abc%2F123')).toBe('abc/123');
    expect(getInvitationTokenFromRedirect('https://example.test/invitations/abc')).toBeNull();
    expect(getInvitationTokenFromRedirect('/app/buildings')).toBeNull();
  });

  it('compares invited account email without case sensitivity or whitespace differences', () => {
    expect(invitationEmailMatches(' Member@Example.test ', 'member@example.test')).toBe(true);
    expect(invitationEmailMatches('other@example.test', 'member@example.test')).toBe(false);
    expect(invitationEmailMatches(null, 'member@example.test')).toBe(false);
  });
});
