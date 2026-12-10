export type WorkspacePermissionType = 'LIVING' | 'BUILDING';

/**
 * Permission placement is based on the controllers that consume each code:
 * household modules use the Living set, building modules use the Building set,
 * and workspace/member/financial operations exist in both workspace domains.
 * Platform administration permissions are intentionally absent.
 */
const SHARED_PERMISSIONS = [
  'workspace:view', 'workspace:edit', 'workspace:archive', 'workspace:transfer_ownership',
  'members:view', 'members:invite', 'members:remove', 'members:update_status',
  'members:review_join_requests', 'provider_assignments:review',
  'roles:view', 'roles:assign', 'roles:customize',
  'expenses:view', 'expenses:create', 'expenses:edit_own', 'expenses:edit_all',
  'expenses:approve', 'payments:record', 'reports:export',
] as const;

const BUILDING_PERMISSIONS = [
  'maintenance:submit', 'maintenance:view', 'maintenance:process',
  'interventions:read', 'interventions:assign', 'interventions:update', 'maintenance:close',
  'announcements:publish', 'documents:manage', 'documents:view_restricted',
  'meetings:organize', 'votes:participate',
] as const;

const LIVING_PERMISSIONS = [
  'living:maintenance:view_assigned', 'living:maintenance:update_assigned',
  'tasks:create', 'tasks:assign', 'tasks:update_status', 'tasks:delete',
  'shopping:manage', 'bills:manage', 'reminders:manage', 'calendar:manage', 'budgets:manage',
] as const;

export const PERMISSION_WORKSPACE_TYPES: Readonly<Record<string, readonly WorkspacePermissionType[]>> = Object.freeze(
  Object.fromEntries([
    ...SHARED_PERMISSIONS.map((code) => [code, ['LIVING', 'BUILDING'] as const]),
    ...BUILDING_PERMISSIONS.map((code) => [code, ['BUILDING'] as const]),
    ...LIVING_PERMISSIONS.map((code) => [code, ['LIVING'] as const]),
    ...['admin:view_users', 'admin:manage_workspaces', 'admin:configure', 'admin:moderate']
      .map((code) => [code, [] as const]),
  ]) as Record<string, readonly WorkspacePermissionType[]>,
);

export function getIncompatibleWorkspacePermissions(
  codes: readonly string[],
  workspaceType: WorkspacePermissionType,
): string[] {
  return [...new Set(codes)].filter((code) => {
    const applicableTypes = PERMISSION_WORKSPACE_TYPES[code];
    return !applicableTypes?.includes(workspaceType);
  });
}

export function getWorkspaceApplicablePermissionCodes(workspaceType: WorkspacePermissionType): Set<string> {
  return new Set(
    Object.entries(PERMISSION_WORKSPACE_TYPES)
      .filter(([, types]) => types.includes(workspaceType))
      .map(([code]) => code),
  );
}
