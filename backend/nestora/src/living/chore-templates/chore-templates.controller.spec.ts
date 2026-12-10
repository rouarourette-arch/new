import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import {
  ChoreTemplatesController,
  ChoreTemplatesOwnerGuard,
} from './chore-templates.controller.js';

describe('ChoreTemplatesController authorization', () => {
  const ownerGuard = new ChoreTemplatesOwnerGuard();
  const permissionsGuard = new PermissionsGuard(new Reflector(), {} as never);

  const contextFor = (
    handler: keyof ChoreTemplatesController,
    request: Record<string, unknown>,
  ) => ({
    getHandler: () => ChoreTemplatesController.prototype[handler],
    getClass: () => ChoreTemplatesController,
    switchToHttp: () => ({ getRequest: () => request }),
  }) as never;

  it('allows an OWNER in a Living workspace with tasks:create', async () => {
    const request = {
      workspaceRole: 'OWNER',
      workspace: { household: { workspaceId: 'living-1' }, building: null },
      workspacePermissions: ['tasks:create'],
      user: { id: 'owner-1' },
    };
    expect(ownerGuard.canActivate(contextFor('create', request))).toBe(true);
    await expect(permissionsGuard.canActivate(contextFor('create', request))).resolves.toBe(true);
  });

  it.each(['ROOMMATE', 'PROVIDER', 'PLATFORM_ADMIN'])('denies %s even if tasks:create is granted', (role) => {
    const context = contextFor('create', {
      workspaceRole: role,
      workspace: { household: { workspaceId: 'living-1' }, building: null },
      workspacePermissions: ['tasks:create'],
    });
    expect(() => ownerGuard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('denies an OWNER from a Building or workspace without a household', () => {
    for (const workspace of [
      { household: null, building: { workspaceId: 'building-1' } },
      { household: null, building: null },
    ]) {
      const context = contextFor('findAll', { workspaceRole: 'OWNER', workspace });
      expect(() => ownerGuard.canActivate(context)).toThrow(ForbiddenException);
    }
  });

  it('requires the effective tasks:create permission on template endpoints', async () => {
    for (const handler of [
      'create', 'findAll', 'findOne', 'update', 'pause', 'resume', 'archive',
      'getRotationMembers', 'replaceRotationMembers',
    ] as const) {
      const context = contextFor(handler, {
        user: { id: 'owner-1', isPlatformAdmin: false },
        workspacePermissions: [],
      });
      await expect(permissionsGuard.canActivate(context)).rejects.toThrow(ForbiddenException);
    }
  });
});
