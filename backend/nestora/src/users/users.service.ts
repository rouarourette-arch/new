import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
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
    if (dto.avatar?.startsWith('data:')) {
      const image = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dto.avatar);
      if (!image) throw new BadRequestException('Profile photo must be a valid PNG, JPEG, or WebP image.');
      const bytes = Buffer.from(image[2], 'base64');
      const validSignature = image[1] === 'png'
        ? bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
        : image[1] === 'jpeg'
          ? bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
          : bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
      if (!validSignature) throw new BadRequestException('Profile photo contents do not match the selected image format.');
    }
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
        ...(dto.emergencyContactName !== undefined ? { emergencyContactName: dto.emergencyContactName.trim() || null } : {}),
        ...(dto.emergencyContactRelation !== undefined ? { emergencyContactRelation: dto.emergencyContactRelation.trim() || null } : {}),
        ...(dto.emergencyContactPhone !== undefined ? { emergencyContactPhone: dto.emergencyContactPhone.trim() || null } : {}),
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
          billReminders: true,
          reminderNotifications: true,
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
        ...(dto.billReminders !== undefined ? { billReminders: dto.billReminders } : {}),
        ...(dto.reminderNotifications !== undefined ? { reminderNotifications: dto.reminderNotifications } : {}),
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
    emergencyContactName: string | null;
    emergencyContactRelation: string | null;
    emergencyContactPhone: string | null;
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
      emergencyContact: {
        name: user.emergencyContactName,
        relation: user.emergencyContactRelation,
        phone: user.emergencyContactPhone,
      },
      createdAt: user.createdAt,
      isActive: user.isActive,
      accountSettings: user.accountSettings,
      platformAdmin: !!user.platformAdmin,
    };
  }
}

