import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { BudgetsController } from './budgets.controller.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';

describe('BudgetsController permissions', () => {
  const canCall = (handler: Function, permissions: string[]) => {
    const guard = new PermissionsGuard(new Reflector(), {} as any);
    const context = {
      getHandler: () => handler,
      getClass: () => BudgetsController,
      switchToHttp: () => ({ getRequest: () => ({ user: { id: 'user-1' }, workspacePermissions: permissions }) }),
    } as any;
    return guard.canActivate(context);
  };

  it('allows household expense viewers to read progress', async () => {
    await expect(canCall(BudgetsController.prototype.findAll, ['expenses:view'])).resolves.toBe(true);
  });

  it('requires cap management for mutations and excludes provider-only permissions from financial reads', async () => {
    await expect(canCall(BudgetsController.prototype.create, ['expenses:view'])).rejects.toBeInstanceOf(ForbiddenException);
    await expect(canCall(BudgetsController.prototype.findAll, ['interventions:update'])).rejects.toBeInstanceOf(ForbiddenException);
    await expect(canCall(BudgetsController.prototype.update, ['budgets:manage'])).resolves.toBe(true);
  });
});
