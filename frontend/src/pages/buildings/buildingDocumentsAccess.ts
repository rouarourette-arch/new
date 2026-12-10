export type BuildingDocumentsRole = 'OWNER' | 'MANAGER' | 'RESIDENT' | 'PROVIDER' | 'PLATFORM_ADMIN' | 'OTHER';

export interface BuildingDocumentsAccess {
  role: BuildingDocumentsRole;
  canRead: boolean;
  canManage: boolean;
  canManageRestricted: boolean;
}

export function resolveBuildingDocumentsAccess(
  workspaceRole: string | null | undefined,
  permissions: readonly string[] = [],
): BuildingDocumentsAccess {
  const rawRole = workspaceRole?.trim().toUpperCase() ?? '';
  const role: BuildingDocumentsRole = rawRole === 'OWNER' || rawRole === 'WORKSPACE_OWNER'
    ? 'OWNER'
    : rawRole === 'MANAGER' || rawRole === 'WORKSPACE_MANAGER'
      ? 'MANAGER'
      : rawRole === 'RESIDENT'
        ? 'RESIDENT'
        : rawRole === 'PROVIDER'
          ? 'PROVIDER'
          : rawRole === 'PLATFORM_ADMIN'
            ? 'PLATFORM_ADMIN'
            : 'OTHER';

  const canRead = ['OWNER', 'MANAGER', 'RESIDENT', 'PLATFORM_ADMIN'].includes(role);
  const canManage = role === 'PLATFORM_ADMIN'
    || (['OWNER', 'MANAGER'].includes(role) && permissions.includes('documents:manage'));
  const canManageRestricted = role === 'PLATFORM_ADMIN'
    || role === 'OWNER'
    || (role === 'MANAGER' && permissions.includes('documents:view_restricted'));

  return { role, canRead, canManage, canManageRestricted };
}
