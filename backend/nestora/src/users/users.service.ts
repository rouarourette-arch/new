import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        accountSettings: true,
        platformAdmin: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User profile not found');
    }

    return this.sanitizeUser(user);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!existingUser) {
      throw new NotFoundException('User not found');
    }

    // Check email uniqueness if email is changed
    let newEmail = existingUser.email;
    if (dto.email && dto.email.trim().toLowerCase() !== existingUser.email.toLowerCase()) {
      const emailTaken = await this.prisma.user.findUnique({
        where: { email: dto.email.trim().toLowerCase() },
      });
      if (emailTaken && emailTaken.id !== userId) {
        throw new ConflictException('Email address is already in use by another account');
      }
      newEmail = dto.email.trim().toLowerCase();
    }

    let calculatedFullName = dto.fullName?.trim();
    if (!calculatedFullName && (dto.firstName || dto.lastName)) {
      calculatedFullName = `${dto.firstName?.trim() || ''} ${dto.lastName?.trim() || ''}`.trim();
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        email: newEmail,
        ...(calculatedFullName ? { fullName: calculatedFullName } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
        ...(dto.avatar !== undefined ? { avatar: dto.avatar.trim() || null } : {}),
      },
      include: {
        accountSettings: true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'PROFILE_UPDATED',
        entityType: 'USER',
        entityId: userId,
        userId: userId,
      },
    });

    return this.sanitizeUser(user);
  }

  async getSettings(userId: string) {
    let settings = await this.prisma.accountSettings.findUnique({
      where: { userId },
    });

    if (!settings) {
      settings = await this.prisma.accountSettings.create({
        data: {
          userId,
          language: 'en',
          theme: 'system',
          emailNotifications: true,
          pushNotifications: true,
        },
      });
    }

    return settings;
  }

  async updateSettings(userId: string, dto: UpdateSettingsDto) {
    const existing = await this.getSettings(userId);

    const updated = await this.prisma.accountSettings.update({
      where: { id: existing.id },
      data: {
        ...(dto.language !== undefined ? { language: dto.language } : {}),
        ...(dto.theme !== undefined ? { theme: dto.theme } : {}),
        ...(dto.emailNotifications !== undefined ? { emailNotifications: dto.emailNotifications } : {}),
        ...(dto.pushNotifications !== undefined ? { pushNotifications: dto.pushNotifications } : {}),
      },
    });

    return updated;
  }

  private sanitizeUser(user: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    avatar: string | null;
    createdAt: Date;
    isActive: boolean;
    accountSettings?: unknown;
    platformAdmin?: unknown;
  }) {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      avatar: user.avatar,
      createdAt: user.createdAt,
      isActive: user.isActive,
      accountSettings: user.accountSettings,
      platformAdmin: !!user.platformAdmin,
    };
  }
}

