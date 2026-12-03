import type { ProviderAssignment, ProviderWorkspace } from './providerService';

export function toggleProviderWorkspaceSelection(
  selected: Map<string, ProviderWorkspace>,
  workspace: ProviderWorkspace,
): Map<string, ProviderWorkspace> {
  const next = new Map(selected);
  if (next.has(workspace.id)) next.delete(workspace.id);
  else next.set(workspace.id, workspace);
  return next;
}

export async function submitSelectedProviderRequests(
  selected: Map<string, ProviderWorkspace>,
  request: (workspaceId: string, message?: string) => Promise<ProviderAssignment>,
  message?: string,
): Promise<PromiseSettledResult<ProviderAssignment>[]> {
  return Promise.allSettled([...selected.values()].map((workspace) => request(workspace.id, message)));
}
