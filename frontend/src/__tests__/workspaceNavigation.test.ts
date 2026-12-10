import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../services/apiClient';
import { workspaceService } from '../services/workspaceService';
import { canAccessWorkspacePath, canShowSidebarPath, canViewInterventions, isOwnerOnlySharedCorePath } from '../services/workspaceNavigation';
import { hasProviderNavigationContext } from '../hooks/useProviderNavigationAccess';
import { resolveWorkspaceSelection } from '../services/workspaceDataLoading';
import { mapRole } from '../services/workspaceService';
import type { Workspace } from '../types';

vi.mock('../services/apiClient', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const membership = (id: string, type: 'LIVING' | 'BUILDING', role: Workspace['role'], permissions: string[]): Workspace => ({
  id, name: id, type, role, permissions,
});

describe('workspace route and sidebar access', () => {
  it('treats workspace hub, member administration, and audit pages as owner-only Shared Core', () => {
    expect(isOwnerOnlySharedCorePath('/app/workspaces')).toBe(true);
    expect(isOwnerOnlySharedCorePath('/app/workspace/members')).toBe(true);
    expect(isOwnerOnlySharedCorePath('/app/audit-logs')).toBe(true);
    expect(isOwnerOnlySharedCorePath('/app/notifications')).toBe(false);
    expect(isOwnerOnlySharedCorePath('/app/profile')).toBe(false);
  });
  it('loads interventions only for backend-authorized readers or platform admins', () => {
    const owner = membership('owner', 'BUILDING', 'WORKSPACE_OWNER', ['interventions:read']);
    const manager = membership('manager', 'BUILDING', 'WORKSPACE_MANAGER', ['interventions:read']);
    const resident = membership('resident', 'BUILDING', 'RESIDENT', ['interventions:read']);
    const provider = membership('provider', 'BUILDING', 'PROVIDER', ['interventions:update']);
    expect(canViewInterventions(owner)).toBe(true);
    expect(canViewInterventions(manager)).toBe(true);
    expect(canViewInterventions(resident)).toBe(true);
    expect(canViewInterventions(provider)).toBe(false);
    expect(canViewInterventions(null, true)).toBe(true);
    for (const role of ['WORKSPACE_OWNER', 'WORKSPACE_MANAGER', 'RESIDENT'] as const) {
      expect(canViewInterventions(membership(`${role}-no-read`, 'BUILDING', role, ['workspace:view']))).toBe(false);
    }
  });

  it('uses each selected workspace actual type, membership role, and permissions', () => {
    const livingOwner = membership('living-1', 'LIVING', 'WORKSPACE_OWNER', ['workspace:view', 'members:view', 'workspace:edit', 'expenses:view', 'budgets:manage']);
    const buildingResident = membership('building-1', 'BUILDING', 'RESIDENT', ['workspace:view', 'expenses:view']);
    expect(canAccessWorkspacePath('/app/living', livingOwner)).toBe(true);
    expect(canAccessWorkspacePath('/app/buildings', livingOwner)).toBe(false);
    expect(canAccessWorkspacePath('/app/buildings', buildingResident)).toBe(true);
    expect(canAccessWorkspacePath('/app/living/budgets', livingOwner)).toBe(true);
    expect(canAccessWorkspacePath('/app/workspace/members', buildingResident)).toBe(false);
    expect(canShowSidebarPath('/app/workspace/members', { workspace: livingOwner, isPlatformAdmin: false, hasProviderContext: false })).toBe(true);
    expect(canShowSidebarPath('/app/buildings/reports', { workspace: buildingResident, isPlatformAdmin: false, hasProviderContext: false })).toBe(true);
  });

  it('does not infer workspace permissions from OWNER, MANAGER, RESIDENT, or ROOMMATE role names', () => {
    for (const role of ['WORKSPACE_OWNER', 'WORKSPACE_MANAGER', 'RESIDENT', 'ROOMMATE'] as const) {
      expect(canAccessWorkspacePath('/app/buildings/reports', membership(`w-${role}`, 'BUILDING', role, []))).toBe(false);
    }
  });

  it('allows building residents to open their scoped report and blocks provider access', () => {
    const resident = membership('resident-report', 'BUILDING', 'RESIDENT', ['workspace:view']);
    const provider = membership('provider-report', 'BUILDING', 'PROVIDER', ['workspace:view']);
    expect(canAccessWorkspacePath('/app/buildings/reports', resident)).toBe(true);
    expect(canShowSidebarPath('/app/buildings/reports', { workspace: provider, isPlatformAdmin: false, hasProviderContext: true })).toBe(false);
    expect(canAccessWorkspacePath('/app/buildings/reports', provider)).toBe(false);
  });

  it('restricts the Residents & Owners directory to building owners and managers', () => {
    for (const role of ['OWNER', 'MANAGER'] as const) {
      const workspace = membership(role, 'BUILDING', role, ['workspace:view', 'members:view']);
      expect(canAccessWorkspacePath('/app/buildings/residents', workspace)).toBe(true);
      expect(canShowSidebarPath('/app/buildings/residents', { workspace, isPlatformAdmin: false, hasProviderContext: false })).toBe(true);
    }
    for (const role of ['RESIDENT', 'PROVIDER'] as const) {
      const workspace = membership(role, 'BUILDING', role, ['workspace:view', 'members:view']);
      expect(canAccessWorkspacePath('/app/buildings/residents', workspace)).toBe(false);
      expect(canShowSidebarPath('/app/buildings/residents', { workspace, isPlatformAdmin: false, hasProviderContext: role === 'PROVIDER' })).toBe(false);
    }
  });

  it('limits Building Units to owners and managers while preserving provider review permissions', () => {
    // The workspace API returns OWNER/MANAGER, then workspaceService maps them
    // to the effective frontend role aliases used by navigation and route guards.
    expect(mapRole('OWNER')).toBe('WORKSPACE_OWNER');
    expect(mapRole('MANAGER')).toBe('WORKSPACE_MANAGER');
    const owner = membership('building-owner', 'BUILDING', mapRole('OWNER'), ['workspace:view']);
    const manager = membership('building-manager', 'BUILDING', mapRole('MANAGER'), ['workspace:view']);
    const reader = membership('building-reader', 'BUILDING', 'RESIDENT', ['workspace:view']);
    const provider = membership('building-provider', 'BUILDING', 'PROVIDER', ['workspace:view']);
    const reviewer = membership('building-reviewer', 'BUILDING', 'WORKSPACE_MANAGER', ['provider_assignments:review']);
    for (const workspace of [owner, manager]) expect(canShowSidebarPath('/app/buildings/units', { workspace, isPlatformAdmin: false, hasProviderContext: false })).toBe(true);
    for (const workspace of [owner, manager]) expect(canAccessWorkspacePath('/app/buildings/units', workspace)).toBe(true);
    for (const workspace of [reader, provider]) {
      expect(canShowSidebarPath('/app/buildings/units', { workspace, isPlatformAdmin: false, hasProviderContext: false })).toBe(false);
      expect(canAccessWorkspacePath('/app/buildings/units', workspace)).toBe(false);
    }
    expect(canShowSidebarPath('/app/buildings/providers', { workspace: reviewer, isPlatformAdmin: false, hasProviderContext: false })).toBe(true);
    expect(canShowSidebarPath('/app/buildings/providers', { workspace: reader, isPlatformAdmin: false, hasProviderContext: false })).toBe(false);
  });

  it('blocks providers from the announcements route even if a stale view permission exists', () => {
    const provider = membership('building-provider', 'BUILDING', 'PROVIDER', ['workspace:view']);
    expect(canAccessWorkspacePath('/app/buildings/announcements', provider)).toBe(false);
    expect(canShowSidebarPath('/app/buildings/announcements', { workspace: provider, isPlatformAdmin: false, hasProviderContext: true })).toBe(false);
  });

  it('keeps meetings visible to permitted building members and blocks providers from the route', () => {
    const owner = membership('building-owner', 'BUILDING', 'WORKSPACE_OWNER', ['workspace:view']);
    const manager = membership('building-manager', 'BUILDING', 'WORKSPACE_MANAGER', ['workspace:view']);
    const resident = membership('building-resident', 'BUILDING', 'RESIDENT', ['workspace:view', 'votes:participate']);
    const provider = membership('building-provider', 'BUILDING', 'PROVIDER', ['workspace:view', 'votes:participate']);
    for (const workspace of [owner, manager, resident]) {
      expect(canShowSidebarPath('/app/buildings/meetings', { workspace, isPlatformAdmin: false, hasProviderContext: false })).toBe(true);
      expect(canAccessWorkspacePath('/app/buildings/meetings', workspace)).toBe(true);
    }
    expect(canShowSidebarPath('/app/buildings/meetings', { workspace: provider, isPlatformAdmin: false, hasProviderContext: true })).toBe(false);
    expect(canAccessWorkspacePath('/app/buildings/meetings', provider)).toBe(false);
  });

  it('shows Living debt navigation only to OWNER and ROOMMATE, never PROVIDER', () => {
    const owner = membership('living-owner', 'LIVING', 'WORKSPACE_OWNER', ['expenses:view']);
    const roommate = membership('living-roommate', 'LIVING', 'ROOMMATE', ['expenses:view']);
    const provider = membership('living-provider', 'LIVING', 'PROVIDER', ['expenses:view']);
    const context = (workspace: Workspace) => ({ workspace, isPlatformAdmin: false, hasProviderContext: false });
    expect(canShowSidebarPath('/app/living/debts', context(owner))).toBe(true);
    expect(canShowSidebarPath('/app/living/debts', context(roommate))).toBe(true);
    expect(canShowSidebarPath('/app/living/debts', context(provider))).toBe(false);
  });

  it('keeps Living Tasks behind expenses:view and blocks Provider memberships', () => {
    const owner = membership('tasks-owner', 'LIVING', 'WORKSPACE_OWNER', ['expenses:view']);
    const roommate = membership('tasks-roommate', 'LIVING', 'ROOMMATE', ['expenses:view']);
    const readOnlyCustom = membership('tasks-reader', 'LIVING', 'CUSTOM' as Workspace['role'], ['expenses:view']);
    const provider = membership('tasks-provider', 'LIVING', 'PROVIDER', ['expenses:view']);
    expect(canAccessWorkspacePath('/app/living/tasks', owner)).toBe(true);
    expect(canAccessWorkspacePath('/app/living/tasks', roommate)).toBe(true);
    expect(canAccessWorkspacePath('/app/living/tasks', readOnlyCustom)).toBe(true);
    expect(canAccessWorkspacePath('/app/living/tasks', provider)).toBe(false);
    expect(canAccessWorkspacePath('/app/living/tasks', membership('no-view', 'LIVING', 'ROOMMATE', []))).toBe(false);
  });

  it('keeps Living Recurring Chores separate, behind expenses:view, and blocked for Provider/Manager/Resident/Building', () => {
    const owner = membership('chores-owner', 'LIVING', 'WORKSPACE_OWNER', ['expenses:view']);
    const roommate = membership('chores-roommate', 'LIVING', 'ROOMMATE', ['expenses:view']);
    const provider = membership('chores-provider', 'LIVING', 'PROVIDER', ['expenses:view']);
    const manager = membership('chores-manager', 'LIVING', 'WORKSPACE_MANAGER', ['expenses:view']);
    const buildingOwner = membership('chores-building', 'BUILDING', 'WORKSPACE_OWNER', ['expenses:view']);
    const context = (workspace: Workspace) => ({ workspace, isPlatformAdmin: false, hasProviderContext: false });

    expect(canAccessWorkspacePath('/app/living/chores', owner)).toBe(true);
    expect(canAccessWorkspacePath('/app/living/chores', roommate)).toBe(true);
    expect(canAccessWorkspacePath('/app/living/chores', provider)).toBe(false);
    expect(canAccessWorkspacePath('/app/living/chores', manager)).toBe(false);
    expect(canAccessWorkspacePath('/app/living/chores', buildingOwner)).toBe(false);
    expect(canAccessWorkspacePath('/app/living/chores', membership('no-view', 'LIVING', 'ROOMMATE', []))).toBe(false);
    expect(canShowSidebarPath('/app/living/chores', context(owner))).toBe(true);
    expect(canShowSidebarPath('/app/living/chores', context(roommate))).toBe(true);
    expect(canShowSidebarPath('/app/living/chores', context(provider))).toBe(false);
  });

  it('keeps platform admin and Provider navigation separate from workspace membership', () => {
    const noWorkspace: Workspace | null = null;
    expect(canShowSidebarPath('/app/admin/users', { workspace: noWorkspace, isPlatformAdmin: true, hasProviderContext: false })).toBe(true);
    expect(canShowSidebarPath('/app/admin/users', { workspace: membership('w1', 'LIVING', 'WORKSPACE_OWNER', ['workspace:view']), isPlatformAdmin: false, hasProviderContext: false })).toBe(false);
    expect(canShowSidebarPath('/app/provider', { workspace: noWorkspace, isPlatformAdmin: false, hasProviderContext: false })).toBe(false);
    expect(canShowSidebarPath('/app/provider', { workspace: noWorkspace, isPlatformAdmin: false, hasProviderContext: true })).toBe(true);
    expect(canShowSidebarPath('/app/living', { workspace: noWorkspace, isPlatformAdmin: false, hasProviderContext: true })).toBe(false);
    expect(canShowSidebarPath('/app/living/discovery', { workspace: noWorkspace, isPlatformAdmin: false, hasProviderContext: false })).toBe(true);
  });

  it('recognizes Provider access only from profile/assignment data or a navigation preference', () => {
    expect(hasProviderNavigationContext(false, [], false)).toBe(false);
    expect(hasProviderNavigationContext(true, [], false)).toBe(true);
    expect(hasProviderNavigationContext(false, [{ id: 'assignment-1' } as never], false)).toBe(true);
    expect(hasProviderNavigationContext(false, [], true)).toBe(true);
  });

  it('drops cached access when a workspace is archived or suspended and absent from GET /workspaces', () => {
    const accessible = membership('active', 'BUILDING', 'RESIDENT', ['workspace:view']);
    expect(resolveWorkspaceSelection([accessible], 'archived', '')).toEqual({ workspaceId: null, invalidPreferredId: true });
    expect(resolveWorkspaceSelection([], 'suspended', '')).toEqual({ workspaceId: null, invalidPreferredId: true });
  });
});

describe('verified workspace API access context', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists actual backend memberships with different roles and selects through the verified endpoint', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ workspaces: [
      { id: 'living-1', name: 'Living Membership', type: 'LIVING', myMembership: { role: 'OWNER', status: 'ACTIVE' } },
      { id: 'building-1', name: 'Building Membership', type: 'BUILDING', myMembership: { role: 'RESIDENT', status: 'ACTIVE' } },
    ] });
    const workspaces = await workspaceService.getWorkspaces();
    expect(apiClient.get).toHaveBeenCalledWith('/workspaces');
    expect(workspaces.map(({ id, type, role }) => ({ id, type, role }))).toEqual([
      { id: 'living-1', type: 'LIVING', role: 'WORKSPACE_OWNER' },
      { id: 'building-1', type: 'BUILDING', role: 'RESIDENT' },
    ]);

    vi.mocked(apiClient.get).mockResolvedValueOnce({ workspace: { id: 'building-1', name: 'Building Membership', type: 'BUILDING', myMembership: { role: 'RESIDENT', status: 'ACTIVE', permissions: ['workspace:view', 'expenses:view'] } } });
    const selected = await workspaceService.selectWorkspace('building-1');
    expect(apiClient.get).toHaveBeenLastCalledWith('/workspaces/building-1/select');
    expect(selected).toMatchObject({ type: 'BUILDING', role: 'RESIDENT', permissions: ['workspace:view', 'expenses:view'] });
  });

  it('propagates a denied selection instead of pretending an archived/suspended workspace is active', async () => {
    vi.mocked(apiClient.get).mockRejectedValueOnce(new Error('Workspace not found or access denied'));
    await expect(workspaceService.selectWorkspace('inactive-workspace')).rejects.toThrow('access denied');
  });
});
