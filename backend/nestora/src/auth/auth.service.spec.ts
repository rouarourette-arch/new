
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Prisma } from '../../../generated/prisma/client.js';
import { AuthService } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';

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
      userSession: {
        create: vi.fn().mockResolvedValue({ id: 'session-id' }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-id' }),
      },
    };
  }

  it('creates the user, account settings, session and audit entry, then signs a token', async () => {
    const transaction = createTransaction();

    const prisma = {
      $transaction: vi.fn(
        async (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    };

    const jwt = {
      signAsync: vi.fn().mockResolvedValue('signed-token'),
    };

    const service = new AuthService(prisma as never, jwt as never);

    const result = await service.register({
      fullName: ' Nadia Ben Ali ',
      email: ' NADIA@example.com ',
      password: 'strong-password',
      phone: ' +21600000000 ',
      onboardingJourney: 'BUILDINGS_MEMBER',
    });

    expect(transaction.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fullName: 'Nadia Ben Ali',
          email: 'nadia@example.com',
          phone: '+21600000000',
          onboardingJourney: 'BUILDINGS_MEMBER',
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

    expect(transaction.userSession.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: createdUser.id,
          tokenId: expect.any(String),
          expiresAt: expect.any(Date),
        }),
      }),
    );

    expect(transaction.auditLog.create).toHaveBeenCalledOnce();

    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        sub: createdUser.id,
        email: createdUser.email,
        sid: expect.any(String),
      }),
    );

    expect(result.accessToken).toBe('signed-token');
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(result).not.toHaveProperty('workspace');
  });

  it('normalizes email consistently by trimming and lowercasing', async () => {
    const transaction = createTransaction();

    const prisma = {
      $transaction: vi.fn(
        async (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    };

    const jwt = {
      signAsync: vi.fn().mockResolvedValue('signed-token'),
    };

    const service = new AuthService(prisma as never, jwt as never);

    await service.register({
      fullName: 'Nadia Ben Ali',
      email: '  Nadia.BenAli@EXAMPLE.COM  ',
      password: 'strong-password',
    });

    expect(transaction.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'nadia.benali@example.com',
        }),
      }),
    );
  });

  it('validates matching confirmPassword successfully', async () => {
    const transaction = createTransaction();

    const prisma = {
      $transaction: vi.fn(
        async (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    };

    const jwt = {
      signAsync: vi.fn().mockResolvedValue('signed-token'),
    };

    const service = new AuthService(prisma as never, jwt as never);

    const result = await service.register({
      fullName: 'Nadia Ben Ali',
      email: 'nadia@example.com',
      password: 'strong-password',
      confirmPassword: 'strong-password',
    });

    expect(result.accessToken).toBe('signed-token');
    expect(transaction.user.create).toHaveBeenCalled();
  });

  it('rejects registration when confirmPassword does not match password', async () => {
    const prisma = {
      $transaction: vi.fn(),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.register({
        fullName: 'Nadia Ben Ali',
        email: 'nadia@example.com',
        password: 'strong-password',
        confirmPassword: 'mismatching-password',
      }),
    ).rejects.toThrow('Passwords do not match');

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('does not create any workspace or assign roles even if workspace metadata is provided', async () => {
    const transaction = {
      ...createTransaction(),
      workspace: { create: vi.fn() },
      role: { findFirst: vi.fn() },
      membership: { create: vi.fn() },
    };

    const prisma = {
      $transaction: vi.fn(
        async (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    };

    const jwt = {
      signAsync: vi.fn().mockResolvedValue('signed-token'),
    };

    const service = new AuthService(prisma as never, jwt as never);

    const result = await service.register({
      fullName: 'Nadia Ben Ali',
      email: 'nadia@example.com',
      password: 'strong-password',
      communityType: 'BUILDING',
      workspaceName: 'Redwood Tower',
      address: '12 Main St',
      city: 'Tunis',
      numberOfFloors: 5,
    });

    expect(transaction.user.create).toHaveBeenCalled();
    expect(transaction.userSession.create).toHaveBeenCalled();
    expect(transaction.workspace.create).not.toHaveBeenCalled();
    expect(transaction.role.findFirst).not.toHaveBeenCalled();
    expect(transaction.membership.create).not.toHaveBeenCalled();
    expect(result).not.toHaveProperty('workspace');
    expect(result.user).toBeDefined();
    expect(result.accessToken).toBe('signed-token');
  });

  it('enforces a 24-hour expiration on the created user session', async () => {
    const transaction = createTransaction();

    const prisma = {
      $transaction: vi.fn(
        async (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    };

    const jwt = {
      signAsync: vi.fn().mockResolvedValue('signed-token'),
    };

    const service = new AuthService(prisma as never, jwt as never);

    const before = Date.now();
    await service.register({
      fullName: 'Nadia Ben Ali',
      email: 'nadia@example.com',
      password: 'strong-password',
    });
    const after = Date.now();

    expect(transaction.userSession.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: createdUser.id,
          expiresAt: expect.any(Date),
        }),
      }),
    );

    const calledExpiresAt: Date =
      transaction.userSession.create.mock.calls[0][0].data.expiresAt;
    const diffMs = calledExpiresAt.getTime() - before;
    const expectedMs = 24 * 60 * 60 * 1000;
    expect(diffMs).toBeGreaterThanOrEqual(expectedMs - 1000);
    expect(diffMs).toBeLessThanOrEqual(expectedMs + (after - before) + 1000);
  });

  it('rejects an empty email', async () => {
    const prisma = {
      $transaction: vi.fn(),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.register({
        fullName: 'Nadia Ben Ali',
        email: '   ',
        password: 'strong-password',
      }),
    ).rejects.toThrow('Email is required');

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects an empty password', async () => {
    const prisma = {
      $transaction: vi.fn(),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.register({
        fullName: 'Nadia Ben Ali',
        email: 'nadia@example.com',
        password: '',
      }),
    ).rejects.toThrow('Password is required');

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('returns a conflict error when email already exists', async () => {
    const duplicateError =
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: '7.10.1',
      });

    const prisma = {
      $transaction: vi.fn().mockRejectedValue(duplicateError),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.register({
        fullName: 'Nadia Ben Ali',
        email: 'nadia@example.com',
        password: 'strong-password',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects an empty full name', async () => {
    const prisma = {
      $transaction: vi.fn(),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.register({
        fullName: '   ',
        email: 'nadia@example.com',
        password: 'strong-password',
      }),
    ).rejects.toThrow('Full name is required');

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects passwords exceeding 72 UTF-8 bytes', async () => {
    const prisma = {
      $transaction: vi.fn(),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.register({
        fullName: 'Nadia Ben Ali',
        email: 'nadia@example.com',
        password: 'a'.repeat(73),
      }),
    ).rejects.toThrow('Password must not exceed 72 bytes');

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('AuthService.login', () => {
  let passwordHash: string;

  beforeEach(async () => {
    passwordHash = await bcrypt.hash('strong-password', 12);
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

  function createLoginTransaction() {
    return {
      userSession: {
        upsert: vi.fn().mockResolvedValue({ id: 'session-id' }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-id' }),
      },
    };
  }

  it('authenticates a valid active user, replaces the session and creates a login audit entry', async () => {
    const user = activeUser();
    const transaction = createLoginTransaction();

    const prisma = {
      user: {
      findUnique: vi.fn().mockResolvedValue({ ...user, platformAdmin: { id: 'admin-1' } }),
      },
      $transaction: vi.fn(
        async (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    };

    const jwt = {
      signAsync: vi.fn().mockResolvedValue('signed-token'),
    };

    const service = new AuthService(prisma as never, jwt as never);

    const result = await service.login({
      email: ' NADIA@example.com ',
      password: 'strong-password',
    });

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'nadia@example.com' },
      include: { platformAdmin: { select: { id: true } } },
    });

    expect(transaction.userSession.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: user.id },
        create: expect.objectContaining({
          userId: user.id,
          tokenId: expect.any(String),
          expiresAt: expect.any(Date),
        }),
        update: expect.objectContaining({
          tokenId: expect.any(String),
          expiresAt: expect.any(Date),
        }),
      }),
    );

    expect(transaction.auditLog.create).toHaveBeenCalledOnce();

    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        sub: user.id,
        email: user.email,
        sid: expect.any(String),
      }),
    );

    expect(result.accessToken).toBe('signed-token');
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(result.user.platformAdmin).toBe(true);
    expect(result.user.isPlatformAdmin).toBe(true);
  });

  it('rejects invalid credentials without creating a session or audit entry', async () => {
    const user = activeUser();

    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(user),
      },
      $transaction: vi.fn(),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.login({
        email: 'nadia@example.com',
        password: 'wrong-password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects inactive users without creating a session', async () => {
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          ...activeUser(),
          isActive: false,
        }),
      },
      $transaction: vi.fn(),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.login({
        email: 'nadia@example.com',
        password: 'strong-password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects missing email or missing password with generic unauthorized error', async () => {
    const service = new AuthService(
      {} as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.login({
        email: '',
        password: 'strong-password',
      }),
    ).rejects.toThrow('Invalid email or password');

    await expect(
      service.login({
        email: 'nadia@example.com',
        password: '',
      }),
    ).rejects.toThrow('Invalid email or password');
  });

  it('rejects non-existent users with generic unauthorized error', async () => {
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      $transaction: vi.fn(),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.login({
        email: 'nonexistent@example.com',
        password: 'strong-password',
      }),
    ).rejects.toThrow('Invalid email or password');

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('AuthService.logout', () => {
  const userId = '34f7d1f2-832d-4c17-a5a2-e0aefcce26d2';

  function validPayload(sid = 'session-id') {
    return {
      sub: userId,
      email: 'nadia@example.com',
      sid,
    };
  }

  it('revokes the current session and records logout', async () => {
    const prisma = {
      userSession: {
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-id' }),
      },
    };

    const jwt = {
      verifyAsync: vi.fn().mockResolvedValue(validPayload()),
    };

    const service = new AuthService(prisma as never, jwt as never);

    await service.logout('valid-token');

    expect(prisma.userSession.deleteMany).toHaveBeenCalledWith({
      where: {
        userId,
        tokenId: 'session-id',
      },
    });

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        action: 'USER_LOGOUT',
        entityType: 'USER',
        entityId: userId,
        userId,
      },
    });
  });

  it('does not revoke a newer session when an old token logs out', async () => {
    const prisma = {
      userSession: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-id' }),
      },
    };

    const jwt = {
      verifyAsync: vi.fn().mockResolvedValue(validPayload('old-session-id')),
    };

    const service = new AuthService(prisma as never, jwt as never);

    await service.logout('old-token');

    expect(prisma.userSession.deleteMany).toHaveBeenCalledWith({
      where: {
        userId,
        tokenId: 'old-session-id',
      },
    });
  });

  it('does nothing when no session token is present', async () => {
    const prisma = {
      userSession: {
        deleteMany: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    const jwt = {
      verifyAsync: vi.fn(),
    };

    const service = new AuthService(prisma as never, jwt as never);

    await service.logout();

    expect(prisma.userSession.deleteMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
    expect(jwt.verifyAsync).not.toHaveBeenCalled();
  });

  it('ignores invalid or expired tokens', async () => {
    const prisma = {
      userSession: {
        deleteMany: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    const jwt = {
      verifyAsync: vi.fn().mockRejectedValue(new Error('Invalid token')),
    };

    const service = new AuthService(prisma as never, jwt as never);

    await expect(
      service.logout('invalid-token'),
    ).resolves.toBeUndefined();

    expect(prisma.userSession.deleteMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('propagates database errors when revoking a session', async () => {
    const databaseError = new Error('Database unavailable');

    const prisma = {
      userSession: {
        deleteMany: vi.fn().mockRejectedValue(databaseError),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    const jwt = {
      verifyAsync: vi.fn().mockResolvedValue(validPayload()),
    };

    const service = new AuthService(prisma as never, jwt as never);

    await expect(
      service.logout('valid-token'),
    ).rejects.toThrow('Database unavailable');

    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('propagates database errors when recording logout', async () => {
    const databaseError = new Error('Database unavailable');

    const prisma = {
      userSession: {
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      auditLog: {
        create: vi.fn().mockRejectedValue(databaseError),
      },
    };

    const jwt = {
      verifyAsync: vi.fn().mockResolvedValue(validPayload()),
    };

    const service = new AuthService(prisma as never, jwt as never);

    await expect(
      service.logout('valid-token'),
    ).rejects.toThrow('Database unavailable');
  });
});

describe('RegisterDto validation', () => {
  it('passes validation when fullName, email, password, and confirmPassword match', async () => {
    const dto = plainToInstance(RegisterDto, {
      fullName: 'Nadia Ben Ali',
      email: 'nadia@example.com',
      password: 'StrongPassword123',
      confirmPassword: 'StrongPassword123',
    });

    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('passes validation when confirmPassword is omitted', async () => {
    const dto = plainToInstance(RegisterDto, {
      fullName: 'Nadia Ben Ali',
      email: 'nadia@example.com',
      password: 'StrongPassword123',
    });

    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('fails validation when confirmPassword does not match password', async () => {
    const dto = plainToInstance(RegisterDto, {
      fullName: 'Nadia Ben Ali',
      email: 'nadia@example.com',
      password: 'StrongPassword123',
      confirmPassword: 'DifferentPassword123',
    });

    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    const confirmPasswordError = errors.find(
      (e) => e.property === 'confirmPassword',
    );
    expect(confirmPasswordError).toBeDefined();
    expect(confirmPasswordError?.constraints).toHaveProperty('Match');
  });

  it('fails validation when fullName is empty', async () => {
    const dto = plainToInstance(RegisterDto, {
      fullName: '   ',
      email: 'nadia@example.com',
      password: 'StrongPassword123',
    });

    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    const fullNameError = errors.find((e) => e.property === 'fullName');
    expect(fullNameError).toBeDefined();
  });

  it('fails validation when email is invalid', async () => {
    const dto = plainToInstance(RegisterDto, {
      fullName: 'Nadia Ben Ali',
      email: 'invalid-email',
      password: 'StrongPassword123',
    });

    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    const emailError = errors.find((e) => e.property === 'email');
    expect(emailError).toBeDefined();
  });

  it('fails validation when password lacks requirements', async () => {
    const dto = plainToInstance(RegisterDto, {
      fullName: 'Nadia Ben Ali',
      email: 'nadia@example.com',
      password: 'alllowercase',
    });

    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    const passwordError = errors.find((e) => e.property === 'password');
    expect(passwordError).toBeDefined();
  });
});

describe('AuthService.forgotPassword', () => {
  it('returns generic response when email does not exist without creating token', async () => {
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      $transaction: vi.fn(),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    const res = await service.forgotPassword({
      email: 'nonexistent@example.com',
    });

    expect(res.message).toContain('If an account with this email exists');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('generates a hashed token and records audit log for active user', async () => {
    const user = {
      id: 'user-1',
      email: 'nadia@example.com',
      isActive: true,
    };

    const tx = {
      passwordResetToken: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
        create: vi.fn().mockResolvedValue({ id: 'prt-1' }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-1' }),
      },
    };

    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(user),
      },
      $transaction: vi.fn(
        async (cb: (transaction: typeof tx) => Promise<unknown>) => cb(tx),
      ),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
      { send: vi.fn().mockResolvedValue(undefined) } as never,
    );

    const res = await service.forgotPassword({
      email: ' NADIA@example.com ',
    });

    expect(res.message).toContain('If an account with this email exists');
    expect(tx.passwordResetToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
    expect(tx.passwordResetToken.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user-1',
          tokenHash: expect.any(String),
          expiresAt: expect.any(Date),
        }),
      }),
    );
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        action: 'PASSWORD_RESET_REQUESTED',
        entityType: 'USER',
        entityId: 'user-1',
        userId: 'user-1',
      },
    });
  });

  it('returns generic response for inactive user without generating token', async () => {
    const user = {
      id: 'user-1',
      email: 'nadia@example.com',
      isActive: false,
    };

    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(user),
      },
      $transaction: vi.fn(),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    const res = await service.forgotPassword({
      email: 'nadia@example.com',
    });

    expect(res.message).toContain('If an account with this email exists');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('keeps a generic response and removes the unusable token when SMTP delivery fails', async () => {
    const user = {
      id: 'user-1',
      email: 'nadia@example.com',
      isActive: true,
    };
    let storedTokenHash = '';
    const transaction = {
      passwordResetToken: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
        create: vi.fn().mockImplementation(async ({ data }) => {
          storedTokenHash = data.tokenHash;
          return { id: 'prt-1' };
        }),
      },
      auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-1' }) },
    };
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue(user) },
      passwordResetToken: {
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: vi.fn(
        async (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    };
    const send = vi.fn().mockRejectedValue(new Error('SMTP unavailable'));
    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
      { send } as never,
    );

    const result = await service.forgotPassword({
      email: 'nadia@example.com',
    });

    const rawToken = send.mock.calls[0][0].token as string;
    expect(storedTokenHash).toBe(
      createHash('sha256').update(rawToken).digest('hex'),
    );
    expect(result.message).toBe(
      'If an account with this email exists, password reset instructions may arrive shortly.',
    );
    expect(result).not.toHaveProperty('token');
    expect(result.message).not.toContain(rawToken);
    expect(prisma.passwordResetToken.deleteMany).toHaveBeenCalledWith({
      where: { tokenHash: storedTokenHash },
    });
  });
});

describe('AuthService.forgotPassword development behavior', () => {
  it('keeps a persisted token after unavailable SMTP and exposes no raw token in the generic response', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const tx = {
      passwordResetToken: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
        create: vi.fn().mockResolvedValue({ id: 'reset-token-id' }),
      },
      auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-id' }) },
    };
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ id: 'user-1', email: 'nadia@example.com', isActive: true }) },
      passwordResetToken: {
        deleteMany: vi.fn(),
        findFirst: vi.fn().mockResolvedValue({ tokenHash: 'stored-token-hash' }),
      },
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)),
    };
    const mailer = {
      send: vi.fn().mockRejectedValue(new Error('SMTP unavailable')),
      getDevelopmentResetUrl: vi.fn().mockResolvedValue('http://localhost:3001/mail/local-only-token'),
    };
    const service = new AuthService(prisma as never, { signAsync: vi.fn() } as never, mailer as never);
    try {
      const response = await service.forgotPassword({ email: 'nadia@example.com' });
      expect(response).toEqual({ message: 'If an account with this email exists, password reset instructions may arrive shortly.' });
      expect(tx.passwordResetToken.create).toHaveBeenCalledOnce();
      expect(prisma.passwordResetToken.deleteMany).not.toHaveBeenCalled();
      await expect(service.getDevelopmentPasswordResetUrl('nadia@example.com')).resolves.toBe('http://localhost:3001/mail/local-only-token');
      expect(prisma.passwordResetToken.findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ userId: 'user-1', expiresAt: { gt: expect.any(Date) } }),
        select: { tokenHash: true },
      }));
      expect(mailer.getDevelopmentResetUrl).toHaveBeenCalledWith('nadia@example.com', 'stored-token-hash');
      expect(response).not.toHaveProperty('token');
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe('AuthService.resetPassword', () => {
  it('resets password, consumes token, and invalidates all existing user sessions', async () => {
    const tokenRecord = {
      id: 'token-rec-1',
      userId: 'user-1',
      tokenHash: 'hashed-token',
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    };

    const tx = {
      user: {
        update: vi.fn().mockResolvedValue({ id: 'user-1' }),
      },
      passwordResetToken: {
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      userSession: {
        deleteMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-1' }),
      },
    };

    const prisma = {
      passwordResetToken: {
        findUnique: vi.fn().mockResolvedValue(tokenRecord),
      },
      $transaction: vi.fn(
        async (cb: (transaction: typeof tx) => Promise<unknown>) => cb(tx),
      ),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    const res = await service.resetPassword({
      token: 'raw-secret-token',
      password: 'NewStrongPassword123!',
      confirmPassword: 'NewStrongPassword123!',
    });

    expect(res.message).toContain('Password has been reset successfully');
    expect(tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: expect.objectContaining({
          passwordHash: expect.any(String),
        }),
      }),
    );
    expect(tx.passwordResetToken.deleteMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'token-rec-1', tokenHash: expect.any(String), expiresAt: expect.objectContaining({ gt: expect.any(Date) }) }),
    }));
    expect(tx.passwordResetToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', id: { not: 'token-rec-1' } },
    });
    expect(tx.userSession.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        action: 'PASSWORD_RESET_COMPLETED',
        entityType: 'USER',
        entityId: 'user-1',
        userId: 'user-1',
      },
    });
  });

  it('rejects a concurrent second use after the reset token claim is lost', async () => {
    const tokenRecord = {
      id: 'token-rec-1',
      userId: 'user-1',
      tokenHash: createHash('sha256').update('raw-secret-token').digest('hex'),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    };
    const tx = {
      user: { update: vi.fn() },
      passwordResetToken: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
      userSession: { deleteMany: vi.fn() },
      auditLog: { create: vi.fn() },
    };
    const prisma = {
      passwordResetToken: { findUnique: vi.fn().mockResolvedValue(tokenRecord) },
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx)),
    };
    const service = new AuthService(prisma as never, { signAsync: vi.fn() } as never);

    await expect(service.resetPassword({ token: 'raw-secret-token', password: 'NewStrongPassword123!', confirmPassword: 'NewStrongPassword123!' })).rejects.toThrow('Invalid or expired password reset token');
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tx.userSession.deleteMany).not.toHaveBeenCalled();
  });

  it('rejects with BadRequestException when reset token is invalid or does not exist', async () => {
    const prisma = {
      passwordResetToken: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      $transaction: vi.fn(),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.resetPassword({
        token: 'invalid-token',
        password: 'NewStrongPassword123!',
        confirmPassword: 'NewStrongPassword123!',
      }),
    ).rejects.toThrow('Invalid or expired password reset token');

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects with BadRequestException and consumes token when token is expired', async () => {
    const expiredRecord = {
      id: 'token-rec-1',
      userId: 'user-1',
      tokenHash: 'hashed-token',
      expiresAt: new Date(Date.now() - 60 * 1000),
    };

    const prisma = {
      passwordResetToken: {
        findUnique: vi.fn().mockResolvedValue(expiredRecord),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: vi.fn(),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.resetPassword({
        token: 'expired-token',
        password: 'NewStrongPassword123!',
        confirmPassword: 'NewStrongPassword123!',
      }),
    ).rejects.toThrow('Invalid or expired password reset token');

    expect(prisma.passwordResetToken.deleteMany).toHaveBeenCalledWith({
      where: { id: 'token-rec-1' },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects with BadRequestException when password confirmation does not match', async () => {
    const service = new AuthService(
      {} as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.resetPassword({
        token: 'valid-token',
        password: 'NewStrongPassword123!',
        confirmPassword: 'DifferentPassword123!',
      }),
    ).rejects.toThrow('Passwords do not match');
  });

  it('rejects with BadRequestException when password exceeds 72 bytes', async () => {
    const service = new AuthService(
      {} as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.resetPassword({
        token: 'valid-token',
        password: 'A'.repeat(73),
        confirmPassword: 'A'.repeat(73),
      }),
    ).rejects.toThrow('Password must not exceed 72 bytes');
  });
});

describe('AuthService.validatePasswordResetToken', () => {
  const rawToken = 'reset-token-for-validation';
  const tokenHash = createHash('sha256').update(rawToken).digest('hex');

  it('validates a live token by hash without consuming it or returning its hash', async () => {
    const findUnique = vi.fn().mockResolvedValue({ expiresAt: new Date(Date.now() + 60_000) });
    const deleteMany = vi.fn();
    const service = new AuthService({ passwordResetToken: { findUnique, deleteMany } } as never, {} as never);
    await expect(service.validatePasswordResetToken({ token: rawToken })).resolves.toEqual({ valid: true });
    expect(findUnique).toHaveBeenCalledWith({ where: { tokenHash }, select: { expiresAt: true } });
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it('returns invalid for missing, unknown, and expired tokens without deleting token records', async () => {
    const findUnique = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ expiresAt: new Date(Date.now() - 1) });
    const deleteMany = vi.fn();
    const service = new AuthService({ passwordResetToken: { findUnique, deleteMany } } as never, {} as never);
    await expect(service.validatePasswordResetToken({ token: '' })).resolves.toEqual({ valid: false });
    await expect(service.validatePasswordResetToken({ token: rawToken })).resolves.toEqual({ valid: false });
    await expect(service.validatePasswordResetToken({ token: rawToken })).resolves.toEqual({ valid: false });
    expect(findUnique).toHaveBeenCalledTimes(2);
    expect(deleteMany).not.toHaveBeenCalled();
  });
});

describe('AuthService.changePassword', () => {
  it('changes password and invalidates previous sessions for authenticated user', async () => {
    const currentPasswordHash = await bcrypt.hash('CurrentPass123!', 12);
    const user = {
      id: 'user-1',
      email: 'nadia@example.com',
      passwordHash: currentPasswordHash,
      isActive: true,
    };

    const tx = {
      user: {
        update: vi.fn().mockResolvedValue({ id: 'user-1' }),
      },
      userSession: {
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-1' }),
      },
    };

    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(user),
      },
      $transaction: vi.fn(
        async (cb: (transaction: typeof tx) => Promise<unknown>) => cb(tx),
      ),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    const res = await service.changePassword('user-1', {
      currentPassword: 'CurrentPass123!',
      newPassword: 'BrandNewPass123!',
      confirmPassword: 'BrandNewPass123!',
    });

    expect(res.message).toContain('Password changed successfully');
    expect(tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: expect.objectContaining({
          passwordHash: expect.any(String),
        }),
      }),
    );
    expect(tx.userSession.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        action: 'PASSWORD_CHANGED',
        entityType: 'USER',
        entityId: 'user-1',
        userId: 'user-1',
      },
    });
  });

  it('rejects with BadRequestException when current password is incorrect', async () => {
    const currentPasswordHash = await bcrypt.hash('ActualPass123!', 12);
    const user = {
      id: 'user-1',
      email: 'nadia@example.com',
      passwordHash: currentPasswordHash,
      isActive: true,
    };

    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(user),
      },
      $transaction: vi.fn(),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.changePassword('user-1', {
        currentPassword: 'WrongPass123!',
        newPassword: 'BrandNewPass123!',
        confirmPassword: 'BrandNewPass123!',
      }),
    ).rejects.toThrow('Current password is incorrect');

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects with BadRequestException when new password equals current password', async () => {
    const currentPasswordHash = await bcrypt.hash('SamePass123!', 12);
    const user = {
      id: 'user-1',
      email: 'nadia@example.com',
      passwordHash: currentPasswordHash,
      isActive: true,
    };

    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(user),
      },
      $transaction: vi.fn(),
    };

    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.changePassword('user-1', {
        currentPassword: 'SamePass123!',
        newPassword: 'SamePass123!',
        confirmPassword: 'SamePass123!',
      }),
    ).rejects.toThrow('New password must be different from current password');

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects with BadRequestException when confirmation does not match new password', async () => {
    const service = new AuthService(
      {} as never,
      { signAsync: vi.fn() } as never,
    );

    await expect(
      service.changePassword('user-1', {
        currentPassword: 'CurrentPass123!',
        newPassword: 'BrandNewPass123!',
        confirmPassword: 'MismatchingPass123!',
      }),
    ).rejects.toThrow('Passwords do not match');
  });
});
