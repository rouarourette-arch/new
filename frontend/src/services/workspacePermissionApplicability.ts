import type { WorkspaceType } from '../types';

// Mirrors the backend map, grounded in the Living and Building controllers.
const SHARED = [
  'workspace:view', 'workspace:edit', 'workspace:archive', 'workspace:transfer_ownership',
  'members:view', 'members:invite', 'members:remove', 'members:update_status',
  'members:review_join_requests', 'provider_assignments:review',
  'roles:view', 'roles:assign', 'roles:customize',
  'expenses:view', 'expenses:create', 'expenses:edit_own', 'expenses:edit_all',
  'expenses:approve', 'payments:record', 'reports:export',
] as const;
const BUILDING = [
  'maintenance:submit', 'maintenance:view', 'maintenance:process', 'interventions:read',
  'interventions:assign', 'interventions:update', 'maintenance:close', 'announcements:publish',
  'documents:manage', 'documents:view_restricted', 'meetings:organize', 'votes:participate',
] as const;
const LIVING = [
  'living:maintenance:view_assigned', 'living:maintenance:update_assigned',
  'tasks:create', 'tasks:assign', 'tasks:update_status', 'tasks:delete', 'shopping:manage',
  'bills:manage', 'reminders:manage', 'calendar:manage', 'budgets:manage',
] as const;

export const WORKSPACE_PERMISSION_TYPES: Readonly<Record<string, readonly WorkspaceType[]>> = Object.freeze(
  Object.fromEntries([
    ...SHARED.map((code) => [code, ['LIVING', 'BUILDING'] as const]),
    ...BUILDING.map((code) => [code, ['BUILDING'] as const]),
    ...LIVING.map((code) => [code, ['LIVING'] as const]),
    ...['admin:view_users', 'admin:manage_workspaces', 'admin:configure', 'admin:moderate']
      .map((code) => [code, [] as const]),
  ]) as Record<string, readonly WorkspaceType[]>,
);

export function filterPermissionsForWorkspace<T extends { code: string }>(
  permissions: readonly T[],
  workspaceType: WorkspaceType,
): T[] {
  return permissions.filter((permission) => WORKSPACE_PERMISSION_TYPES[permission.code]?.includes(workspaceType));
}
