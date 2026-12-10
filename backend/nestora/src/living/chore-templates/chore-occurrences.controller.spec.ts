import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import {
  ChoreOccurrencesController,
  ChoreOccurrencesWorkspaceGuard,
} from './chore-occurrences.controller.js';

describe('ChoreOccurrencesController authorization', () => {
  const permissionGuard = new PermissionsGuard(new Reflector(), {} as never);
  const workspaceGuard = new ChoreOccurrencesWorkspaceGuard();

  const request = (role: string, permissions: string[]) => ({
    user: { id: 'member-1', isPlatformAdmin: false },
    workspaceRole: role,
    workspace: { household: { workspaceId: 'living-1' }, building: null },
    workspacePermissions: permissions,
  });

  const contextFor = (method: keyof ChoreOccurrencesController, req: ReturnType<typeof request>) => ({
    getHandler: () => ChoreOccurrencesController.prototype[method],
    getClass: () => ChoreOccurrencesController,
    switchToHttp: () => ({ getRequest: () => req }),
  }) as never;

  it.each(['OWNER', 'ROOMMATE'])('%s can list occurrences with expenses:view', async (role) => {
    const req = request(role, ['expenses:view']);
    expect(workspaceGuard.canActivate(contextFor('findAll', req))).toBe(true);
    await expect(permissionGuard.canActivate(contextFor('findAll', req))).resolves.toBe(true);
  });

  it('denies PROVIDER and Building workspace occurrence access', async () => {
    const provider = request('PROVIDER', ['expenses:view', 'tasks:update_status']);
    expect(() => workspaceGuard.canActivate(contextFor('findAll', provider))).toThrow(ForbiddenException);

    const building = request('OWNER', ['expenses:view']);
    building.workspace = { household: null, building: { workspaceId: 'building-1' } } as never;
    expect(() => workspaceGuard.canActivate(contextFor('findAll', building))).toThrow(ForbiddenException);
  });

  it('requires tasks:update_status for complete and cancel operations', async () => {
    for (const method of ['complete', 'cancel'] as const) {
      await expect(permissionGuard.canActivate(contextFor(method, request('OWNER', ['tasks:update_status']))))
        .resolves.toBe(true);
      await expect(permissionGuard.canActivate(contextFor(method, request('ROOMMATE', []))))
        .rejects.toThrow(ForbiddenException);
    }
  });
});
