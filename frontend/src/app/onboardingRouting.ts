import type { Workspace, WorkspaceType } from '../types';

export type OnboardingIntent = 'owner' | 'living-member' | 'buildings-member' | 'provider';

export function resolveAuthenticatedLanding(
  workspaces: Workspace[],
  isPlatformAdmin: boolean,
  intent?: string | null,
  hasProviderAssignments = false,
): string {
  if (isPlatformAdmin) return '/app/admin/monitoring';
  if (workspaces.length > 1) return '/app/workspaces';
  if (workspaces.length === 1) {
    if (workspaces[0].role === 'PROVIDER') return '/app/provider';
    return workspaces[0].type === 'BUILDING' ? '/app/buildings' : '/app/living';
  }
  if (hasProviderAssignments) return '/app/provider/setup';
  const savedJourney = intent?.toUpperCase();
  if (savedJourney === 'OWNER') return '/app/workspaces/create';
  if (savedJourney === 'LIVING_MEMBER') return '/app/living/discovery';
  if (savedJourney === 'BUILDINGS_MEMBER') return '/app/buildings/discovery';
  if (savedJourney === 'PROVIDER') return '/app/provider/setup';
  const routes: Record<OnboardingIntent, string> = {
    owner: '/app/workspaces/create',
    'living-member': '/app/living/discovery',
    'buildings-member': '/app/buildings/discovery',
    provider: '/app/provider/setup',
  };
  return routes[intent as OnboardingIntent] ?? '/welcome';
}

export function resolveLoginRedirect(
  redirectParam?: string | null,
  fromPath?: string | null,
): string | null {
  const candidate = redirectParam || fromPath || '';
  if (
    !candidate.startsWith('/') ||
    candidate.startsWith('//') ||
    candidate.includes('\\') ||
    /[\u0000-\u001f]/.test(candidate) ||
    candidate === '/auth' ||
    candidate.startsWith('/auth/')
  ) {
    return null;
  }
  return candidate;
}

export function hasWorkspaceTypeAccess(
  activeWorkspace: Workspace | null,
  requestedType: WorkspaceType,
): boolean {
  return activeWorkspace?.type === requestedType;
}

export function canOpenDiscoveryRoute(): true {
  return true;
}
