import 'reflect-metadata';
import { ForbiddenException } from '@nestjs/common';
import { MaintenanceController } from './maintenance.controller.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { PERMISSIONS_KEY } from '../../common/decorators/require-permissions.decorator.js';

describe('GET interventions read permission', () => {
  const required = Reflect.getMetadata(
    PERMISSIONS_KEY,
    MaintenanceController.prototype.findAllInterventions,
  ) as string[];

  it('uses the read permission and keeps update permission separate', () => {
    expect(required).toEqual(['interventions:read']);
    expect(required).not.toContain('interventions:update');
  });

  it.each([
    ['OWNER', ['interventions:read', 'interventions:update']],
    ['MANAGER', ['interventions:read', 'interventions:assign']],
    ['RESIDENT', ['interventions:read']],
  ])('allows %s through its read permission', async (_role, permissions) => {
    const guard = new PermissionsGuard(
      { getAllAndOverride: () => required } as never,
      {} as never,
    );
    const context = {
      getHandler: () => MaintenanceController.prototype.findAllInterventions,
      getClass: () => MaintenanceController,
      switchToHttp: () => ({
        getRequest: () => ({
          user: { id: 'user-1', isPlatformAdmin: false },
          params: { workspaceId: 'building-1' },
          workspacePermissions: permissions,
        }),
      }),
    } as never;
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });

  it('does not grant generic Provider roles read access from their update permission', async () => {
    const guard = new PermissionsGuard(
      { getAllAndOverride: () => required } as never,
      {} as never,
    );
    const context = {
      getHandler: () => MaintenanceController.prototype.findAllInterventions,
      getClass: () => MaintenanceController,
      switchToHttp: () => ({
        getRequest: () => ({
          user: { id: 'provider-1', isPlatformAdmin: false },
          params: { workspaceId: 'building-1' },
          workspacePermissions: ['interventions:update'],
        }),
      }),
    } as never;
    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });
});
