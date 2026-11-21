import { PermissionsGuard } from './permissions.guard.js';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

describe('PermissionsGuard', () => {
  let guard: PermissionsGuard;
  let mockReflector: Reflector;
  let mockPrisma: any;

  beforeEach(() => {
    mockReflector = {
      getAllAndOverride: vi.fn(),
    } as any;

    mockPrisma = {
      membership: {
        findUnique: vi.fn(),
      },
    };

    guard = new PermissionsGuard(mockReflector, mockPrisma);
  });

  const createMockContext = (req: any) =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => req,
      }),
    }) as any;

  it('allows access when no permissions are required', async () => {
    vi.mocked(mockReflector.getAllAndOverride).mockReturnValue(undefined);

    const ctx = createMockContext({});
    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
  });

  it('throws UnauthorizedException when user is not present', async () => {
    vi.mocked(mockReflector.getAllAndOverride).mockReturnValue(['workspace:edit']);

    const ctx = createMockContext({ user: null });
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('allows Platform Admins unconditionally', async () => {
    vi.mocked(mockReflector.getAllAndOverride).mockReturnValue(['workspace:edit']);

    const ctx = createMockContext({
      user: { id: 'admin-1', isPlatformAdmin: true },
    });
    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
  });

  it('allows user with matching permissions already on request', async () => {
    vi.mocked(mockReflector.getAllAndOverride).mockReturnValue([
      'workspace:view',
      'workspace:edit',
    ]);

    const ctx = createMockContext({
      user: { id: 'user-1', isPlatformAdmin: false },
      workspacePermissions: ['workspace:view', 'workspace:edit', 'members:view'],
    });

    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
  });

  it('allows user with wildcard permission (*)', async () => {
    vi.mocked(mockReflector.getAllAndOverride).mockReturnValue(['any:permission']);

    const ctx = createMockContext({
      user: { id: 'user-1', isPlatformAdmin: false },
      workspacePermissions: ['*'],
    });

    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
  });

  it('throws ForbiddenException when user is missing required permissions', async () => {
    vi.mocked(mockReflector.getAllAndOverride).mockReturnValue([
      'workspace:edit',
      'roles:customize',
    ]);

    const ctx = createMockContext({
      user: { id: 'user-1', isPlatformAdmin: false },
      workspacePermissions: ['workspace:edit'], // lacks roles:customize
    });

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('resolves permissions from database when not already present on request', async () => {
    vi.mocked(mockReflector.getAllAndOverride).mockReturnValue(['members:invite']);

    mockPrisma.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE',
      role: {
        name: 'MANAGER',
        permissions: [{ code: 'members:invite' }, { code: 'members:view' }],
      },
    });

    const req: any = {
      user: { id: 'user-1', isPlatformAdmin: false },
      params: { workspaceId: 'ws-1' },
      headers: {},
    };
    const ctx = createMockContext(req);

    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
    expect(req.workspacePermissions).toContain('members:invite');
  });
});

