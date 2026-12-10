import { ForbiddenException } from '@nestjs/common';
import { ApartmentsManagementGuard } from './apartments-management.guard.js';

describe('ApartmentsManagementGuard', () => {
  const guard = new ApartmentsManagementGuard();
  const contextFor = (workspaceRole: string) => ({
    switchToHttp: () => ({ getRequest: () => ({ workspaceRole }) }),
  }) as any;

  it.each(['OWNER', 'MANAGER'])('allows %s', (role) => {
    expect(guard.canActivate(contextFor(role))).toBe(true);
  });

  it.each(['RESIDENT', 'PROVIDER', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER'])('denies %s', (role) => {
    expect(() => guard.canActivate(contextFor(role))).toThrow(ForbiddenException);
  });
});
