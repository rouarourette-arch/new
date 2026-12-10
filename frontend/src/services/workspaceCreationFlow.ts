import type { Workspace } from '../types';
import type { CreateWorkspaceDTO } from './workspaceService';

export interface WorkspaceCreationFlow {
  create: (input: CreateWorkspaceDTO) => Promise<Workspace>;
  refresh: () => Promise<Workspace[]>;
  select: (workspaceId: string) => Promise<void>;
}

export function getWorkspaceDashboardPath(workspace: Pick<Workspace, 'type' | 'role'>): string {
  if (workspace.role === 'PROVIDER') return '/app/provider';
  return workspace.type === 'BUILDING' ? '/app/buildings' : '/app/living';
}

/** Create through the API, verify the authoritative membership list, then select. */
export async function createAndActivateWorkspace(
  input: CreateWorkspaceDTO,
  flow: WorkspaceCreationFlow,
): Promise<Workspace> {
  const created = await flow.create(input);
  let workspaces: Workspace[];
  try {
    workspaces = await flow.refresh();
  } catch {
    throw new Error('Workspace created, but your workspace list could not be refreshed. Retry the workspace list before continuing.');
  }

  const verified = workspaces.find((workspace) => workspace.id === created.id);
  if (!verified) {
    throw new Error('Workspace created, but it is not available in your active memberships yet. Refresh and try again.');
  }
  if (verified.type !== created.type) {
    throw new Error('Workspace created, but its type did not match the workspace list. Refresh and try again.');
  }

  try {
    await flow.select(verified.id);
  } catch {
    throw new Error('Workspace created, but it could not be selected. Retry workspace selection to continue.');
  }
  return verified;
}
