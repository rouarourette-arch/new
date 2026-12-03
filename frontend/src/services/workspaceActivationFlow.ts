import type { Workspace } from '../types';

export interface WorkspaceActivationFlow {
  refresh: () => Promise<Workspace[]>;
  select: (workspaceId: string) => Promise<void>;
}

/** Refresh backend membership state before selecting an invitation or approved request destination. */
export async function refreshAndSelectWorkspace(
  workspaceId: string,
  expectedType: Workspace['type'] | undefined,
  flow: WorkspaceActivationFlow,
): Promise<Workspace> {
  const workspaces = await flow.refresh();
  const workspace = workspaces.find((item) => item.id === workspaceId);
  if (!workspace) throw new Error('Active membership is not available yet. Refresh your workspace access and try again.');
  if (expectedType && workspace.type !== expectedType) {
    throw new Error('The selected workspace type did not match the verified destination.');
  }
  await flow.select(workspace.id);
  return workspace;
}
