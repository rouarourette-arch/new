import { BadRequestException, NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  const mockUser = {
    id: 'user-uuid-1',
    fullName: 'Nadia Ben Ali',
    email: 'nadia@example.com',
    passwordHash: 'secret-hash',
    phone: '+21600000000',
    avatar: null,
    emergencyContactName: null,
    emergencyContactRelation: null,
    emergencyContactPhone: null,
    createdAt: new Date('2026-11-04T00:00:00.000Z'),
    isActive: true,
    accountSettings: {
      id: 'settings-uuid-1',
      language: 'en',
      theme: 'system',
      emailNotifications: true,
      pushNotifications: true,
      userId: 'user-uuid-1',
    },
  };

  it('retrieves user profile and sanitizes passwordHash', async () => {
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(mockUser),
      },
    };
    const service = new UsersService(prisma as never);

    const result = await service.getProfile('user-uuid-1');
    expect(result.id).toBe('user-uuid-1');
    expect(result.fullName).toBe('Nadia Ben Ali');
    expect(result).not.toHaveProperty('passwordHash');
    expect(result.accountSettings).toBeDefined();
  });

  it('throws NotFoundException when user does not exist', async () => {
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    };
    const service = new UsersService(prisma as never);

    await expect(service.getProfile('non-existent')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('updates profile and creates an audit log', async () => {
    const updatedUser = { ...mockUser, fullName: 'Nadia Updated', phone: '+21699999999' };
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(mockUser),
        update: vi.fn().mockResolvedValue(updatedUser),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-1' }),
      },
    };
    const service = new UsersService(prisma as never);

    const result = await service.updateProfile('user-uuid-1', {
      fullName: ' Nadia Updated ',
      phone: ' +21699999999 ',
    });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-uuid-1' },
      data: { email: 'nadia@example.com', fullName: 'Nadia Updated', phone: '+21699999999' },
      include: { accountSettings: true },
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'PROFILE_UPDATED',
          entityType: 'USER',
          entityId: 'user-uuid-1',
        }),
      }),
    );
    expect(result.fullName).toBe('Nadia Updated');
  });

  it('updates account settings', async () => {
    const currentSettings = {
      id: 'settings-uuid-1',
      language: 'en',
      theme: 'system',
      emailNotifications: true,
      pushNotifications: true,
      userId: 'user-uuid-1',
    };
    const updatedSettings = { ...currentSettings, language: 'fr', theme: 'dark' };

    const prisma = {
      accountSettings: {
        findUnique: vi.fn().mockResolvedValue(currentSettings),
        update: vi.fn().mockResolvedValue(updatedSettings),
      },
    };
    const service = new UsersService(prisma as never);

    const result = await service.updateSettings('user-uuid-1', {
      language: 'fr',
      theme: 'dark',
    });

    expect(prisma.accountSettings.update).toHaveBeenCalledWith({
      where: { id: 'settings-uuid-1' },
      data: { language: 'fr', theme: 'dark' },
    });
    expect(result.theme).toBe('dark');
    expect(result.language).toBe('fr');
  });

  it('persists emergency contact values and a validated profile image using existing user fields', async () => {
    const avatar = 'data:image/jpeg;base64,/9j/';
    const updatedUser = { ...mockUser, avatar, emergencyContactName: 'Sam Ben Ali', emergencyContactRelation: 'Sibling', emergencyContactPhone: '+21600000001' };
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue(mockUser), update: vi.fn().mockResolvedValue(updatedUser) },
      auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-2' }) },
    };
    const service = new UsersService(prisma as never);
    const profile = await service.updateProfile('user-uuid-1', {
      avatar,
      emergencyContactName: 'Sam Ben Ali',
      emergencyContactRelation: 'Sibling',
      emergencyContactPhone: '+21600000001',
    });
    expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ avatar, emergencyContactName: 'Sam Ben Ali', emergencyContactRelation: 'Sibling', emergencyContactPhone: '+21600000001' }) }));
    expect(profile.emergencyContact).toEqual({ name: 'Sam Ben Ali', relation: 'Sibling', phone: '+21600000001' });
  });

  it('rejects unsupported data image formats', async () => {
    const prisma = { user: { findUnique: vi.fn().mockResolvedValue(mockUser) } };
    const service = new UsersService(prisma as never);
    await expect(service.updateProfile('user-uuid-1', { avatar: 'data:image/svg+xml;base64,PHN2Zz4=' })).rejects.toBeInstanceOf(BadRequestException);
  });
});

