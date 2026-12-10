import { AnnouncementsService } from './announcements.service.js';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';

describe('AnnouncementsService', () => {
  let service: AnnouncementsService;
  let mockPrisma: any;
  let notifications: any;

  beforeEach(() => {
    mockPrisma = {
      announcement: {
        create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn(), delete: vi.fn(),
      },
      announcementAcknowledgement: { upsert: vi.fn() },
      membership: { findMany: vi.fn().mockResolvedValue([]) },
      apartmentOwnership: { findFirst: vi.fn().mockResolvedValue(null), findMany: vi.fn().mockResolvedValue([]) },
      auditLog: { create: vi.fn() },
      notification: { createMany: vi.fn() },
      $transaction: vi.fn((callback: (tx: any) => unknown) => callback(mockPrisma)),
    };
    notifications = { notifyBuildingResidents: vi.fn().mockResolvedValue({ count: 1 }) };
    service = new AnnouncementsService(mockPrisma, notifications);
  });

  it('publishes, audits, and dispatches one idempotent building-scoped notification event', async () => {
    mockPrisma.announcement.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'ann-1', ...data, creator: { id: 'owner-1', fullName: 'Owner' }, acknowledgements: [] }));
    const created = await service.create('building-1', 'owner-1', { title: ' Notice ', content: ' Details ' });
    expect(created).toMatchObject({ id: 'ann-1', title: 'Notice', content: 'Details', targetAudience: 'ALL_RESIDENTS' });
    expect(mockPrisma.$transaction).toHaveBeenCalledOnce();
    expect(notifications.notifyBuildingResidents).toHaveBeenCalledWith(mockPrisma, expect.objectContaining({
      workspaceId: 'building-1', actorId: 'owner-1', entityType: 'ANNOUNCEMENT', entityId: 'ann-1',
      eventKey: 'published', notificationType: 'BUILDING_ANNOUNCEMENT', throwOnError: true,
    }));
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'ANNOUNCEMENT_CREATED', entityId: 'ann-1' }) }));
  });

  it('narrows Owners Only notification dispatch and does not notify for Board Only announcements', async () => {
    mockPrisma.announcement.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'ann-owner', ...data, acknowledgements: [] }));
    await service.create('building-1', 'owner-1', { title: 'Owners', content: 'For owners', targetAudience: 'OWNERS_ONLY' });
    expect(notifications.notifyBuildingResidents).toHaveBeenCalledWith(mockPrisma, expect.objectContaining({ ownersOnly: true }));
    notifications.notifyBuildingResidents.mockClear();
    await service.create('building-1', 'owner-1', { title: 'Board', content: 'For board', targetAudience: 'BOARD_ONLY' });
    expect(notifications.notifyBuildingResidents).not.toHaveBeenCalled();
  });

  it('rejects future announcement dates and failed creation leaves no notification', async () => {
    await expect(service.create('building-1', 'owner-1', { title: 'Later', content: 'Draft', publishedAt: new Date(Date.now() + 60_000).toISOString() })).rejects.toThrow(BadRequestException);
    mockPrisma.announcement.create.mockRejectedValue(new Error('insert failed'));
    await expect(service.create('building-1', 'owner-1', { title: 'Notice', content: 'Details' })).rejects.toThrow('insert failed');
    expect(notifications.notifyBuildingResidents).not.toHaveBeenCalled();
  });

  it('lists eligible announcements with persisted read state and management acknowledgement groups', async () => {
    mockPrisma.membership.findMany.mockResolvedValue([
      { userId: 'resident-1', user: { fullName: 'Resident One' } },
      { userId: 'resident-2', user: { fullName: 'Resident Two' } },
    ]);
    mockPrisma.announcement.findMany.mockResolvedValue([{
      id: 'ann-1', title: 'Notice', targetAudience: 'ALL_RESIDENTS',
      acknowledgements: [{ userId: 'resident-1', acknowledgedAt: new Date(), user: { fullName: 'Resident One' } }],
    }]);
    const [managerView] = await service.findAll('building-1', false, 'MANAGER', 'manager-1');
    expect(managerView).toMatchObject({ eligibleResidentCount: 2, acknowledgedCount: 1, unacknowledgedCount: 1, acknowledgedResidents: ['Resident One'], unacknowledgedResidents: ['Resident Two'] });
    expect(managerView).not.toHaveProperty('acknowledgements');
    const [residentView] = await service.findAll('building-1', false, 'RESIDENT', 'resident-1');
    expect(residentView.isAcknowledged).toBe(true);
    expect(residentView).not.toHaveProperty('acknowledgedResidents');
    expect(mockPrisma.announcement.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ buildingId: 'building-1', archivedAt: null }) }));
  });

  it.each(['OWNER', 'MANAGER', 'RESIDENT'])('%s can list announcements when the acknowledgement relation is empty', async (role) => {
    mockPrisma.membership.findMany.mockResolvedValue([{ userId: 'resident-1', user: { fullName: 'Resident One' } }]);
    mockPrisma.announcement.findMany.mockResolvedValue([{
      id: 'ann-zero-acks', title: 'No reads yet', targetAudience: 'ALL_RESIDENTS', acknowledgements: [],
    }]);
    const [result] = await service.findAll('building-1', false, role, `${role.toLowerCase()}-1`);
    expect(result).toMatchObject({ eligibleResidentCount: 1, acknowledgedCount: 0, unacknowledgedCount: 1, isAcknowledged: false });
    expect(result).not.toHaveProperty('acknowledgements');
  });

  it('returns a genuinely empty announcement list and excludes archived announcements from resident results', async () => {
    mockPrisma.announcement.findMany.mockResolvedValue([]);
    await expect(service.findAll('building-1', false, 'RESIDENT', 'resident-1')).resolves.toEqual([]);
    expect(mockPrisma.announcement.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: expect.objectContaining({ buildingId: 'building-1', archivedAt: null }),
    }));
  });

  it('hides Owners Only announcements from non-owner residents in list and detail', async () => {
    mockPrisma.announcement.findMany.mockResolvedValue([]);
    await service.findAll('building-1', false, 'RESIDENT', 'resident-1');
    expect(mockPrisma.announcement.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ targetAudience: 'ALL_RESIDENTS' }) }));
    mockPrisma.announcement.findFirst.mockResolvedValue(null);
    await expect(service.findOne('building-1', 'owners-only', 'RESIDENT', 'resident-1')).rejects.toThrow(NotFoundException);
  });

  it('records acknowledgement once and denies acknowledgements for inaccessible audiences', async () => {
    mockPrisma.announcement.findFirst.mockResolvedValue({ id: 'ann-1', targetAudience: 'ALL_RESIDENTS' });
    mockPrisma.announcementAcknowledgement.upsert.mockResolvedValue({ id: 'ack-1', announcementId: 'ann-1', userId: 'resident-1' });
    const result = await service.acknowledge('building-1', 'ann-1', 'resident-1', 'RESIDENT');
    expect(result.isAcknowledged).toBe(true);
    expect(mockPrisma.announcementAcknowledgement.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { announcementId_userId: { announcementId: 'ann-1', userId: 'resident-1' } }, update: {} }));
    await expect(service.acknowledge('building-1', 'ann-1', 'provider-1', 'PROVIDER')).rejects.toThrow(ForbiddenException);
    mockPrisma.announcement.findFirst.mockResolvedValue({ id: 'ann-owner', targetAudience: 'OWNERS_ONLY' });
    await expect(service.acknowledge('building-1', 'ann-owner', 'resident-1', 'RESIDENT')).rejects.toThrow(NotFoundException);
  });

  it('updates in place without dispatching notifications and preserves publication identity fields', async () => {
    const publishedAt = new Date('2026-05-01T10:00:00Z');
    mockPrisma.announcement.findFirst.mockResolvedValue({ id: 'ann-1', buildingId: 'building-1', creatorId: 'original-author', publishedAt, archivedAt: null });
    mockPrisma.announcement.update.mockImplementation(({ data }: any) => Promise.resolve({ id: 'ann-1', creatorId: 'original-author', publishedAt, ...data }));
    const result = await service.update('building-1', 'ann-1', 'manager-1', { title: 'Updated' });
    expect(result).toMatchObject({ creatorId: 'original-author', publishedAt, title: 'Updated' });
    expect(mockPrisma.announcement.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'ann-1' }, data: { title: 'Updated' } }));
    expect(notifications.notifyBuildingResidents).not.toHaveBeenCalled();
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'ANNOUNCEMENT_UPDATED' }) }));
  });

  it('soft deletes within the requested workspace and preserves acknowledgement history', async () => {
    mockPrisma.announcement.findFirst.mockResolvedValue({ id: 'ann-1', buildingId: 'building-1', archivedAt: null });
    await expect(service.delete('building-1', 'ann-1', 'manager-1')).resolves.toMatchObject({ message: 'Announcement deleted successfully' });
    expect(mockPrisma.announcement.findFirst).toHaveBeenCalledWith({ where: { id: 'ann-1', buildingId: 'building-1', archivedAt: null } });
    expect(mockPrisma.announcement.update).toHaveBeenCalledWith({ where: { id: 'ann-1' }, data: { archivedAt: expect.any(Date) } });
    expect(mockPrisma.announcement.delete).not.toHaveBeenCalled();
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'ANNOUNCEMENT_DELETED', userId: 'manager-1' }) }));
  });
});
