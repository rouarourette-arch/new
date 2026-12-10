import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RemindersAccessGuard } from './reminders-access.guard.js';

describe('Reminders route permissions', () => {
  const context = (request: any) => ({
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => ({}),
    getClass: () => ({}),
  }) as any;
  let reflector: any;
  let guard: PermissionsGuard;

  beforeEach(() => {
    reflector = { getAllAndOverride: vi.fn() };
    guard = new PermissionsGuard(reflector as Reflector, {} as any);
  });

  it.each(['OWNER', 'ROOMMATE'])('%s with reminders:manage can manage reminders', async (role) => {
    reflector.getAllAndOverride.mockReturnValue(['reminders:manage']);
    await expect(guard.canActivate(context({ user: { id: 'member-1' }, workspacePermissions: ['reminders:manage'] }))).resolves.toBe(true);
    expect(new RemindersAccessGuard().canActivate(context({ workspaceRole: role, workspace: { household: {} } }))).toBe(true);
  });

  it('blocks PROVIDER even if finance/reminder permissions are accidentally granted', () => {
    const request = { workspaceRole: 'PROVIDER', workspace: { household: {} }, workspacePermissions: ['reminders:manage', 'expenses:view'] };
    expect(() => new RemindersAccessGuard().canActivate(context(request))).toThrow(ForbiddenException);
  });

  it('blocks users without reminders:manage from mutations', async () => {
    reflector.getAllAndOverride.mockReturnValue(['reminders:manage']);
    await expect(guard.canActivate(context({ user: { id: 'member-1' }, workspacePermissions: ['expenses:view'] }))).rejects.toThrow(ForbiddenException);
  });

  it('blocks non-Living workspace contexts', () => {
    expect(() => new RemindersAccessGuard().canActivate(context({ workspaceRole: 'OWNER', workspace: { household: null } }))).toThrow(ForbiddenException);
  });
});
