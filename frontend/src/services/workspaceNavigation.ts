import type { Workspace, WorkspaceType } from '../types';

const ANY_OF: Record<string, readonly string[]> = {
  '/app/living/members': ['members:view'],
  '/app/living/expenses': ['expenses:view'],
  '/app/living/debts': ['expenses:view'],
  '/app/living/tasks': ['expenses:view'],
  '/app/living/shopping': ['expenses:view'],
  '/app/living/bills': ['expenses:view'],
  '/app/living/budgets': ['expenses:view'],
  '/app/living/calendar': ['expenses:view'],
  '/app/living/reminders': ['expenses:view'],
  '/app/living/maintenance': ['maintenance:view', 'maintenance:submit'],
  '/app/buildings/units': ['workspace:view'],
  '/app/buildings/residents': ['members:view'],
  '/app/buildings/contributions': ['expenses:view', 'payments:record'],
  '/app/buildings/expenses': ['expenses:view'],
  '/app/buildings/maintenance': ['maintenance:view', 'maintenance:submit'],
  '/app/buildings/providers': ['provider_assignments:review', 'interventions:assign'],
  '/app/buildings/calendar': ['workspace:view'],
  '/app/buildings/documents': ['workspace:view'],
  '/app/buildings/announcements': ['workspace:view'],
  '/app/buildings/meetings': ['workspace:view', 'votes:participate'],
  '/app/buildings/reports': ['reports:export'],
  '/app/workspace/members': ['members:view'],
  '/app/audit-logs': ['workspace:view'],
};

export function hasWorkspacePermission(workspace: Workspace | null | undefined, permission: string): boolean {
  return Boolean(workspace?.permissions?.includes(permission));
}

export function hasAnyWorkspacePermission(workspace: Workspace | null | undefined, permissions: readonly string[]): boolean {
  return permissions.some((permission) => hasWorkspacePermission(workspace, permission));
}

export function canViewInterventions(workspace: Workspace | null | undefined, isPlatformAdmin = false): boolean {
  return isPlatformAdmin || hasWorkspacePermission(workspace, '*') || hasWorkspacePermission(workspace, 'interventions:read');
}

export function getWorkspaceTypeForPath(pathname: string): WorkspaceType | null {
  if (pathname.startsWith('/app/living')) return 'LIVING';
  if (pathname.startsWith('/app/buildings')) return 'BUILDING';
  return null;
}

export function canAccessWorkspacePath(pathname: string, workspace: Workspace | null | undefined): boolean {
  const requestedType = getWorkspaceTypeForPath(pathname);
  if (!workspace || (requestedType && workspace.type !== requestedType)) return false;
  const required = ANY_OF[pathname];
  if (required) return hasAnyWorkspacePermission(workspace, required);
  return hasWorkspacePermission(workspace, 'workspace:view');
}

export function canShowWorkspaceNavigation(pathname: string, workspace: Workspace | null | undefined): boolean {
  return canAccessWorkspacePath(pathname, workspace);
}

export function canShowSidebarPath(pathname: string, context: {
  workspace: Workspace | null | undefined;
  isPlatformAdmin: boolean;
  hasProviderContext: boolean;
}): boolean {
  if (pathname.startsWith('/app/admin/')) return context.isPlatformAdmin;
  if (pathname.startsWith('/app/provider')) return context.hasProviderContext;
  if (/^\/app\/(living|buildings)\/discovery$/.test(pathname)) return true;
  if (Boolean(getWorkspaceTypeForPath(pathname)) || ['/app/workspace/members', '/app/audit-logs', '/app/intelligence', '/app/intelligence/actions'].includes(pathname)) {
    return canShowWorkspaceNavigation(pathname, context.workspace);
  }
  return true;
}
