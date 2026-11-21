import { MaintenanceService } from './maintenance.service.js';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { MaintenanceStatus } from '../../../../generated/prisma/client.js';

describe('MaintenanceService', () => {
  let service: MaintenanceService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      apartment: { findFirst: vi.fn() },
      maintenanceRequest: {
        create: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
      },
      serviceProvider: {
        create: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn(),
      },
      intervention: {
        create: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
      },
      auditLog: { create: vi.fn() },
      $transaction: vi.fn(async (cb) => cb(mockPrisma)),
    };

    service = new MaintenanceService(mockPrisma);
  });

  it('creates maintenance request with PENDING status', async () => {
    mockPrisma.maintenanceRequest.create.mockResolvedValue({
      id: 'req-1',
      title: 'Elevator sound',
      status: MaintenanceStatus.PENDING,
    });

    const result = await service.createRequest('b-1', 'user-1', {
      title: 'Elevator sound',
      description: 'Loud rattling noise',
      category: 'ELEVATOR',
      priority: 'HIGH',
    });

    expect(result.id).toBe('req-1');
    expect(mockPrisma.maintenanceRequest.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: MaintenanceStatus.PENDING,
        }),
      }),
    );
  });

  it('creates intervention and advances maintenance request to ACCEPTED', async () => {
    mockPrisma.maintenanceRequest.findFirst.mockResolvedValue({
      id: 'req-1',
      status: MaintenanceStatus.PENDING,
    });
    mockPrisma.serviceProvider.findUnique.mockResolvedValue({
      id: 'sp-1',
      companyName: 'Ascenseurs Pro',
    });
    mockPrisma.intervention.create.mockResolvedValue({
      id: 'inv-1',
      status: 'SCHEDULED',
    });

    const result = await service.createIntervention('b-1', 'admin-1', {
      maintenanceRequestId: 'req-1',
      serviceProviderId: 'sp-1',
      instructions: 'Check cable tension',
    });

    expect(result.id).toBe('inv-1');
    expect(mockPrisma.maintenanceRequest.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'req-1' },
        data: { status: MaintenanceStatus.ACCEPTED },
      }),
    );
  });

  it('restricts external service provider to only their assigned interventions', async () => {
    mockPrisma.intervention.findFirst.mockResolvedValue({
      id: 'inv-1',
      serviceProvider: {
        email: 'provider@company.com',
      },
      maintenanceRequest: { buildingId: 'b-1' },
    });

    // Caller is a different provider
    await expect(
      service.updateIntervention(
        'b-1',
        'inv-1',
        'provider-user-2',
        'otherprovider@company.com',
        ['PROVIDER'],
        { progress: 50 },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows assigned service provider to update progress and complete intervention', async () => {
    mockPrisma.intervention.findFirst.mockResolvedValue({
      id: 'inv-1',
      maintenanceRequestId: 'req-1',
      serviceProvider: {
        email: 'provider@company.com',
      },
      maintenanceRequest: { id: 'req-1', buildingId: 'b-1' },
    });

    mockPrisma.intervention.update.mockResolvedValue({
      id: 'inv-1',
      status: 'COMPLETED',
      progress: 100,
    });

    const result = await service.updateIntervention(
      'b-1',
      'inv-1',
      'provider-user-1',
      'provider@company.com',
      ['PROVIDER'],
      { progress: 100 },
    );

    expect(result.status).toBe('COMPLETED');
    expect(mockPrisma.maintenanceRequest.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'req-1' },
        data: { status: MaintenanceStatus.COMPLETED },
      }),
    );
  });
});

