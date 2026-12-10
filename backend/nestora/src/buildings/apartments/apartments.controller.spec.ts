import { ForbiddenException } from '@nestjs/common';
import { ApartmentsController } from './apartments.controller.js';

describe('ApartmentsController monthly rent permissions', () => {
  const apartmentsService: any = {
    create: vi.fn().mockResolvedValue({ id: 'apt-1' }),
    update: vi.fn().mockResolvedValue({ id: 'apt-1' }),
  };
  const controller = new ApartmentsController(apartmentsService);

  beforeEach(() => vi.clearAllMocks());

  it.each(['OWNER', 'MANAGER'])('%s can create and edit rent', async (workspaceRole) => {
    await expect(controller.create('b-1', 'user-1', { number: '1', floor: 1, area: 80, monthlyRent: 500 }, { workspaceRole })).resolves.toEqual({ apartment: { id: 'apt-1' } });
    await expect(controller.update('b-1', 'apt-1', 'user-1', { monthlyRent: 600 }, { workspaceRole })).resolves.toEqual({ apartment: { id: 'apt-1' } });
    expect(apartmentsService.create).toHaveBeenCalledTimes(1);
    expect(apartmentsService.update).toHaveBeenCalledTimes(1);
  });

  it.each(['RESIDENT', 'PROVIDER'])('%s cannot set or update rent', async (workspaceRole) => {
    await expect(controller.create('b-1', 'user-1', { number: '1', floor: 1, area: 80, monthlyRent: 500 }, { workspaceRole })).rejects.toThrow(ForbiddenException);
    await expect(controller.update('b-1', 'apt-1', 'user-1', { monthlyRent: 600 }, { workspaceRole })).rejects.toThrow(ForbiddenException);
    expect(apartmentsService.create).not.toHaveBeenCalled();
    expect(apartmentsService.update).not.toHaveBeenCalled();
  });
});
