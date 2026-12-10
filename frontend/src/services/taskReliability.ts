import type { WorkspaceResourceState } from './workspaceDataLoading';
import type { WorkspaceType } from '../types';

export type TaskPageLoadState = 'loading' | 'empty' | 'success' | 'error';

export function getTaskPageLoadState(
  resource: WorkspaceResourceState | undefined,
  workspaceId: string,
  workspaceType: WorkspaceType,
): TaskPageLoadState {
  if (!resource || resource.workspaceId !== workspaceId || resource.workspaceType !== workspaceType) {
    return 'loading';
  }
  return resource.status;
}

export function getTaskActionErrorMessage(error: unknown, fallback: string): string {
  const candidate = error as { response?: { data?: { message?: unknown } }; message?: unknown } | null;
  const message = candidate?.response?.data?.message ?? candidate?.message;
  if (Array.isArray(message)) return message.filter((item) => typeof item === 'string').join(', ') || fallback;
  return typeof message === 'string' && message.trim() ? message : fallback;
}

export function isTaskMutationWorkspaceCurrent(
  requestWorkspaceId: string,
  activeWorkspaceId: string,
): boolean {
  return Boolean(requestWorkspaceId && requestWorkspaceId === activeWorkspaceId);
}

export interface PendingTaskActionRef {
  current: string | null;
}

export interface TaskActionResult<T> {
  started: boolean;
  success: boolean;
  value?: T;
  error?: unknown;
}

export async function runExclusiveTaskAction<T>(
  pendingRef: PendingTaskActionRef,
  actionId: string,
  setPending: (actionId: string | null) => void,
  action: () => Promise<T>,
): Promise<TaskActionResult<T>> {
  if (pendingRef.current !== null) return { started: false, success: false };

  pendingRef.current = actionId;
  setPending(actionId);
  try {
    return { started: true, success: true, value: await action() };
  } catch (error) {
    return { started: true, success: false, error };
  } finally {
    if (pendingRef.current === actionId) {
      pendingRef.current = null;
      setPending(null);
    }
  }
}
