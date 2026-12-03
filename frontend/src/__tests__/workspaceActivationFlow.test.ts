import { describe, expect, it, vi } from 'vitest';
import { refreshAndSelectWorkspace } from '../services/workspaceActivationFlow';
import type { Workspace } from '../types';

const livingMembership: Workspace = {
  id: 'workspace-living',
  name: 'Verified Living Workspace',
  type: 'LIVING',
  role: 'ROOMMATE',
  permissions: ['workspace:view'],
};

describe('verified workspace activation refresh', () => {
  it('refreshes invitation acceptance memberships before selecting the confirmed workspace', async () => {
    const events: string[] = [];
    const result = await refreshAndSelectWorkspace('workspace-living', 'LIVING', {
      refresh: async () => { events.push('refresh'); return [livingMembership]; },
      select: async (id) => { events.push(`select:${id}`); },
    });
    expect(result).toEqual(livingMembership);
    expect(events).toEqual(['refresh', 'select:workspace-living']);
  });

  it('refreshes approved Join Request access and does not select without an active backend membership', async () => {
    const select = vi.fn(async () => {});
    await expect(refreshAndSelectWorkspace('approved-target', undefined, {
      refresh: async () => [],
      select,
    })).rejects.toThrow('Active membership is not available yet');
    expect(select).not.toHaveBeenCalled();
  });

  it('rejects a destination whose backend workspace type differs from the invitation', async () => {
    const select = vi.fn(async () => {});
    await expect(refreshAndSelectWorkspace('workspace-living', 'BUILDING', {
      refresh: async () => [livingMembership],
      select,
    })).rejects.toThrow('workspace type did not match');
    expect(select).not.toHaveBeenCalled();
  });
});
