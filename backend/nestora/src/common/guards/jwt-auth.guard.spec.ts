
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard.js';

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;

  let jwtService: {
    verifyAsync: ReturnType<typeof vi.fn>;
  };

  let reflector: {
    getAllAndOverride: ReturnType<typeof vi.fn>;
  };

  let prisma: {
    userSession: {
      findUnique: ReturnType<typeof vi.fn>;
    };
    user: {
      findUnique: ReturnType<typeof vi.fn>;
    };
  };

  const validPayload = {
    sub: 'user-1',
    email: 'user@test.com',
    sid: 'session-1',
  };

  const validSession = {
    id: 'session-record-1',
    userId: 'user-1',
    tokenId: 'session-1',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  };

  const activeUser = {
    id: 'user-1',
    fullName: 'Test User',
    email: 'user@test.com',
    phone: null,
    avatar: null,
    createdAt: new Date(),
    isActive: true,
    platformAdmin: false,
  };

  beforeEach(() => {
    jwtService = {
      verifyAsync: vi.fn(),
    };

    reflector = {
      getAllAndOverride: vi.fn(),
    };

    prisma = {
      userSession: {
        findUnique: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
      },
    };

    guard = new JwtAuthGuard(
      jwtService as never,
      reflector as never,
      prisma as never,
    );

    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verifyAsync.mockResolvedValue(validPayload);
    prisma.userSession.findUnique.mockResolvedValue(validSession);
    prisma.user.findUnique.mockResolvedValue(activeUser);
  });

  function createMockContext(
    request: {
      cookies?: Record<string, string>;
      headers?: Record<string, string>;
      user?: Record<string, unknown>;
      token?: string;
    },
  ): ExecutionContext {
    return {
      getHandler: vi.fn(),
      getClass: vi.fn(),
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;
  }

  it('allows public routes marked with @Public()', async () => {
    reflector.getAllAndOverride.mockReturnValue(true);

    const context = createMockContext({});

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(jwtService.verifyAsync).not.toHaveBeenCalled();
    expect(prisma.userSession.findUnique).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('throws UnauthorizedException when no token is present', async () => {
    const context = createMockContext({});

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('authenticates user from cookie', async () => {
    const request: Record<string, any> = {
      cookies: {
        nestora_session: 'valid-cookie-token',
      },
    };

    const context = createMockContext(request);

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(jwtService.verifyAsync).toHaveBeenCalledWith(
      'valid-cookie-token',
    );
    expect(prisma.userSession.findUnique).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
    expect(request.user).toEqual(
      expect.objectContaining({
        id: 'user-1',
        isPlatformAdmin: false,
      }),
    );
    expect(request.token).toBe('valid-cookie-token');
  });

  it('authenticates user from Bearer authorization header', async () => {
    const request: Record<string, any> = {
      headers: {
        authorization: 'Bearer mobile-jwt-token',
      },
    };

    const context = createMockContext(request);

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(jwtService.verifyAsync).toHaveBeenCalledWith(
      'mobile-jwt-token',
    );
    expect(request.user).toEqual(
      expect.objectContaining({ id: 'user-1' }),
    );
  });

  it('rejects invalid JWT tokens', async () => {
    jwtService.verifyAsync.mockRejectedValue(new Error('Invalid token'));

    const context = createMockContext({
      cookies: { nestora_session: 'invalid-token' },
    });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(prisma.userSession.findUnique).not.toHaveBeenCalled();
  });

  it('rejects payloads without a valid session ID', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      email: 'user@test.com',
      sid: '',
    });

    const context = createMockContext({
      cookies: { nestora_session: 'valid-token' },
    });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(prisma.userSession.findUnique).not.toHaveBeenCalled();
  });

  it('rejects requests when no active session exists', async () => {
    prisma.userSession.findUnique.mockResolvedValue(null);

    const context = createMockContext({
      cookies: { nestora_session: 'valid-token' },
    });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects an old session after login from another device', async () => {
    prisma.userSession.findUnique.mockResolvedValue({
      ...validSession,
      tokenId: 'new-session-id',
    });

    const context = createMockContext({
      cookies: { nestora_session: 'old-device-token' },
    });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects expired sessions', async () => {
    prisma.userSession.findUnique.mockResolvedValue({
      ...validSession,
      expiresAt: new Date(Date.now() - 60 * 1000),
    });

    const context = createMockContext({
      cookies: { nestora_session: 'expired-token' },
    });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects requests when account is inactive', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...activeUser,
      isActive: false,
    });

    const context = createMockContext({
      cookies: { nestora_session: 'valid-token' },
    });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
