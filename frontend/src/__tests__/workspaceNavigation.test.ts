import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../services/apiClient';
import { workspaceService } from '../services/workspaceService';
import { canAccessWorkspacePath, canShowSidebarPath, canViewInterventions } from '../services/workspaceNavigation';
import { hasProviderNavigationContext } from '../hooks/useProviderNavigationAccess';
import { resolveWorkspaceSelection } from '../services/workspaceDataLoading';
import type { Workspace } from '../types';

vi.mock('../services/apiClient', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const membership = (id: string, type: 'LIVING' | 'BUILDING', role: Workspace['role'], permissions: string[]): Workspace => ({
  id, name: id, type, role, permissions,
});

describe('workspace route and sidebar access', () => {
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
    expect(canShowSidebarPath('/app/buildings/reports', { workspace: buildingResident, isPlatformAdmin: false, hasProviderContext: false })).toBe(false);
  });

  it('does not infer workspace permissions from OWNER, MANAGER, RESIDENT, or ROOMMATE role names', () => {
    for (const role of ['WORKSPACE_OWNER', 'WORKSPACE_MANAGER', 'RESIDENT', 'ROOMMATE'] as const) {
      expect(canAccessWorkspacePath('/app/buildings/reports', membership(`w-${role}`, 'BUILDING', role, []))).toBe(false);
    }
  });

  it('shows Building Units and Provider review navigation from the matching backend permissions', () => {
    const reader = membership('building-reader', 'BUILDING', 'RESIDENT', ['workspace:view']);
    const reviewer = membership('building-reviewer', 'BUILDING', 'WORKSPACE_MANAGER', ['provider_assignments:review']);
    expect(canShowSidebarPath('/app/buildings/units', { workspace: reader, isPlatformAdmin: false, hasProviderContext: false })).toBe(true);
    expect(canShowSidebarPath('/app/buildings/providers', { workspace: reviewer, isPlatformAdmin: false, hasProviderContext: false })).toBe(true);
    expect(canShowSidebarPath('/app/buildings/providers', { workspace: reader, isPlatformAdmin: false, hasProviderContext: false })).toBe(false);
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
