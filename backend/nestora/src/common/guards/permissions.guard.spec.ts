
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { WorkspaceGuard } from './workspace.guard.js';

describe('WorkspaceGuard', () => {
  let guard: WorkspaceGuard;
  let prisma: {
    workspace: {
      findUnique: ReturnType<typeof vi.fn>;
    };
    workspaceMember: {
      findUnique: ReturnType<typeof vi.fn>;
    };
  };

  const createMockContext = (request: any) =>
    ({
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    }) as any;

  beforeEach(() => {
    prisma = {
      workspace: {
        findUnique: vi.fn(),
      },
      workspaceMember: {
        findUnique: vi.fn(),
      },
    };

    guard = new WorkspaceGuard(prisma as any);
  });

  it('allows Platform Admins and attaches wildcard permissions', async () => {
    const workspace = {
      id: 'ws-1',
      name: 'Nestora Workspace',
      status: 'ACTIVE',
    };

    prisma.workspace.findUnique.mockResolvedValue(workspace);

    const request: any = {
      user: {
        id: 'admin-1',
        isPlatformAdmin: true,
      },
      params: {
        workspaceId: 'ws-1',
      },
      headers: {},
    };

    const result = await guard.canActivate(createMockContext(request));

    expect(result).toBe(true);
    expect(prisma.workspace.findUnique).toHaveBeenCalledWith({
      where: { id: 'ws-1' },
      include: {
        building: true,
        household: true,
      },
    });
    expect(request.workspace).toEqual(workspace);
    expect(request.workspaceMembership).toBeNull();
    expect(request.workspaceRole).toBe('PLATFORM_ADMIN');
    expect(request.workspacePermissions).toEqual(['*']);
  });

  it('throws NotFoundException for Platform Admin if workspace does not exist', async () => {
    prisma.workspace.findUnique.mockResolvedValue(null);

    const request: any = {
      user: {
        id: 'admin-1',
        isPlatformAdmin: true,
      },
      params: {
        workspaceId: 'non-existent',
      },
      headers: {},
    };

    await expect(
      guard.canActivate(createMockContext(request)),
    ).rejects.toThrow(NotFoundException);
  });

  it('throws UnauthorizedException if user is missing', async () => {
    const request: any = {
      params: {
        workspaceId: 'ws-1',
      },
      headers: {},
    };

    await expect(
      guard.canActivate(createMockContext(request)),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('throws BadRequestException if workspace ID is missing', async () => {
    const request: any = {
      user: {
        id: 'user-1',
        isPlatformAdmin: false,
      },
      params: {},
      headers: {},
      body: {},
      query: {},
    };

    await expect(
      guard.canActivate(createMockContext(request)),
    ).rejects.toThrow(BadRequestException);
  });

  it('resolves workspace ID from x-workspace-id header', async () => {
    const workspace = {
      id: 'ws-1',
      name: 'Nestora Workspace',
      status: 'ACTIVE',
    };

    const membership = {
      id: 'membership-1',
      status: 'ACTIVE',
      role: {
        name: 'OWNER',
        permissions: [{ name: 'workspace.read' }],
      },
      workspace,
    };

    prisma.workspaceMember.findUnique.mockResolvedValue(membership);

    const request: any = {
      user: {
        id: 'user-1',
        isPlatformAdmin: false,
      },
      params: {},
      headers: {
        'x-workspace-id': 'ws-1',
      },
      body: {},
      query: {},
    };

    const result = await guard.canActivate(createMockContext(request));

    expect(result).toBe(true);
    expect(prisma.workspaceMember.findUnique).toHaveBeenCalledWith({
      where: {
        userId_workspaceId: {
          userId: 'user-1',
          workspaceId: 'ws-1',
        },
      },
      include: {
        workspace: {
          include: {
            building: true,
            household: true,
          },
        },
        role: {
          include: {
            permissions: true,
          },
        },
      },
    });
    expect(request.workspace).toEqual(workspace);
    expect(request.workspaceMembership).toEqual(membership);
    expect(request.workspaceRole).toBe('OWNER');
    expect(request.workspacePermissions).toEqual(['workspace.read']);
  });

  it('throws ForbiddenException if membership does not exist', async () => {
    prisma.workspaceMember.findUnique.mockResolvedValue(null);

    const request: any = {
      user: {
        id: 'user-1',
        isPlatformAdmin: false,
      },
      params: {
        workspaceId: 'ws-1',
      },
      headers: {},
      body: {},
      query: {},
    };

    await expect(
      guard.canActivate(createMockContext(request)),
    ).rejects.toThrow(ForbiddenException);
  });

  it('throws ForbiddenException if membership is not active', async () => {
    prisma.workspaceMember.findUnique.mockResolvedValue({
      id: 'membership-1',
      status: 'SUSPENDED',
      role: {
        name: 'OWNER',
        permissions: [{ name: 'workspace.read' }],
      },
      workspace: {
        id: 'ws-1',
      },
    });

    const request: any = {
      user: {
        id: 'user-1',
        isPlatformAdmin: false,
      },
      params: {
        workspaceId: 'ws-1',
      },
      headers: {},
      body: {},
      query: {},
    };

    await expect(
      guard.canActivate(createMockContext(request)),
    ).rejects.toThrow(ForbiddenException);
  });
});
