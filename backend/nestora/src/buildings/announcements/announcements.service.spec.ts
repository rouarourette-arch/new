import { AnnouncementsService } from './announcements.service.js';
import { NotFoundException } from '@nestjs/common';

describe('AnnouncementsService', () => {
  let service: AnnouncementsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      announcement: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    service = new AnnouncementsService(mockPrisma);
  });

  it('creates an announcement with default publishedAt timestamp', async () => {
    mockPrisma.announcement.create.mockImplementation(({ data }: any) => {
      return Promise.resolve({
        id: 'ann-1',
        title: data.title,
        content: data.content,
        publishedAt: data.publishedAt,
        buildingId: data.buildingId,
        creatorId: data.creatorId,
      });
    });

    const result = await service.create('b-1', 'user-1', {
      title: 'Water cut notice',
      content: 'Water supply will be suspended tomorrow for maintenance',
    });

    expect(result.id).toBe('ann-1');
    expect(result.title).toBe('Water cut notice');
    expect(result.publishedAt).toBeInstanceOf(Date);
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'ANNOUNCEMENT_CREATED' }),
      }),
    );
  });

  it('creates an announcement with custom publishedAt timestamp', async () => {
    const customDate = '2026-05-01T10:00:00.000Z';
    mockPrisma.announcement.create.mockImplementation(({ data }: any) => {
      return Promise.resolve({
        id: 'ann-2',
        title: data.title,
        publishedAt: data.publishedAt,
      });
    });

    const result = await service.create('b-1', 'user-1', {
      title: 'Scheduled maintenance',
      content: 'Elevator check',
      publishedAt: customDate,
    });

    expect(result.publishedAt.toISOString()).toBe(customDate);
  });

  it('lists announcements ordered by publishedAt descending', async () => {
    mockPrisma.announcement.findMany.mockResolvedValue([
      { id: 'ann-2', title: 'Newer Notice' },
      { id: 'ann-1', title: 'Older Notice' },
    ]);

    const result = await service.findAll('b-1');

    expect(result.length).toBe(2);
    expect(mockPrisma.announcement.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { buildingId: 'b-1' },
        orderBy: { publishedAt: 'desc' },
      }),
    );
  });

  it('retrieves single announcement detail and throws NotFoundException if missing', async () => {
    mockPrisma.announcement.findFirst.mockResolvedValue(null);

    await expect(service.findOne('b-1', 'ann-999')).rejects.toThrow(
      NotFoundException,
    );

    mockPrisma.announcement.findFirst.mockResolvedValue({
      id: 'ann-1',
      title: 'Valid Notice',
    });

    const found = await service.findOne('b-1', 'ann-1');
    expect(found.title).toBe('Valid Notice');
  });

  it('updates announcement details successfully', async () => {
    mockPrisma.announcement.findFirst.mockResolvedValue({
      id: 'ann-1',
      buildingId: 'b-1',
      title: 'Old Title',
    });

    mockPrisma.announcement.update.mockResolvedValue({
      id: 'ann-1',
      title: 'Updated Title',
    });

    const updated = await service.update('b-1', 'ann-1', 'user-1', {
      title: 'Updated Title',
    });

    expect(updated.title).toBe('Updated Title');
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'ANNOUNCEMENT_UPDATED' }),
      }),
    );
  });

  it('deletes announcement and logs audit event', async () => {
    mockPrisma.announcement.findFirst.mockResolvedValue({
      id: 'ann-1',
      buildingId: 'b-1',
    });

    const result = await service.delete('b-1', 'ann-1', 'user-1');

    expect(result.message).toBe('Announcement deleted successfully');
    expect(mockPrisma.announcement.delete).toHaveBeenCalledWith({
      where: { id: 'ann-1' },
    });
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'ANNOUNCEMENT_DELETED' }),
      }),
    );
  });
});

