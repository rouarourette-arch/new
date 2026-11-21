import { PlatformAdminGuard } from './platform-admin.guard.js';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';

describe('PlatformAdminGuard', () => {
  let guard: PlatformAdminGuard;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      platformAdmin: {
        findUnique: vi.fn(),
      },
    };

    guard = new PlatformAdminGuard(mockPrisma);
  });

  function createMockContext(user: any): ExecutionContext {
    const request = { user };
    return {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as any;
  }

  it('allows access to registered platform administrators', async () => {
    mockPrisma.platformAdmin.findUnique.mockResolvedValue({
      id: 'admin-1',
      adminLevel: 'SUPERADMIN',
      userId: 'user-admin',
    });

    const ctx = createMockContext({ id: 'user-admin' });
    const canActivate = await guard.canActivate(ctx);

    expect(canActivate).toBe(true);
    const req = ctx.switchToHttp().getRequest();
    expect(req.platformAdmin).toBeDefined();
  });

  it('rejects ordinary workspace owners/managers who are not platform admins', async () => {
    mockPrisma.platformAdmin.findUnique.mockResolvedValue(null);

    const ctx = createMockContext({ id: 'workspace-owner' });
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('rejects unauthenticated requests without user payload', async () => {
    const ctx = createMockContext(null);
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });
});

