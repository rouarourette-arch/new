import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '../components/ui/Button';
import { TaskResourceNotice } from '../pages/living/LivingTasksPage';
import {
  getTaskActionErrorMessage,
  getTaskPageLoadState,
  isTaskMutationWorkspaceCurrent,
  runExclusiveTaskAction,
} from '../services/taskReliability';
import type { WorkspaceResourceState } from '../services/workspaceDataLoading';

const findButton = (element: React.ReactNode): React.ReactElement<any> | null => {
  if (!React.isValidElement(element)) return null;
  if (element.type === Button) return element;
  const children = React.Children.toArray((element.props as { children?: React.ReactNode }).children);
  for (const child of children) {
    const result = findButton(child);
    if (result) return result;
  }
  return null;
};

describe('Living Tasks frontend reliability', () => {
  const resource = (status: WorkspaceResourceState['status'], workspaceId = 'living-a'): WorkspaceResourceState => ({
    workspaceId,
    workspaceType: 'LIVING',
    status,
  });

  it('keeps loading, successful empty, and failed loading states distinct', () => {
    expect(getTaskPageLoadState(undefined, 'living-a', 'LIVING')).toBe('loading');
    expect(getTaskPageLoadState(resource('loading'), 'living-a', 'LIVING')).toBe('loading');
    expect(getTaskPageLoadState(resource('empty'), 'living-a', 'LIVING')).toBe('empty');
    expect(getTaskPageLoadState(resource('error'), 'living-a', 'LIVING')).toBe('error');
    expect(getTaskPageLoadState(resource('success'), 'living-a', 'LIVING')).toBe('success');
    expect(getTaskPageLoadState(resource('success', 'living-old'), 'living-a', 'LIVING')).toBe('loading');
  });

  it('renders loading, error with retry, and genuine empty notices', async () => {
    const retry = vi.fn(async () => {});
    const loading = renderToStaticMarkup(<TaskResourceNotice state="loading" onRetry={retry} />);
    const error = renderToStaticMarkup(<TaskResourceNotice state="error" onRetry={retry} />);
    const empty = renderToStaticMarkup(<TaskResourceNotice state="empty" onRetry={retry} />);
    expect(loading).toContain('Loading household tasks');
    expect(loading).not.toContain('No tasks have been created');
    expect(error).toContain('Tasks could not be loaded');
    expect(error).toContain('Retry');
    expect(error).not.toContain('No tasks have been created');
    expect(empty).toContain('No tasks have been created');

    const notice = await TaskResourceNotice({ state: 'error', onRetry: retry });
    const button = findButton(notice);
    expect(button).not.toBeNull();
    button?.props.onClick();
    expect(retry).toHaveBeenCalledOnce();
  });

  it.each(['create', 'edit', 'status change', 'delete'])('surfaces %s mutation errors and releases its pending lock', async (kind) => {
    const pending = { current: null as string | null };
    const setPending = vi.fn();
    const result = await runExclusiveTaskAction(pending, kind, setPending, async () => {
      throw new Error(`${kind} failed`);
    });

    expect(result).toMatchObject({ started: true, success: false });
    expect(getTaskActionErrorMessage(result.error, 'Fallback')).toBe(`${kind} failed`);
    expect(pending.current).toBeNull();
    expect(setPending).toHaveBeenNthCalledWith(1, kind);
    expect(setPending).toHaveBeenLastCalledWith(null);
  });

  it('prevents a duplicate action until the first request settles', async () => {
    const pending = { current: null as string | null };
    const setPending = vi.fn();
    let resolveFirst!: (value: string) => void;
    const first = runExclusiveTaskAction(pending, 'save', setPending, () => new Promise<string>((resolve) => {
      resolveFirst = resolve;
    }));

    const duplicate = await runExclusiveTaskAction(pending, 'save', setPending, async () => 'duplicate');
    expect(duplicate).toEqual({ started: false, success: false });
    expect(pending.current).toBe('save');

    resolveFirst('saved');
    await expect(first).resolves.toMatchObject({ started: true, success: true, value: 'saved' });
    expect(pending.current).toBeNull();
  });

  it.each(['create', 'edit', 'status change', 'delete'])('does not commit a stale %s response after switching workspaces', async (kind) => {
    let activeWorkspaceId = 'living-old';
    const capturedWorkspaceId = activeWorkspaceId;
    let resolveMutation!: (value: string) => void;
    const request = new Promise<string>((resolve) => { resolveMutation = resolve; });
    const commit = vi.fn();
    const mutation = request.then((value) => {
      if (isTaskMutationWorkspaceCurrent(capturedWorkspaceId, activeWorkspaceId)) commit(value);
    });

    activeWorkspaceId = 'living-new';
    resolveMutation(`${kind} result from old workspace`);
    await mutation;
    expect(commit).not.toHaveBeenCalled();
    expect(isTaskMutationWorkspaceCurrent('living-new', activeWorkspaceId)).toBe(true);
  });
});
