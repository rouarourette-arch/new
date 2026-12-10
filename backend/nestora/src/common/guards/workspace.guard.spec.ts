import { WorkspaceGuard } from './workspace.guard.js';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

describe('WorkspaceGuard', () => {
  let guard: WorkspaceGuard;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      workspace: {
        findUnique: vi.fn(),
      },
      membership: {
        findUnique: vi.fn(),
      },
    };
    guard = new WorkspaceGuard(mockPrisma);
  });

  const createMockContext = (req: any) =>
    ({
      switchToHttp: () => ({
        getRequest: () => req,
      }),
    }) as any;

  it('throws UnauthorizedException if user is missing', async () => {
    const ctx = createMockContext({
      params: { id: 'ws-1' },
      headers: {},
    });

    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('throws BadRequestException if workspaceId is missing from all locations', async () => {
    const ctx = createMockContext({
      user: { id: 'user-1' },
      params: {},
      headers: {},
    });

    await expect(guard.canActivate(ctx)).rejects.toThrow(BadRequestException);
  });

  it('allows Platform Admins and attaches wildcard permissions', async () => {
    const mockWorkspace = {
      id: 'ws-1',
      name: 'Admin Workspace',
      building: null,
      household: null,
    };
    mockPrisma.workspace.findUnique.mockResolvedValue(mockWorkspace);

    const req: any = {
      user: { id: 'admin-1', isPlatformAdmin: true },
      params: { id: 'ws-1' },
      headers: {},
    };
    const ctx = createMockContext(req);

    const allowed = await guard.canActivate(ctx);
    expect(allowed).toBe(true);
    expect(req.workspace).toBe(mockWorkspace);
    expect(req.workspaceRole).toBe('PLATFORM_ADMIN');
    expect(req.workspacePermissions).toEqual(['*']);
  });

  it('throws NotFoundException for Platform Admin if workspace does not exist', async () => {
    mockPrisma.workspace.findUnique.mockResolvedValue(null);

    const ctx = createMockContext({
      user: { id: 'admin-1', isPlatformAdmin: true },
      params: { id: 'non-existent' },
      headers: {},
    });

    await expect(guard.canActivate(ctx)).rejects.toThrow(NotFoundException);
  });

  it('requires Platform Admins to have active membership before entering a private household', async () => {
    mockPrisma.workspace.findUnique.mockResolvedValue({
      id: 'home-1',
      name: 'Private household',
      building: null,
      household: { workspaceId: 'home-1' },
    });
    mockPrisma.membership.findUnique.mockResolvedValue(null);

    const ctx = createMockContext({
      user: { id: 'admin-1', isPlatformAdmin: true },
      params: { workspaceId: 'home-1' },
      headers: {},
    });

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('allows active members and attaches workspace context, role, and permissions', async () => {
    const mockWorkspace = {
      id: 'ws-1',
      name: 'Building A',
      status: 'ACTIVE',
    };
    mockPrisma.membership.findUnique.mockResolvedValue({
      id: 'mem-1',
      status: 'ACTIVE',
      workspace: mockWorkspace,
      role: {
        name: 'OWNER',
        permissions: [{ code: 'workspace:view' }, { code: 'workspace:edit' }],
      },
    });

    const req: any = {
      user: { id: 'user-1', isPlatformAdmin: false },
      headers: { 'x-workspace-id': 'ws-1' },
      params: {},
    };
    const ctx = createMockContext(req);

    const allowed = await guard.canActivate(ctx);
    expect(allowed).toBe(true);
    expect(req.workspace).toBe(mockWorkspace);
    expect(req.workspaceRole).toBe('OWNER');
    expect(req.workspacePermissions).toEqual(['workspace:view', 'workspace:edit']);
  });

  it('throws ForbiddenException if user is not an active member in the workspace', async () => {
    mockPrisma.membership.findUnique.mockResolvedValue(null);

    const ctx = createMockContext({
      user: { id: 'user-2', isPlatformAdmin: false },
      params: { workspaceId: 'ws-secret' },
      headers: {},
    });

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('blocks normal members from unavailable workspaces', async () => {
    mockPrisma.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE',
      workspace: { id: 'ws-1', status: 'SUSPENDED' },
      role: { name: 'OWNER', permissions: [] },
    });

    const ctx = createMockContext({
      user: { id: 'user-1', isPlatformAdmin: false },
      params: { id: 'ws-1' },
      headers: {},
    });

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });
});

