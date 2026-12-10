import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../../common/decorators/require-permissions.decorator.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { BillsFinanceGuard } from './bills-finance.guard.js';

describe('Bills route permissions', () => {
  let reflector: any;
  let permissions: PermissionsGuard;
  const context = (request: any) => ({
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => ({}),
    getClass: () => ({}),
  }) as any;

  beforeEach(() => {
    reflector = { getAllAndOverride: vi.fn() };
    permissions = new PermissionsGuard(reflector as Reflector, {} as any);
  });

  it('allows OWNER bill management and ROOMMATE payment recording without granting ROOMMATE bill management', async () => {
    reflector.getAllAndOverride.mockReturnValue(['bills:manage']);
    await expect(permissions.canActivate(context({ user: { id: 'owner' }, workspacePermissions: ['bills:manage', 'payments:record'] }))).resolves.toBe(true);
    await expect(permissions.canActivate(context({ user: { id: 'roommate' }, workspacePermissions: ['payments:record'] }))).rejects.toThrow(ForbiddenException);
    reflector.getAllAndOverride.mockReturnValue(['payments:record']);
    await expect(permissions.canActivate(context({ user: { id: 'roommate' }, workspacePermissions: ['payments:record'] }))).resolves.toBe(true);
  });

  it('blocks PROVIDER access even if a finance permission is accidentally attached', () => {
    const guard = new BillsFinanceGuard();
    expect(() => guard.canActivate(context({ workspaceRole: 'PROVIDER', workspace: { household: {} } }))).toThrow(ForbiddenException);
  });

  it('rejects non-Living workspace contexts', () => {
    const guard = new BillsFinanceGuard();
    expect(() => guard.canActivate(context({ workspaceRole: 'OWNER', workspace: { household: null } }))).toThrow(ForbiddenException);
  });
});
