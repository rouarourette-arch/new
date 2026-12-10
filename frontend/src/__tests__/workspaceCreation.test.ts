import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/apiClient', () => ({
  apiClient: { post: vi.fn() },
}));

import { apiClient } from '../services/apiClient';
import { workspaceService } from '../services/workspaceService';
import { createAndActivateWorkspace, getWorkspaceDashboardPath } from '../services/workspaceCreationFlow';
import { runWorkspaceCreationOnce, validateWorkspaceCreation } from '../services/workspaceCreationValidation';
import type { Workspace } from '../types';

const apiWorkspace = (type: 'LIVING' | 'BUILDING') => ({
  id: 'workspace-from-api',
  name: 'Nestora Test Workspace',
  type,
  myMembership: { role: 'OWNER', status: 'ACTIVE', permissions: ['workspace:manage'] },
  ...(type === 'BUILDING' ? { building: { address: '1 Main Street', city: 'Paris', numberOfFloors: 4 } } : { household: { name: 'Nestora Test Workspace' } }),
});

const workspace = (type: 'LIVING' | 'BUILDING'): Workspace => ({
  id: 'workspace-from-api',
  name: 'Nestora Test Workspace',
  type,
  role: 'WORKSPACE_OWNER',
});

describe('owner workspace creation', () => {
  beforeEach(() => vi.clearAllMocks());

  it('posts only the verified Living fields and maps the real response', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ workspace: apiWorkspace('LIVING') });

    const created = await workspaceService.createWorkspace({ name: ' Nestora Test Workspace ', type: 'LIVING' });

    expect(apiClient.post).toHaveBeenCalledWith('/workspaces', {
      name: ' Nestora Test Workspace ',
      type: 'LIVING',
    });
    expect(created).toMatchObject({ id: 'workspace-from-api', type: 'LIVING', role: 'WORKSPACE_OWNER' });
  });

  it('posts the verified Buildings fields and maps the real response', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ workspace: apiWorkspace('BUILDING') });

    const created = await workspaceService.createWorkspace({
      name: 'Nestora Test Workspace', type: 'BUILDING', address: '1 Main Street', city: 'Paris', numberOfFloors: 4,
    });

    expect(apiClient.post).toHaveBeenCalledWith('/workspaces', {
      name: 'Nestora Test Workspace', type: 'BUILDING', address: '1 Main Street', city: 'Paris', numberOfFloors: 4,
    });
    expect(created).toMatchObject({ id: 'workspace-from-api', type: 'BUILDING', role: 'WORKSPACE_OWNER' });
  });

  it('shows only type-specific required validation', () => {
    expect(validateWorkspaceCreation({ type: 'LIVING', name: 'Home', description: '', address: '', city: '', floors: '' })).toBeNull();
    expect(validateWorkspaceCreation({ type: 'BUILDING', name: 'Block', description: '', address: '', city: '', floors: '' })).toContain('address');
    expect(validateWorkspaceCreation({ type: 'BUILDING', name: 'Block', description: '', address: '1 Main Street', city: 'Paris', floors: '2.5' })).toContain('whole number');
    expect(validateWorkspaceCreation({ type: 'BUILDING', name: 'Block', description: '', address: '1 Main Street', city: 'Paris', floors: '4' })).toBeNull();
  });

  it('prevents overlapping duplicate submissions', async () => {
    const pending = { current: false };
    let resolveOperation!: () => void;
    const operation = vi.fn(() => new Promise<void>((resolve) => { resolveOperation = resolve; }));

    const first = runWorkspaceCreationOnce(pending, operation);
    const duplicate = await runWorkspaceCreationOnce(pending, operation);
    expect(duplicate.started).toBe(false);
    expect(operation).toHaveBeenCalledTimes(1);
    resolveOperation();
    await expect(first).resolves.toMatchObject({ started: true });
    expect(pending.current).toBe(false);
  });

  it('refreshes, verifies, then selects the backend-created workspace in order', async () => {
    const calls: string[] = [];
    const created = workspace('BUILDING');
    const result = await createAndActivateWorkspace(
      { name: created.name, type: 'BUILDING', address: '1 Main Street', city: 'Paris', numberOfFloors: 4 },
      {
        create: vi.fn(async () => { calls.push('create'); return created; }),
        refresh: vi.fn(async () => { calls.push('refresh'); return [created]; }),
        select: vi.fn(async () => { calls.push('select'); }),
      },
    );
    expect(calls).toEqual(['create', 'refresh', 'select']);
    expect(result).toEqual(created);
    expect(getWorkspaceDashboardPath(result)).toBe('/app/buildings');
    expect(getWorkspaceDashboardPath(workspace('LIVING'))).toBe('/app/living');
    expect(getWorkspaceDashboardPath({ ...workspace('LIVING'), role: 'PROVIDER' })).toBe('/app/provider');
  });

  it('keeps the flow recoverable when refresh, verification, or selection fails', async () => {
    const created = workspace('LIVING');
    const base = { create: vi.fn(async () => created), refresh: vi.fn(async () => [created]), select: vi.fn(async () => {}) };
    await expect(createAndActivateWorkspace({ name: created.name, type: 'LIVING' }, {
      ...base, refresh: vi.fn(async () => { throw new Error('network down'); }),
    })).rejects.toThrow('workspace list could not be refreshed');
    await expect(createAndActivateWorkspace({ name: created.name, type: 'LIVING' }, {
      ...base, refresh: vi.fn(async () => []),
    })).rejects.toThrow('not available in your active memberships');
    await expect(createAndActivateWorkspace({ name: created.name, type: 'LIVING' }, {
      ...base, select: vi.fn(async () => { throw new Error('unauthorized'); }),
    })).rejects.toThrow('could not be selected');
  });

  it('preserves backend creation errors without refreshing or selecting', async () => {
    const refresh = vi.fn(async () => [workspace('LIVING')]);
    const select = vi.fn(async () => {});
    await expect(createAndActivateWorkspace({ name: 'Home', type: 'LIVING' }, {
      create: vi.fn(async () => { throw new Error('Workspace conflict'); }), refresh, select,
    })).rejects.toThrow('Workspace conflict');
    expect(refresh).not.toHaveBeenCalled();
    expect(select).not.toHaveBeenCalled();
  });
});
