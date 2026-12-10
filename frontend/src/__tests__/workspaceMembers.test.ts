import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/apiClient', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

import { apiClient } from '../services/apiClient';
import { workspaceService } from '../services/workspaceService';
import { getWorkspaceMemberCapabilities } from '../services/workspaceMemberAccess';

describe('workspace member and role contracts', () => {
  beforeEach(() => vi.clearAllMocks());

  it('maps backend member identity, role, and active/suspended/left status without inventing fields', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ members: [
      { id: 'm1', userId: 'u1', status: 'ACTIVE', joinedAt: '2026-11-01T00:00:00.000Z', user: { id: 'u1', fullName: 'Real Member', email: 'member@example.test' }, role: { id: 'role-1', name: 'RESIDENT', isCustom: false, permissions: ['members:view'] } },
      { id: 'm2', userId: 'u2', status: 'SUSPENDED', user: { email: 'suspended@example.test' }, role: { name: 'ROOMMATE', permissions: [] } },
      { id: 'm3', userId: 'u3', status: 'LEFT', user: { email: 'left@example.test' }, role: { name: 'MANAGER', permissions: [] } },
    ] });
    const members = await workspaceService.getMembers('workspace-1');
    expect(apiClient.get).toHaveBeenCalledWith('/workspaces/workspace-1/members');
    expect(members.map(({ status, role }) => [status, role])).toEqual([
      ['ACTIVE', 'RESIDENT'], ['SUSPENDED', 'ROOMMATE'], ['LEFT', 'WORKSPACE_MANAGER'],
    ]);
    expect(members[0]).toMatchObject({ userId: 'u1', name: 'Real Member', email: 'member@example.test', roleId: 'role-1', permissions: ['members:view'] });
    expect(members[1]).not.toHaveProperty('name');
    expect(members[1]).not.toHaveProperty('unitOrRoom');
  });

  it('uses the invitation-specific role catalog and sends the selected backend role ID', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ roles: [{ id: 'resident-role', name: 'RESIDENT', description: null, isCustom: false, permissions: [] }] });
    vi.mocked(apiClient.post).mockResolvedValue({ invitation: { id: 'inv-1', email: 'invitee@example.test', role: { name: 'RESIDENT' }, status: 'PENDING', token: 'one-time-token' } });
    const created = await workspaceService.inviteMember('workspace-1', { email: ' Invitee@example.test ', role: 'RESIDENT' });
    expect(apiClient.get).toHaveBeenCalledWith('/workspaces/workspace-1/invitation-roles');
    expect(apiClient.post).toHaveBeenCalledWith('/workspaces/workspace-1/invitations', { email: 'invitee@example.test', roleId: 'resident-role' });
    expect(created.token).toBe('one-time-token');
  });

  it('keeps list tokens out of invitation list data and requires a token from resend', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ invitations: [{ id: 'inv-1', email: 'person@example.test', status: 'PENDING', role: { name: 'RESIDENT' }, expiresAt: '2026-12-01', token: 'must-not-be-used' }] });
    const invitations = await workspaceService.getInvitations('workspace-1');
    expect(apiClient.get).toHaveBeenCalledWith('/workspaces/workspace-1/invitations');
    expect(invitations[0]).toEqual({ id: 'inv-1', email: 'person@example.test', status: 'PENDING', roleName: 'RESIDENT', expiresAt: '2026-12-01' });
    expect(invitations[0]).not.toHaveProperty('token');
    vi.mocked(apiClient.post).mockResolvedValue({ message: 'Invitation resent', invitation: { id: 'inv-1', email: 'person@example.test', expiresAt: '2026-12-01', token: 'new-token' } });
    await expect(workspaceService.resendInvitation('workspace-1', 'inv-1')).resolves.toMatchObject({ invitation: { token: 'new-token' } });
    expect(apiClient.post).toHaveBeenCalledWith('/workspaces/workspace-1/invitations/inv-1/resend', {});
    vi.mocked(apiClient.post).mockResolvedValue({ message: 'Invitation resent', invitation: { id: 'inv-1', email: 'person@example.test', expiresAt: '2026-12-01' } });
    await expect(workspaceService.resendInvitation('workspace-1', 'inv-1')).rejects.toThrow('one-time invitation link');
  });

  it('updates role and status independently using verified membership PATCH payloads', async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ member: {} });
    await workspaceService.updateMemberRole('workspace-1', 'membership-1', 'role-2');
    await workspaceService.updateMemberStatus('workspace-1', 'membership-1', 'SUSPENDED');
    expect(apiClient.patch).toHaveBeenNthCalledWith(1, '/workspaces/workspace-1/members/membership-1', { roleId: 'role-2' });
    expect(apiClient.patch).toHaveBeenNthCalledWith(2, '/workspaces/workspace-1/members/membership-1', { status: 'SUSPENDED' });
  });

  it('loads member details and preserves the backend returned effective permissions', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ member: { id: 'membership/1', userId: 'user-1', status: 'ACTIVE', user: { fullName: 'Roster Member', email: 'member@example.test', phone: null }, role: { id: 'role-1', name: 'ROOMMATE', permissions: ['members:view', 'tasks:view'] } } });
    const member = await workspaceService.getMember('workspace/1', 'membership/1');
    expect(apiClient.get).toHaveBeenCalledWith('/workspaces/workspace%2F1/members/membership%2F1');
    expect(member).toMatchObject({ name: 'Roster Member', status: 'ACTIVE', permissions: ['members:view', 'tasks:view'] });
  });

  it('maps persisted profile photo and emergency contact data for the roommate roster', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ members: [{
      id: 'membership-1', userId: 'user-1', status: 'ACTIVE', user: {
        fullName: 'Nadia Ben Ali', email: 'nadia@example.test', avatar: 'data:image/jpeg;base64,abc', phone: '+21600000000',
        emergencyContactName: 'Sam Ben Ali', emergencyContactRelation: 'Sibling', emergencyContactPhone: '+21600000001',
      }, role: { name: 'ROOMMATE', permissions: ['members:view'] },
    }] });
    const [member] = await workspaceService.getMembers('workspace-1');
    expect(member).toMatchObject({
      firstName: 'Nadia', lastName: 'Ben Ali', avatarUrl: 'data:image/jpeg;base64,abc',
      phone: '+21600000000', emergencyContact: { name: 'Sam Ben Ali', relation: 'Sibling', phone: '+21600000001' },
    });
  });

  it('removes by verified membership endpoint and relies on the refreshed list to show LEFT', async () => {
    vi.mocked(apiClient.delete).mockResolvedValue({ message: 'Member successfully removed from workspace' });
    await workspaceService.removeMember('workspace-1', 'membership-1');
    expect(apiClient.delete).toHaveBeenCalledWith('/workspaces/workspace-1/members/membership-1');
  });

  it('derives UI actions from explicit backend permissions, never the role label alone', () => {
    expect(getWorkspaceMemberCapabilities('WORKSPACE_OWNER')).toMatchObject({ canInvite: false, canAssignRoles: false, canUpdateStatus: false, canRemoveMembers: false });
    expect(getWorkspaceMemberCapabilities('WORKSPACE_OWNER', ['members:invite', 'members:update_status', 'roles:assign', 'members:remove'])).toMatchObject({ canInvite: true, canAssignRoles: true, canUpdateStatus: true, canRemoveMembers: true });
    expect(getWorkspaceMemberCapabilities('WORKSPACE_MANAGER', ['members:invite', 'roles:assign'])).toMatchObject({ canInvite: true, canAssignRoles: false, canUpdateStatus: false, canRemoveMembers: false });
    expect(getWorkspaceMemberCapabilities('WORKSPACE_MANAGER', ['members:update_status', 'roles:assign'])).toMatchObject({ canAssignRoles: true, canUpdateStatus: true });
    expect(getWorkspaceMemberCapabilities('RESIDENT')).toMatchObject({ canInvite: false, canAssignRoles: false, canUpdateStatus: false, canRemoveMembers: false });
  });

  it('limits the workspace permission catalog to applicable codes and keeps shared permissions', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ permissions: [
      { id: '1', code: 'workspace:view' },
      { id: '2', code: 'maintenance:view' },
      { id: '3', code: 'tasks:create' },
      { id: '4', code: 'admin:configure' },
    ] });
    await expect(workspaceService.getPermissions('LIVING')).resolves.toEqual([
      { id: '1', code: 'workspace:view', description: null },
      { id: '3', code: 'tasks:create', description: null },
    ]);
    await expect(workspaceService.getPermissions('BUILDING')).resolves.toEqual([
      { id: '1', code: 'workspace:view', description: null },
      { id: '2', code: 'maintenance:view', description: null },
    ]);
  });
});
