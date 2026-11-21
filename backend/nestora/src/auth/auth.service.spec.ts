import { ConflictException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { Prisma } from '../../../generated/prisma/client.js';
import { AuthService } from './auth.service.js';

describe('AuthService.register', () => {
  const createdUser = {
    id: '34f7d1f2-832d-4c17-a5a2-e0aefcce26d2',
    fullName: 'Nadia Ben Ali',
    email: 'nadia@example.com',
    passwordHash: 'hashed-password',
    phone: '+21600000000',
    avatar: null,
    createdAt: new Date('2026-11-04T00:00:00.000Z'),
    isActive: true,
  };

  function createTransaction() {
    return {
      user: { create: vi.fn().mockResolvedValue(createdUser) },
      auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-id' }) },
    };
  }

  it('creates the user, account settings and audit entry, then signs a token', async () => {
    const transaction = createTransaction();
    const prisma = {
      $transaction: vi.fn(async (callback: (tx: typeof transaction) => Promise<unknown>) => callback(transaction)),
    };
    const jwt = { signAsync: vi.fn().mockResolvedValue('signed-token') };
    const service = new AuthService(prisma as never, jwt as never);

    const result = await service.register({
      fullName: ' Nadia Ben Ali ',
      email: ' NADIA@example.com ',
      password: 'strong-password',
      phone: ' +21600000000 ',
    });

    expect(transaction.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fullName: 'Nadia Ben Ali',
          email: 'nadia@example.com',
          phone: '+21600000000',
          accountSettings: {
            create: {
              language: 'en',
              theme: 'system',
              emailNotifications: true,
              pushNotifications: true,
            },
          },
        }),
      }),
    );
    expect(transaction.auditLog.create).toHaveBeenCalledOnce();
    expect(result.accessToken).toBe('signed-token');
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('creates user with initial LIVING workspace and assigns OWNER membership', async () => {
    const createdWorkspace = {
      id: 'ws-living-id',
      name: 'Sunny Co-Living',
      status: 'ACTIVE',
      household: { id: 'household-id', name: 'Sunny Co-Living' },
    };
    const transaction = {
      user: { create: vi.fn().mockResolvedValue(createdUser) },
      auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-id' }) },
      role: { findFirst: vi.fn().mockResolvedValue({ id: 'owner-role-id', name: 'OWNER' }) },
      workspace: { create: vi.fn().mockResolvedValue(createdWorkspace) },
      membership: { create: vi.fn().mockResolvedValue({ id: 'membership-id' }) },
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (tx: typeof transaction) => Promise<unknown>) => callback(transaction)),
    };
    const jwt = { signAsync: vi.fn().mockResolvedValue('signed-token') };
    const service = new AuthService(prisma as never, jwt as never);

    const result = await service.register({
      fullName: 'Nadia Ben Ali',
      email: 'nadia@example.com',
      password: 'strong-password',
      communityType: 'LIVING',
      workspaceName: 'Sunny Co-Living',
    });

    expect(transaction.workspace.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: 'Sunny Co-Living',
          household: { create: expect.objectContaining({ name: 'Sunny Co-Living' }) },
        }),
      }),
    );
    expect(transaction.membership.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: createdUser.id,
        workspaceId: 'ws-living-id',
        roleId: 'owner-role-id',
        status: 'ACTIVE',
      }),
    });
    expect(result.workspace).toEqual({
      id: 'ws-living-id',
      name: 'Sunny Co-Living',
      type: 'LIVING',
    });
  });

  it('creates user with initial BUILDING workspace and assigns OWNER membership', async () => {
    const createdWorkspace = {
      id: 'ws-building-id',
      name: 'Redwood Tower',
      status: 'ACTIVE',
      building: { id: 'building-id', address: '12 Main St', city: 'Tunis', numberOfFloors: 5 },
    };
    const transaction = {
      user: { create: vi.fn().mockResolvedValue(createdUser) },
      auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-id' }) },
      role: { findFirst: vi.fn().mockResolvedValue({ id: 'owner-role-id', name: 'OWNER' }) },
      workspace: { create: vi.fn().mockResolvedValue(createdWorkspace) },
      membership: { create: vi.fn().mockResolvedValue({ id: 'membership-id' }) },
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (tx: typeof transaction) => Promise<unknown>) => callback(transaction)),
    };
    const jwt = { signAsync: vi.fn().mockResolvedValue('signed-token') };
    const service = new AuthService(prisma as never, jwt as never);

    const result = await service.register({
      fullName: 'Amine Mansour',
      email: 'amine@example.com',
      password: 'strong-password',
      communityType: 'BUILDING',
      workspaceName: 'Redwood Tower',
      address: '12 Main St',
      city: 'Tunis',
      numberOfFloors: 5,
    });

    expect(transaction.workspace.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: 'Redwood Tower',
          building: {
            create: expect.objectContaining({
              address: '12 Main St',
              city: 'Tunis',
              numberOfFloors: 5,
            }),
          },
        }),
      }),
    );
    expect(result.workspace).toEqual({
      id: 'ws-building-id',
      name: 'Redwood Tower',
      type: 'BUILDING',
    });
  });

  it('returns a conflict error when email already exists', async () => {
    const duplicateError = new Prisma.PrismaClientKnownRequestError('duplicate', {
      code: 'P2002',
      clientVersion: '7.10.1',
    });
    const prisma = {
      $transaction: vi.fn().mockRejectedValue(duplicateError),
    };
    const service = new AuthService(prisma as never, { signAsync: vi.fn() } as never);

    await expect(
      service.register({
        fullName: 'Nadia Ben Ali',
        email: 'nadia@example.com',
        password: 'strong-password',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('AuthService.login', () => {
  let passwordHash: string;

  beforeEach(async () => {
    passwordHash = await bcrypt.hash('strong-password', 12);
  });

  describe('AuthService.logout', () => {
    it('records logout for a valid session token', async () => {
      const prisma = { auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-id' }) } };
      const jwt = {
        verifyAsync: vi.fn().mockResolvedValue({
          sub: '34f7d1f2-832d-4c17-a5a2-e0aefcce26d2',
          email: 'nadia@example.com',
        }),
      };
      const service = new AuthService(prisma as never, jwt as never);

      await service.logout('valid-token');

      expect(prisma.auditLog.create).toHaveBeenCalledWith({
        data: {
          action: 'USER_LOGOUT',
          entityType: 'USER',
          entityId: '34f7d1f2-832d-4c17-a5a2-e0aefcce26d2',
          userId: '34f7d1f2-832d-4c17-a5a2-e0aefcce26d2',
        },
      });
    });

    it('does nothing when no session token is present', async () => {
      const prisma = { auditLog: { create: vi.fn() } };
      const service = new AuthService(prisma as never, { verifyAsync: vi.fn() } as never);

      await service.logout();

      expect(prisma.auditLog.create).not.toHaveBeenCalled();
    });
  });

  function activeUser() {
    return {
      id: '34f7d1f2-832d-4c17-a5a2-e0aefcce26d2',
      fullName: 'Nadia Ben Ali',
      email: 'nadia@example.com',
      passwordHash,
      phone: '+21600000000',
      avatar: null,
      createdAt: new Date('2026-11-04T00:00:00.000Z'),
      isActive: true,
    };
  }

  it('authenticates a valid active user and creates a login audit entry', async () => {
    const user = activeUser();
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue(user) },
      auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-id' }) },
    };
    const jwt = { signAsync: vi.fn().mockResolvedValue('signed-token') };
    const service = new AuthService(prisma as never, jwt as never);

    const result = await service.login({
      email: ' NADIA@example.com ',
      password: 'strong-password',
    });

    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { email: 'nadia@example.com' } });
    expect(prisma.auditLog.create).toHaveBeenCalledOnce();
    expect(result.accessToken).toBe('signed-token');
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('rejects invalid credentials without creating an audit entry', async () => {
    const user = activeUser();
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue(user) },
      auditLog: { create: vi.fn() },
    };
    const service = new AuthService(prisma as never, { signAsync: vi.fn() } as never);

    await expect(
      service.login({ email: 'nadia@example.com', password: 'wrong-password' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('rejects inactive users', async () => {
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ ...activeUser(), isActive: false }) },
      auditLog: { create: vi.fn() },
    };
    const service = new AuthService(prisma as never, { signAsync: vi.fn() } as never);

    await expect(
      service.login({ email: 'nadia@example.com', password: 'strong-password' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
