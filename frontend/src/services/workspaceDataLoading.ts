import type { Workspace, WorkspaceType } from '../types';

export interface WorkspaceResourceState {
  workspaceId: string;
  workspaceType: WorkspaceType;
  status: 'loading' | 'success' | 'empty' | 'error';
  message?: string;
}

export interface WorkspaceSelectionResolution {
  workspaceId: string | null;
  invalidPreferredId: boolean;
}

export function getWorkspaceResourceKind(workspace: Pick<Workspace, 'type' | 'role'>): WorkspaceType | 'NONE' {
  return workspace.role === 'PROVIDER' ? 'NONE' : workspace.type;
}

export function resolveWorkspaceSelection(
  workspaces: Workspace[],
  persistedId: string | null | undefined,
  currentId: string | null | undefined,
): WorkspaceSelectionResolution {
  const preferredId = persistedId || currentId || '';
  if (preferredId) {
    return {
      workspaceId: workspaces.some((workspace) => workspace.id === preferredId) ? preferredId : null,
      invalidPreferredId: !workspaces.some((workspace) => workspace.id === preferredId),
    };
  }
  return { workspaceId: workspaces[0]?.id ?? null, invalidPreferredId: false };
}

export async function loadScopedResource<T>(args: {
  name: string;
  workspaceId: string;
  workspaceType: WorkspaceType;
  load: () => Promise<T[]>;
  isCurrent: () => boolean;
  onData: (records: T[]) => void;
  onState: (state: WorkspaceResourceState) => void;
  onError: (error: unknown) => void;
}): Promise<void> {
  const { name, workspaceId, workspaceType, load, isCurrent, onData, onState, onError } = args;
  const state = (status: WorkspaceResourceState['status'], message?: string): WorkspaceResourceState => ({
    workspaceId,
    workspaceType,
    status,
    ...(message ? { message } : {}),
  });
  if (!isCurrent()) return;
  onState(state('loading'));
  try {
    const records = await load();
    if (!isCurrent()) return;
    if (!Array.isArray(records)) throw new Error(`The ${name} response is invalid.`);
    onData(records);
    onState(state(records.length === 0 ? 'empty' : 'success'));
  } catch (error) {
    if (!isCurrent()) return;
    const message = `${name} could not be loaded.`;
    onState(state('error', message));
    onError(error);
  }
}
