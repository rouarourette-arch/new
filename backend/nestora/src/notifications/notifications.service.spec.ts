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
        createMany: vi.fn(),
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
      membership: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn().mockResolvedValue(null) },
    };

    service = new NotificationsService(mockPrisma);
  });

  it('creates an in-app notification without claiming email or push delivery', async () => {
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
    expect(res).toEqual({ notification: expect.objectContaining({ id: 'notif-1' }) });
  });

  it('targets only active resident members in the building, excludes the actor, and deduplicates per recipient', async () => {
    const tx: any = {
      membership: { findMany: vi.fn().mockResolvedValue([{ userId: 'resident-1' }, { userId: 'resident-2' }]) },
      notification: { createMany: vi.fn().mockResolvedValue({ count: 2 }) },
    };
    await service.notifyBuildingResidents(tx, {
      workspaceId: 'building-1', actorId: 'owner-1', entityType: 'ANNOUNCEMENT', entityId: 'notice-1',
      eventKey: 'published', title: 'New notice', message: 'Read the notice', notificationType: 'BUILDING_ANNOUNCEMENT',
    });
    expect(tx.membership.findMany).toHaveBeenCalledWith({
      where: { workspaceId: 'building-1', status: 'ACTIVE', userId: { not: 'owner-1' }, role: { name: { in: ['RESIDENT', 'Resident'] } } },
      select: { userId: true },
    });
    expect(tx.notification.createMany).toHaveBeenCalledWith(expect.objectContaining({
      skipDuplicates: true,
      data: expect.arrayContaining([
        expect.objectContaining({ userId: 'resident-1', workspaceId: 'building-1', dedupeKey: 'bldg:announcement:notice-1:published:resident-1' }),
        expect.objectContaining({ userId: 'resident-2', workspaceId: 'building-1', dedupeKey: 'bldg:announcement:notice-1:published:resident-2' }),
      ]),
    }));
  });

  it('propagates announcement dispatch failures when the caller requires transactional delivery', async () => {
    const tx: any = {
      membership: { findMany: vi.fn().mockRejectedValue(new Error('membership lookup failed')) },
      notification: { createMany: vi.fn() },
    };
    await expect(service.notifyBuildingResidents(tx, {
      workspaceId: 'building-1', actorId: 'owner-1', entityType: 'ANNOUNCEMENT', entityId: 'notice-1',
      eventKey: 'published', title: 'New notice', message: 'Open the board', notificationType: 'BUILDING_ANNOUNCEMENT', throwOnError: true,
    })).rejects.toThrow('membership lookup failed');
    expect(tx.notification.createMany).not.toHaveBeenCalled();
  });

  it('narrows apartment-specific building notices to current residents of those apartments', async () => {
    const tx: any = {
      membership: { findMany: vi.fn().mockResolvedValue([{ userId: 'r-1' }, { userId: 'r-2' }]) },
      residency: { findMany: vi.fn().mockResolvedValue([{ userId: 'r-2' }]) },
      notification: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };
    await service.notifyBuildingResidents(tx, {
      workspaceId: 'building-1', actorId: 'owner-1', entityType: 'DOCUMENT', entityId: 'doc-1',
      eventKey: 'uploaded', title: 'Document', message: 'Apartment notice', notificationType: 'BUILDING_DOCUMENT_UPLOADED', apartmentIds: ['apt-2'],
    });
    expect(tx.residency.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        apartmentId: { in: ['apt-2'] }, userId: { in: ['r-1', 'r-2'] },
        OR: [{ endDate: null }, { endDate: { gt: expect.any(Date) } }],
      }),
    }));
    expect(tx.notification.createMany.mock.calls[0][0].data.map((row: any) => row.userId)).toEqual(['r-2']);
  });

  it('omits the actor UUID predicate for system-generated lifecycle notices', async () => {
    const tx: any = {
      membership: { findMany: vi.fn().mockResolvedValue([{ userId: 'resident-1' }]) },
      notification: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };
    await service.notifyBuildingResidents(tx, {
      workspaceId: 'building-1', actorId: null, entityType: 'VOTE', entityId: 'vote-1',
      eventKey: 'finalized', title: 'Vote results', message: 'Results are final.', notificationType: 'BUILDING_VOTE_RESULTS_PUBLISHED',
    });
    expect(tx.membership.findMany).toHaveBeenCalledWith({
      where: { workspaceId: 'building-1', status: 'ACTIVE', role: { name: { in: ['RESIDENT', 'Resident'] } } },
      select: { userId: true },
    });
    expect(tx.notification.createMany.mock.calls[0][0].data).toHaveLength(1);
  });

  it('limits owners-only notices to resident members with active ownership in the same building', async () => {
    const tx: any = {
      membership: { findMany: vi.fn().mockResolvedValue([{ userId: 'resident-owner' }, { userId: 'resident-tenant' }]) },
      apartmentOwnership: { findMany: vi.fn().mockResolvedValue([{ userId: 'resident-owner' }]) },
      notification: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };
    await service.notifyBuildingResidents(tx, {
      workspaceId: 'building-1', actorId: 'owner-manager', entityType: 'ANNOUNCEMENT', entityId: 'owner-notice',
      eventKey: 'published', title: 'Owners notice', message: 'Owner content', notificationType: 'BUILDING_ANNOUNCEMENT', ownersOnly: true,
    });
    expect(tx.apartmentOwnership.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: { in: ['resident-owner', 'resident-tenant'] }, apartment: { buildingId: 'building-1' } }),
    }));
    expect(tx.notification.createMany.mock.calls[0][0].data.map((row: any) => row.userId)).toEqual(['resident-owner']);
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

  it('filters building notifications from providers and denies direct reads and read-state changes', async () => {
    mockPrisma.membership.findMany.mockResolvedValue([{ workspaceId: 'building-1' }]);
    mockPrisma.notification.findMany.mockResolvedValue([]);
    mockPrisma.notification.count.mockResolvedValue(0);
    await service.findAll('provider-1', { page: 1, limit: 20 });
    expect(mockPrisma.notification.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ AND: [{ OR: [{ workspaceId: null }, { workspaceId: { notIn: ['building-1'] } }] }] }),
    }));

    mockPrisma.notification.findFirst.mockResolvedValue({ id: 'n-private', userId: 'provider-1', workspaceId: 'building-1' });
    mockPrisma.membership.findFirst.mockResolvedValue({ id: 'provider-membership' });
    await expect(service.findOne('provider-1', 'n-private')).rejects.toThrow(NotFoundException);
    await expect(service.markAsRead('provider-1', 'n-private')).rejects.toThrow(NotFoundException);
    expect(mockPrisma.notification.update).not.toHaveBeenCalled();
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
      billReminders: false,
    });

    const res = await service.updatePreferences('user-1', {
      emailNotifications: false,
      pushNotifications: true,
      billReminders: false,
    });

    expect(res.emailNotifications).toBe(false);
    expect(res.pushNotifications).toBe(true);
    expect(res.billReminders).toBe(false);
  });
});

