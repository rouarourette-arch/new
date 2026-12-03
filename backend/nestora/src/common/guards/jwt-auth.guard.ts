
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  sid: string;
}

interface AuthenticatedRequest {
  cookies?: Record<string, string | undefined>;
  headers?: {
    authorization?: string | string[];
  };
  user?: Record<string, unknown>;
  token?: string;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(
      IS_PUBLIC_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (isPublic) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();

    const token = this.extractToken(request);

    if (!token) {
      throw new UnauthorizedException(
        'Authentication token required',
      );
    }

    let payload: AuthTokenPayload;

    try {
      payload = await this.jwtService.verifyAsync<AuthTokenPayload>(
        token,
      );
    } catch {
      throw new UnauthorizedException(
        'Invalid or expired authentication token',
      );
    }

    if (
      !payload ||
      typeof payload.sub !== 'string' ||
      !payload.sub.trim() ||
      typeof payload.email !== 'string' ||
      !payload.email.trim() ||
      typeof payload.sid !== 'string' ||
      !payload.sid.trim()
    ) {
      throw new UnauthorizedException(
        'Invalid authentication token payload',
      );
    }

    // Verify that this JWT belongs to the currently active session.
    const session = await this.prisma.userSession.findUnique({
      where: {
        userId: payload.sub,
      },
    });

    if (
      !session ||
      session.tokenId !== payload.sid ||
      session.expiresAt <= new Date()
    ) {
      throw new UnauthorizedException(
        'Session expired or replaced. Please log in again.',
      );
    }

    // Fetch the latest user state from the database.
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        avatar: true,
        createdAt: true,
        isActive: true,
        onboardingJourney: true,
        platformAdmin: { select: { id: true } },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException(
        'Account not found or inactive',
      );
    }

    const isPlatformAdmin = Boolean(user.platformAdmin);
    request.user = {
      ...user,
      platformAdmin: isPlatformAdmin,
      isPlatformAdmin,
    };

    request.token = token;

    return true;
  }

  private extractToken(
    request: AuthenticatedRequest,
  ): string | undefined {
    // Web: HttpOnly cookie.
    const cookieToken = request.cookies?.nestora_session;

    if (cookieToken?.trim()) {
      return cookieToken.trim();
    }

    // Mobile: Bearer token.
    const rawAuth = request.headers?.authorization;
    const authorization = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;

    if (typeof authorization !== 'string') {
      return undefined;
    }

    const match = authorization.match(/^Bearer\s+(.+)$/i);

    return match?.[1]?.trim() || undefined;
  }
}
