import { ForbiddenException } from '@nestjs/common';
import { AnnouncementsController } from './announcements.controller.js';

describe('AnnouncementsController role restrictions', () => {
  const service: any = {
    create: vi.fn().mockResolvedValue({ id: 'announcement-1' }),
    update: vi.fn().mockResolvedValue({ id: 'announcement-1' }),
    delete: vi.fn().mockResolvedValue({ message: 'deleted' }),
    archive: vi.fn().mockResolvedValue({ id: 'announcement-1', archivedAt: new Date() }),
    restore: vi.fn().mockResolvedValue({ id: 'announcement-1', archivedAt: null }),
    findAll: vi.fn().mockResolvedValue([]),
    findOne: vi.fn().mockResolvedValue({ id: 'announcement-1' }),
    acknowledge: vi.fn().mockResolvedValue({ isAcknowledged: true }),
  };
  const controller = new AnnouncementsController(service);

  it.each(['OWNER', 'MANAGER'])('%s may create, edit, and delete announcements', async (workspaceRole) => {
    const request = { workspaceRole, user: { isPlatformAdmin: false } };
    await controller.create('building-1', 'actor-1', { title: 'Notice', content: 'Details' }, request);
    await controller.update('building-1', 'announcement-1', 'actor-1', { title: 'Updated' }, request);
    await controller.delete('building-1', 'announcement-1', 'actor-1', request);
    await controller.archive('building-1', 'announcement-1', 'actor-1', request);
    await controller.restore('building-1', 'announcement-1', 'actor-1', request);
  });

  it.each(['RESIDENT', 'PROVIDER'])('%s cannot mutate announcements even if a stale permission is present', async (workspaceRole) => {
    const request = { workspaceRole, workspacePermissions: ['announcements:publish'], user: { isPlatformAdmin: false } };
    await expect(controller.create('building-1', 'actor-1', { title: 'Notice', content: 'Details' }, request)).rejects.toThrow(ForbiddenException);
    await expect(controller.update('building-1', 'announcement-1', 'actor-1', { title: 'Updated' }, request)).rejects.toThrow(ForbiddenException);
    await expect(controller.delete('building-1', 'announcement-1', 'actor-1', request)).rejects.toThrow(ForbiddenException);
    await expect(controller.archive('building-1', 'announcement-1', 'actor-1', request)).rejects.toThrow(ForbiddenException);
    await expect(controller.restore('building-1', 'announcement-1', 'actor-1', request)).rejects.toThrow(ForbiddenException);
  });

  it('allows residents to read and blocks providers from both list and detail endpoints', async () => {
    await expect(controller.findAll('building-1', undefined, 'resident-1', { workspaceRole: 'RESIDENT' })).resolves.toEqual({ announcements: [] });
    await expect(controller.findOne('building-1', 'announcement-1', 'resident-1', { workspaceRole: 'RESIDENT' })).resolves.toEqual({ announcement: { id: 'announcement-1' } });
    await expect(controller.findAll('building-1', undefined, 'provider-1', { workspaceRole: 'PROVIDER' })).rejects.toThrow(ForbiddenException);
    await expect(controller.findOne('building-1', 'announcement-1', 'provider-1', { workspaceRole: 'PROVIDER' })).rejects.toThrow(ForbiddenException);
  });

  it('allows residents to acknowledge, but denies managers and providers from using the resident action', async () => {
    await expect(controller.acknowledge('building-1', 'announcement-1', 'resident-1', { workspaceRole: 'RESIDENT' })).resolves.toEqual({ isAcknowledged: true });
    await expect(controller.acknowledge('building-1', 'announcement-1', 'manager-1', { workspaceRole: 'MANAGER' })).rejects.toThrow(ForbiddenException);
    await expect(controller.acknowledge('building-1', 'announcement-1', 'provider-1', { workspaceRole: 'PROVIDER' })).rejects.toThrow(ForbiddenException);
  });
});
