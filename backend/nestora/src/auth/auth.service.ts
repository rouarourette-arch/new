
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';

import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { ValidatePasswordResetTokenDto } from './dto/validate-password-reset-token.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { PasswordResetEmailService } from './password-reset-email.service.js';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  sid: string;
}

const BCRYPT_ROUNDS = 12;
const BCRYPT_MAX_BYTES = 72;
const SESSION_DURATION_MS = 24 * 60 * 60 * 1000;
const RESET_TOKEN_EXPIRATION_MS = 60 * 60 * 1000; // 1 hour

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly passwordResetEmail?: PasswordResetEmailService,
  ) {}

  async register(dto: RegisterDto) {
    const fullName = dto.fullName?.trim();
    const email = dto.email?.trim().toLowerCase();

    if (!fullName) {
      throw new BadRequestException('Full name is required');
    }

    if (!email) {
      throw new BadRequestException('Email is required');
    }

    if (!dto.password) {
      throw new BadRequestException('Password is required');
    }

    if (Buffer.byteLength(dto.password, 'utf8') > BCRYPT_MAX_BYTES) {
      throw new BadRequestException(
        'Password must not exceed 72 bytes',
      );
    }

    if (
      dto.confirmPassword !== undefined &&
      dto.confirmPassword !== dto.password
    ) {
      throw new BadRequestException('Passwords do not match');
    }

    const passwordHash = await bcrypt.hash(
      dto.password,
      BCRYPT_ROUNDS,
    );

    const sessionId = randomUUID();
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

    try {
      const result = await this.prisma.$transaction(
        async (transaction) => {
          const createdUser = await transaction.user.create({
            data: {
              fullName,
              email,
              passwordHash,
              phone: dto.phone?.trim() || null,
              onboardingJourney: dto.onboardingJourney ?? null,
              accountSettings: {
                create: {
                  language: 'en',
                  theme: 'system',
                  emailNotifications: true,
                  pushNotifications: true,
                },
              },
            },
          });

          await transaction.userSession.create({
            data: {
              userId: createdUser.id,
              tokenId: sessionId,
              expiresAt,
            },
          });

          await transaction.auditLog.create({
            data: {
              action: 'USER_REGISTERED',
              entityType: 'USER',
              entityId: createdUser.id,
              userId: createdUser.id,
            },
          });

          return { createdUser };
        },
      );

      const accessToken = await this.createAccessToken(
        result.createdUser.id,
        result.createdUser.email,
        sessionId,
      );

      return {
        user: this.toPublicUser(result.createdUser),
        accessToken,
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An account with this email already exists',
        );
      }

      throw error;
    }
  }

  async login(dto: LoginDto) {
    const email = dto.email?.trim().toLowerCase();

    if (
      !email ||
      !dto.password ||
      Buffer.byteLength(dto.password, 'utf8') > BCRYPT_MAX_BYTES
    ) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { platformAdmin: { select: { id: true } } },
    });

    if (
      !user ||
      !user.isActive ||
      !(await bcrypt.compare(dto.password, user.passwordHash))
    ) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const sessionId = randomUUID();
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

    await this.prisma.$transaction(async (transaction) => {
      await transaction.userSession.upsert({
        where: {
          userId: user.id,
        },
        create: {
          userId: user.id,
          tokenId: sessionId,
          expiresAt,
        },
        update: {
          tokenId: sessionId,
          expiresAt,
        },
      });

      await transaction.auditLog.create({
        data: {
          action: 'USER_LOGIN',
          entityType: 'USER',
          entityId: user.id,
          userId: user.id,
        },
      });
    });

    const accessToken = await this.createAccessToken(
      user.id,
      user.email,
      sessionId,
    );

    return {
      user: this.toPublicUser(user),
      accessToken,
    };
  }

  async logout(token?: string): Promise<void> {
    if (!token) {
      return;
    }

    let payload: AuthTokenPayload;

    try {
      payload =
        await this.jwtService.verifyAsync<AuthTokenPayload>(token);
    } catch {
      return;
    }

    if (
      !payload ||
      typeof payload.sub !== 'string' ||
      !payload.sub.trim() ||
      typeof payload.sid !== 'string' ||
      !payload.sid.trim()
    ) {
      return;
    }

    const performLogout = async (client: {
      userSession: { deleteMany: (args: unknown) => Promise<{ count: number }> };
      auditLog: { create: (args: unknown) => Promise<unknown> };
    }) => {
      const deletedSession = await client.userSession.deleteMany({
        where: {
          userId: payload.sub,
          tokenId: payload.sid,
        },
      });

      if (deletedSession.count > 0) {
        await client.auditLog.create({
          data: {
            action: 'USER_LOGOUT',
            entityType: 'USER',
            entityId: payload.sub,
            userId: payload.sub,
          },
        });
      }
    };

    if (typeof this.prisma.$transaction === 'function') {
      await this.prisma.$transaction(async (tx) => {
        await performLogout(tx as never);
      });
    } else {
      await performLogout(this.prisma as never);
    }
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{ message: string }> {
    const email = dto.email?.trim().toLowerCase();
    const genericResponse = {
      message:
        'If an account with this email exists, password reset instructions may arrive shortly.',
    };

    if (!email) {
      return genericResponse;
    }

    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user || !user.isActive) {
      return genericResponse;
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashResetToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRATION_MS);

    await this.prisma.$transaction(async (tx) => {
      // Enforce single use / single active token by revoking any older pending tokens
      await tx.passwordResetToken.deleteMany({
        where: { userId: user.id },
      });

      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'PASSWORD_RESET_REQUESTED',
          entityType: 'USER',
          entityId: user.id,
          userId: user.id,
        },
      });
    });

    // The raw token is passed only to the SMTP mail transport. It is
    // never persisted, logged, or returned by this API.
    try {
      if (!this.passwordResetEmail) throw new Error('SMTP password reset delivery is unavailable');
      await this.passwordResetEmail.send({
        to: user.email,
        token: rawToken,
        tokenHash,
        expiresAt,
      });
    } catch {
      // Development can retrieve the reset URL from the local-only endpoint.
      // Outside development, do not leave an unusable token when delivery fails.
      if (process.env.NODE_ENV !== 'development') {
        await this.prisma.passwordResetToken.deleteMany({ where: { tokenHash } });
      }
    }

    return genericResponse;
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    if (!dto.token?.trim()) {
      throw new BadRequestException('Reset token is required');
    }

    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match');
    }

    if (Buffer.byteLength(dto.password, 'utf8') > BCRYPT_MAX_BYTES) {
      throw new BadRequestException('Password must not exceed 72 bytes');
    }

    const tokenHash = this.hashResetToken(dto.token);

    const tokenRecord = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    const now = new Date();

    if (!tokenRecord || tokenRecord.expiresAt <= now) {
      if (tokenRecord) {
        await this.prisma.passwordResetToken.deleteMany({
          where: { id: tokenRecord.id },
        });
      }
      throw new BadRequestException(
        'Invalid or expired password reset token',
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordResetToken.deleteMany({
        where: {
          id: tokenRecord.id,
          tokenHash,
          expiresAt: { gt: new Date() },
        },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException(
          'Invalid or expired password reset token',
        );
      }

      await tx.user.update({
        where: { id: tokenRecord.userId },
        data: { passwordHash },
      });

      // Single-use: consume and remove reset token(s)
      await tx.passwordResetToken.deleteMany({
        where: { userId: tokenRecord.userId, id: { not: tokenRecord.id } },
      });

      // Invalidate existing sessions after successful password reset
      await tx.userSession.deleteMany({
        where: { userId: tokenRecord.userId },
      });

      await tx.auditLog.create({
        data: {
          action: 'PASSWORD_RESET_COMPLETED',
          entityType: 'USER',
          entityId: tokenRecord.userId,
          userId: tokenRecord.userId,
        },
      });
    });

    await this.passwordResetEmail?.forgetDevelopmentResetUrl(tokenHash);

    return {
      message:
        'Password has been reset successfully. Please log in with your new password.',
    };
  }

  async getDevelopmentPasswordResetUrl(email: string): Promise<string | null> {
    const normalizedEmail = email?.trim().toLowerCase();
    if (process.env.NODE_ENV !== 'development' || !normalizedEmail) return null;
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, isActive: true },
    });
    if (!user?.isActive) return null;
    const tokenRecord = await this.prisma.passwordResetToken.findFirst({
      where: { userId: user.id, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { tokenHash: true },
    });
    if (!tokenRecord) return null;
    return this.passwordResetEmail?.getDevelopmentResetUrl(normalizedEmail, tokenRecord.tokenHash) ?? null;
  }

  async validatePasswordResetToken(dto: ValidatePasswordResetTokenDto): Promise<{ valid: boolean }> {
    if (!dto.token?.trim()) return { valid: false };
    const tokenHash = this.hashResetToken(dto.token);
    const tokenRecord = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { expiresAt: true },
    });
    return { valid: Boolean(tokenRecord && tokenRecord.expiresAt > new Date()) };
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
  ): Promise<{ message: string }> {
    if (!dto.currentPassword) {
      throw new BadRequestException('Current password is required');
    }

    if (!dto.newPassword) {
      throw new BadRequestException('New password is required');
    }

    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match');
    }

    if (Buffer.byteLength(dto.newPassword, 'utf8') > BCRYPT_MAX_BYTES) {
      throw new BadRequestException('Password must not exceed 72 bytes');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Account not found or inactive');
    }

    const isCurrentValid = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );

    if (!isCurrentValid) {
      throw new BadRequestException('Current password is incorrect');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'New password must be different from current password',
      );
    }

    const passwordHash = await bcrypt.hash(
      dto.newPassword,
      BCRYPT_ROUNDS,
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash },
      });

      // Invalidate previous sessions according to security policy
      await tx.userSession.deleteMany({
        where: { userId },
      });

      await tx.auditLog.create({
        data: {
          action: 'PASSWORD_CHANGED',
          entityType: 'USER',
          entityId: userId,
          userId,
        },
      });
    });

    return {
      message: 'Password changed successfully. Please log in again.',
    };
  }

  private hashResetToken(token: string): string {
    return createHash('sha256').update(token.trim()).digest('hex');
  }

  private async createAccessToken(
    userId: string,
    email: string,
    sessionId: string,
  ): Promise<string> {
    return this.jwtService.signAsync({
      sub: userId,
      email,
      sid: sessionId,
    } satisfies AuthTokenPayload);
  }

  private toPublicUser(user: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    avatar: string | null;
    emergencyContactName: string | null;
    emergencyContactRelation: string | null;
    emergencyContactPhone: string | null;
    createdAt: Date;
    isActive: boolean;
    onboardingJourney?: string | null;
    platformAdmin?: { id: string } | null;
  }) {
    const isPlatformAdmin = Boolean(user.platformAdmin);
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      avatar: user.avatar,
      emergencyContact: {
        name: user.emergencyContactName,
        relation: user.emergencyContactRelation,
        phone: user.emergencyContactPhone,
      },
      createdAt: user.createdAt,
      isActive: user.isActive,
      onboardingJourney: user.onboardingJourney ?? null,
      platformAdmin: isPlatformAdmin,
      isPlatformAdmin,
    };
  }
}
