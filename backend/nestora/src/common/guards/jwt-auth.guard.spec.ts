import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard.js';

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;
  let jwtService: { verifyAsync: ReturnType<typeof vi.fn> };
  let reflector: { getAllAndOverride: ReturnType<typeof vi.fn> };
  let prisma: { user: { findUnique: ReturnType<typeof vi.fn> } };

  beforeEach(() => {
    jwtService = { verifyAsync: vi.fn() };
    reflector = { getAllAndOverride: vi.fn() };
    prisma = { user: { findUnique: vi.fn() } };
    guard = new JwtAuthGuard(jwtService as never, reflector as never, prisma as never);
  });

  function createMockContext(request: { cookies?: Record<string, string>; headers?: Record<string, string> }): ExecutionContext {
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
  });

  it('throws UnauthorizedException when no token is present', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    const context = createMockContext({});

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('authenticates user from cookie', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verifyAsync.mockResolvedValue({ sub: 'user-1', email: 'user@test.com' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      fullName: 'Test User',
      email: 'user@test.com',
      isActive: true,
    });

    const request = { cookies: { nestora_session: 'valid-cookie-token' } };
    const context = createMockContext(request);

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
    expect((request as Record<string, unknown>).user).toEqual(expect.objectContaining({ id: 'user-1' }));
  });

  it('authenticates user from Bearer authorization header', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verifyAsync.mockResolvedValue({ sub: 'user-1', email: 'user@test.com' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      fullName: 'Test User',
      email: 'user@test.com',
      isActive: true,
    });

    const request = { headers: { authorization: 'Bearer mobile-jwt-token' } };
    const context = createMockContext(request);

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
    expect(jwtService.verifyAsync).toHaveBeenCalledWith('mobile-jwt-token');
  });

  it('throws UnauthorizedException if account is inactive', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verifyAsync.mockResolvedValue({ sub: 'user-1', email: 'user@test.com' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      isActive: false,
    });

    const request = { cookies: { nestora_session: 'valid-token' } };
    const context = createMockContext(request);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

