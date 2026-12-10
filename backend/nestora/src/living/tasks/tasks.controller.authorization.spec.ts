import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TasksController, TasksWorkspaceRoleGuard } from './tasks.controller.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';

describe('TasksController permission matrix', () => {
  const guard = new PermissionsGuard(new Reflector(), {} as never);
  const roleGuard = new TasksWorkspaceRoleGuard();

  const requestFor = (permissions: string[]) => ({
    user: { id: 'member-id', isPlatformAdmin: false },
    workspacePermissions: permissions,
  });

  const contextFor = (method: keyof TasksController, permissions: string[]) => {
    const request = requestFor(permissions);
    return {
      getHandler: () => TasksController.prototype[method],
      getClass: () => TasksController,
      switchToHttp: () => ({ getRequest: () => request }),
    } as never;
  };

  const allows = async (method: keyof TasksController, permissions: string[]) =>
    guard.canActivate(contextFor(method, permissions));

  it.each([
    ['OWNER', ['expenses:view']],
    ['ROOMMATE', ['expenses:view']],
  ])('%s can list and read tasks through expenses:view', async (_role, permissions) => {
    await expect(allows('findAll', permissions)).resolves.toBe(true);
    await expect(allows('findOne', permissions)).resolves.toBe(true);
  });

  it('denies PROVIDER and a read-only custom role task mutations', async () => {
    for (const permissions of [[], ['expenses:view']]) {
      if (permissions.includes('expenses:view')) {
        await expect(allows('findAll', permissions)).resolves.toBe(true);
      } else {
        await expect(allows('findAll', permissions)).rejects.toThrow(ForbiddenException);
      }
      await expect(allows('create', permissions)).rejects.toThrow(ForbiddenException);
      await expect(allows('update', permissions)).rejects.toThrow(ForbiddenException);
      await expect(allows('updateStatus', permissions)).rejects.toThrow(ForbiddenException);
      await expect(allows('delete', permissions)).rejects.toThrow(ForbiddenException);
    }
  });

  it('denies PROVIDER task access even if a workspace permission is accidentally granted', () => {
    const context = {
      switchToHttp: () => ({ getRequest: () => ({ workspaceRole: 'PROVIDER' }) }),
    } as never;
    expect(() => roleGuard.canActivate(context)).toThrow(ForbiddenException);
    const roommateContext = {
      switchToHttp: () => ({ getRequest: () => ({ workspaceRole: 'ROOMMATE' }) }),
    } as never;
    expect(roleGuard.canActivate(roommateContext)).toBe(true);
  });

  it.each([
    ['OWNER', ['tasks:create', 'tasks:assign', 'tasks:update_status', 'tasks:delete']],
    ['ROOMMATE', ['tasks:create', 'tasks:update_status']],
  ])('%s can create and edit task details', async (_role, permissions) => {
    await expect(allows('create', permissions)).resolves.toBe(true);
    await expect(allows('update', permissions)).resolves.toBe(true);
  });

  it.each([
    ['OWNER', ['tasks:update_status']],
    ['ROOMMATE', ['tasks:update_status']],
  ])('%s can change status through the authorized status endpoint', async (_role, permissions) => {
    await expect(allows('updateStatus', permissions)).resolves.toBe(true);
  });

  it.each([
    ['OWNER', ['tasks:delete']],
    ['ROOMMATE', ['tasks:create', 'tasks:update_status']],
    ['PROVIDER', []],
  ])('%s deletion access follows the effective permission set', async (_role, permissions) => {
    if (permissions.includes('tasks:delete')) {
      await expect(allows('delete', permissions)).resolves.toBe(true);
    } else {
      await expect(allows('delete', permissions)).rejects.toThrow(ForbiddenException);
    }
  });

  it('keeps task creation/edit and status permissions independently composable for custom roles', async () => {
    for (const permissions of [
      ['tasks:create'],
      ['tasks:create', 'tasks:update_status'],
    ]) {
      await expect(allows('create', permissions)).resolves.toBe(true);
      await expect(allows('update', permissions)).resolves.toBe(true);
    }
  });

  it('requires update_status for the dedicated status endpoint', async () => {
    await expect(allows('updateStatus', ['tasks:create'])).rejects.toThrow(ForbiddenException);
    await expect(allows('updateStatus', ['tasks:update_status'])).resolves.toBe(true);
  });

  it('allows deletion only when tasks:delete is granted', async () => {
    await expect(allows('delete', ['tasks:delete'])).resolves.toBe(true);
    await expect(allows('delete', ['tasks:create', 'tasks:update_status'])).rejects.toThrow(ForbiddenException);
  });

  it('supports partial custom roles without inferring capabilities from role names', async () => {
    const taskEditor = ['tasks:create'];
    await expect(allows('create', taskEditor)).resolves.toBe(true);
    await expect(allows('update', taskEditor)).resolves.toBe(true);
    await expect(allows('updateStatus', taskEditor)).rejects.toThrow(ForbiddenException);
    await expect(allows('delete', taskEditor)).rejects.toThrow(ForbiddenException);
  });
});
