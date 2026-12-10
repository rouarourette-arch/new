import { ForbiddenException } from '@nestjs/common';
import { WorkspaceOwnerGuard } from './workspace-owner.guard.js';

describe('WorkspaceOwnerGuard', () => {
  const guard = new WorkspaceOwnerGuard();
  const context = (request: any) => ({ switchToHttp: () => ({ getRequest: () => request }) }) as any;

  it.each(['OWNER', 'WORKSPACE_OWNER'])('allows owner role %s', (workspaceRole) => {
    expect(guard.canActivate(context({ workspaceRole, user: { isPlatformAdmin: false } }))).toBe(true);
  });

  it('allows platform administrators', () => {
    expect(guard.canActivate(context({ workspaceRole: 'ROOMMATE', user: { isPlatformAdmin: true } }))).toBe(true);
  });

  it.each(['ROOMMATE', 'WORKSPACE_MANAGER', 'RESIDENT', 'PROVIDER'])('denies non-owner role %s', (workspaceRole) => {
    expect(() => guard.canActivate(context({ workspaceRole, user: { isPlatformAdmin: false } }))).toThrow(ForbiddenException);
  });
});
