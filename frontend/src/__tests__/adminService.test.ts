import { describe, expect, it, vi } from 'vitest';
import { apiClient } from '../services/apiClient';
import { adminService } from '../services/adminService';

describe('platform admin API response mapping', () => {
  it('reads direct stats and paginated records from verified response shapes', async () => {
    const get = vi.spyOn(apiClient, 'get');
    get.mockResolvedValueOnce({ users: { total: 7, active: 6, inactive: 1 }, workspaces: { total: 3, buildings: 2, households: 1, active: 3, suspended: 0 } });
    get.mockResolvedValueOnce({ items: [{ id: 'w-1', name: 'Building', type: 'BUILDING', status: 'ACTIVE', membersCount: 4 }], total: 1 });
    get.mockResolvedValueOnce({ items: [{ id: 'u-1', fullName: 'Account User', email: 'user@example.test', isPlatformAdmin: true, membershipsCount: 1, isActive: true, createdAt: '2026-01-01T00:00:00.000Z' }], total: 1 });
    get.mockResolvedValueOnce({ items: [{ id: 'a-1', action: 'LOGIN', createdAt: '2026-01-02T00:00:00.000Z', user: { fullName: 'Account User', email: 'user@example.test' } }], total: 1 });

    await expect(adminService.getStats()).resolves.toMatchObject({ users: { total: 7 }, workspaces: { total: 3 } });
    await expect(adminService.getTenants()).resolves.toMatchObject([{ id: 'w-1', type: 'BUILDING', activeUnitsOrRooms: 4 }]);
    await expect(adminService.getUsers()).resolves.toMatchObject([{ id: 'u-1', isPlatformAdmin: true, lastLogin: null }]);
    await expect(adminService.getAuditLogs()).resolves.toMatchObject([{ id: 'a-1', actorEmail: 'user@example.test' }]);

    expect(get).toHaveBeenNthCalledWith(1, '/admin/stats');
    expect(get).toHaveBeenNthCalledWith(2, '/admin/workspaces');
    expect(get).toHaveBeenNthCalledWith(3, '/admin/users');
    expect(get).toHaveBeenNthCalledWith(4, '/admin/audit-logs');
  });

  it('rejects a malformed platform list instead of treating it as empty', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ workspaces: [] });
    await expect(adminService.getWorkspaces()).rejects.toThrow('platform workspaces response is invalid');
  });
});
