import { NotificationsService } from './notifications.service.js';
import { NotFoundException } from '@nestjs/common';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      user: {
        findUnique: vi.fn(),
      },
      notification: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        count: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      accountSettings: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
      },
    };

    service = new NotificationsService(mockPrisma);
  });

  it('creates in-app notification and checks dispatch preferences', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      accountSettings: {
        emailNotifications: true,
        pushNotifications: false,
      },
    });

    mockPrisma.notification.create.mockResolvedValue({
      id: 'notif-1',
      title: 'Task Assigned',
      message: 'You have been assigned to Kitchen Cleaning',
      type: 'TASK_ASSIGNED',
      isRead: false,
    });

    const res = await service.createNotification(
      'user-1',
      'Task Assigned',
      'You have been assigned to Kitchen Cleaning',
      'TASK_ASSIGNED',
      'ws-1',
    );

    expect(res.notification.id).toBe('notif-1');
    expect(res.dispatchedChannels.email).toBe(true);
    expect(res.dispatchedChannels.push).toBe(false);
  });

  it('lists notifications for user with pagination and sorting', async () => {
    mockPrisma.notification.findMany.mockResolvedValue([
      { id: 'notif-2', title: 'New Event' },
      { id: 'notif-1', title: 'Old Event' },
    ]);
    mockPrisma.notification.count.mockResolvedValue(2);

    const res = await service.findAll('user-1', { page: 1, limit: 10 });

    expect(res.items.length).toBe(2);
    expect(res.total).toBe(2);
    expect(mockPrisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user-1' },
        orderBy: { createdAt: 'desc' },
      }),
    );
  });

  it('counts unread notifications accurately', async () => {
    mockPrisma.notification.count.mockResolvedValue(5);

    const res = await service.getUnreadCount('user-1');
    expect(res.unreadCount).toBe(5);
    expect(mockPrisma.notification.count).toHaveBeenCalledWith({
      where: { userId: 'user-1', isRead: false },
    });
  });

  it('marks single notification as read', async () => {
    mockPrisma.notification.findFirst.mockResolvedValue({
      id: 'notif-1',
      userId: 'user-1',
      isRead: false,
    });
    mockPrisma.notification.update.mockResolvedValue({
      id: 'notif-1',
      isRead: true,
    });

    const res = await service.markAsRead('user-1', 'notif-1');
    expect(res.isRead).toBe(true);
    expect(mockPrisma.notification.update).toHaveBeenCalledWith({
      where: { id: 'notif-1' },
      data: { isRead: true },
    });
  });

  it('throws NotFoundException when notification does not belong to caller', async () => {
    mockPrisma.notification.findFirst.mockResolvedValue(null);

    await expect(service.markAsRead('user-1', 'foreign-notif')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('marks all unread notifications as read', async () => {
    mockPrisma.notification.updateMany.mockResolvedValue({ count: 4 });

    const res = await service.markAllAsRead('user-1', 'ws-1');
    expect(res.updatedCount).toBe(4);
    expect(mockPrisma.notification.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', isRead: false, workspaceId: 'ws-1' },
      data: { isRead: true },
    });
  });

  it('updates notification delivery preferences', async () => {
    mockPrisma.accountSettings.upsert.mockResolvedValue({
      emailNotifications: false,
      pushNotifications: true,
    });

    const res = await service.updatePreferences('user-1', {
      emailNotifications: false,
      pushNotifications: true,
    });

    expect(res.emailNotifications).toBe(false);
    expect(res.pushNotifications).toBe(true);
  });
});

