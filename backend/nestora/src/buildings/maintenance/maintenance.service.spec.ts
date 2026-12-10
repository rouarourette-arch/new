import { MaintenanceService } from './maintenance.service.js';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { MaintenanceStatus } from '../../../../generated/prisma/client.js';

describe('MaintenanceService', () => {
  let service: MaintenanceService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      apartment: { findFirst: vi.fn() },
      residency: { findFirst: vi.fn() },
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
      providerAssignment: { findFirst: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
      $queryRaw: vi.fn().mockResolvedValue([{ available: true }]),
      providerReview: { findUnique: vi.fn(), create: vi.fn(), findMany: vi.fn() },
      auditLog: { create: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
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

    const result = await service.createRequest('b-1', 'user-1', 'OWNER', {
      title: 'Elevator sound',
      description: 'Loud rattling noise',
      category: 'ELEVATOR',
      priority: 'HIGH',
      locationLabel: 'Elevator',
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

  it('assigns only a linked provider with an approved building assignment', async () => {
    mockPrisma.maintenanceRequest.findFirst.mockResolvedValue({
      id: 'req-1',
      status: MaintenanceStatus.ACCEPTED,
    });
    mockPrisma.serviceProvider.findUnique.mockResolvedValue({
      id: 'sp-1',
      companyName: 'Ascenseurs Pro',
      userId: 'provider-user-1',
    });
    mockPrisma.providerAssignment.findFirst.mockResolvedValue({ id: 'assignment-1' });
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
    expect(mockPrisma.providerAssignment.findFirst).toHaveBeenCalled();
  });

  it('lists only active providers approved for this building and includes their real profile categories', async () => {
    mockPrisma.providerAssignment.findMany.mockResolvedValue([
      { providerProfile: { userId: 'provider-user-1' } },
      { providerProfile: { userId: 'provider-user-1' } },
    ]);
    mockPrisma.serviceProvider.findMany.mockResolvedValue([
      { id: 'sp-1', userId: 'provider-user-1', user: { providerProfile: { serviceCategories: ['ELECTRICAL', 'ELEVATOR'] } } },
    ]);

    const result = await service.findAllServiceProviders('building-1', 'MANAGER');

    expect(mockPrisma.serviceProvider.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: { in: ['provider-user-1'] } },
      include: expect.objectContaining({ user: expect.any(Object), reviews: expect.any(Object) }),
    }));
    expect(result).toEqual([expect.objectContaining({ id: 'sp-1', isApprovedForBuilding: true })]);
  });

  it('loads approved providers without reviews when the optional review table is missing', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([{ available: false }]);
    mockPrisma.providerAssignment.findMany.mockResolvedValue([{ id: 'assignment-1', providerProfile: { userId: 'provider-user-1' } }]);
    mockPrisma.serviceProvider.findMany.mockResolvedValue([{ id: 'provider-1', userId: 'provider-user-1', interventions: [], user: { providerProfile: { serviceCategories: ['PLUMBING'] } } }]);
    const providers = await service.findAllServiceProviders('building-1', 'OWNER');
    expect(providers).toEqual([expect.objectContaining({ id: 'provider-1', providerReviewsAvailable: false, averageRating: null, reviewCount: 0 })]);
    expect(mockPrisma.serviceProvider.findMany.mock.calls[0][0].include).not.toHaveProperty('reviews');
  });

  it('does not return globally registered providers when the building has no approved providers', async () => {
    mockPrisma.providerAssignment.findMany.mockResolvedValue([]);
    await expect(service.findAllServiceProviders('building-1', 'OWNER')).resolves.toEqual([]);
    expect(mockPrisma.serviceProvider.findMany).not.toHaveBeenCalled();
  });

  it.each(['RESIDENT', 'PROVIDER'])('denies %s access to the provider directory', async (role) => {
    await expect(service.findAllServiceProviders('building-1', role)).rejects.toThrow(ForbiddenException);
    expect(mockPrisma.providerAssignment.findMany).not.toHaveBeenCalled();
  });

  it('creates one rating only for management-confirmed completed provider work', async () => {
    mockPrisma.intervention.findFirst.mockResolvedValue({ id: 'intervention-1', serviceProviderId: 'provider-1', serviceProvider: { userId: 'provider-user' } });
    mockPrisma.providerReview.findUnique.mockResolvedValue(null);
    mockPrisma.providerReview.create.mockResolvedValue({ id: 'review-1', rating: 5 });
    const result = await service.rateCompletedIntervention('building-1', 'intervention-1', 'manager-1', 'MANAGER', { rating: 5, review: 'Good work' });
    expect(result.id).toBe('review-1');
    expect(mockPrisma.providerReview.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ interventionId: 'intervention-1', serviceProviderId: 'provider-1', buildingId: 'building-1', authorId: 'manager-1', rating: 5, review: 'Good work' }) }));
  });

  it('rejects ratings before management confirms completion', async () => {
    mockPrisma.intervention.findFirst.mockResolvedValue(null);
    await expect(service.rateCompletedIntervention('building-1', 'intervention-1', 'manager-1', 'OWNER', { rating: 4 })).rejects.toThrow(BadRequestException);
    expect(mockPrisma.providerReview.create).not.toHaveBeenCalled();
  });

  it('rejects duplicate intervention ratings', async () => {
    mockPrisma.intervention.findFirst.mockResolvedValue({ id: 'intervention-1', serviceProviderId: 'provider-1', serviceProvider: { userId: 'provider-user' } });
    mockPrisma.providerReview.findUnique.mockResolvedValue({ id: 'existing-review' });
    await expect(service.rateCompletedIntervention('building-1', 'intervention-1', 'manager-1', 'OWNER', { rating: 4 })).rejects.toThrow(ConflictException);
    expect(mockPrisma.providerReview.create).not.toHaveBeenCalled();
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
        'PROVIDER',
        { progress: 50 },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('lists interventions within the requested building for a reader', async () => {
    mockPrisma.intervention.findMany.mockResolvedValue([{ id: 'inv-1' }]);
    await expect(service.findAllInterventions('building-1', 'resident-1', 'RESIDENT'))
      .resolves.toEqual([{ id: 'inv-1', history: [] }]);
    expect(mockPrisma.intervention.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { maintenanceRequest: { buildingId: 'building-1', OR: [
        { apartmentId: null }, { userId: 'resident-1' },
        { apartment: { residencies: { some: { userId: 'resident-1', endDate: null } } } },
      ] } },
    }));
    expect(mockPrisma.providerAssignment.findFirst).not.toHaveBeenCalled();
  });

  it('restricts a workspace Provider reader to interventions in an approved active assignment', async () => {
    mockPrisma.providerAssignment.findFirst.mockResolvedValue({ id: 'assignment-1' });
    mockPrisma.intervention.findMany.mockResolvedValue([{ id: 'assigned-intervention' }]);
    await expect(service.findAllInterventions('building-1', 'provider-user-1', 'PROVIDER'))
      .resolves.toEqual([{ id: 'assigned-intervention', history: [] }]);
    expect(mockPrisma.providerAssignment.findFirst).toHaveBeenCalledWith({
      where: {
        workspaceId: 'building-1', status: 'APPROVED', workspace: { status: 'ACTIVE' },
        providerProfile: { userId: 'provider-user-1', isActive: true, user: { isActive: true } },
      },
      select: { id: true },
    });
    expect(mockPrisma.intervention.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { maintenanceRequest: { buildingId: 'building-1' }, serviceProvider: { userId: 'provider-user-1' } },
    }));
  });

  it('denies a Provider without an approved assignment', async () => {
    mockPrisma.providerAssignment.findFirst.mockResolvedValue(null);
    await expect(service.findAllInterventions('building-1', 'provider-user-1', 'PROVIDER'))
      .rejects.toThrow(ForbiddenException);
    expect(mockPrisma.intervention.findMany).not.toHaveBeenCalled();
  });

  it('allows assigned service provider to update progress and complete intervention', async () => {
    mockPrisma.intervention.findFirst.mockResolvedValue({
      id: 'inv-1',
      maintenanceRequestId: 'req-1',
      status: 'IN_PROGRESS',
      serviceProvider: { userId: 'provider-user-1' },
      maintenanceRequest: { id: 'req-1', buildingId: 'b-1' },
    });
    mockPrisma.providerAssignment.findFirst.mockResolvedValue({ id: 'assignment-1' });

    mockPrisma.intervention.update.mockResolvedValue({
      id: 'inv-1',
      status: 'COMPLETED',
      progress: 100,
    });

    const result = await service.updateIntervention(
      'b-1',
      'inv-1',
      'provider-user-1',
      'PROVIDER',
      { progress: 100 },
    );

    expect(result.status).toBe('COMPLETED');
    expect(mockPrisma.maintenanceRequest.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'req-1' },
        data: { status: MaintenanceStatus.IN_PROGRESS },
      }),
    );
  });

  it('restricts resident request lists to shared requests, their submitted requests, and their occupied apartment', async () => {
    mockPrisma.maintenanceRequest.findMany.mockResolvedValue([]);
    await service.findAllRequests('building-1', 'resident-1', 'RESIDENT');
    expect(mockPrisma.maintenanceRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        buildingId: 'building-1',
        OR: [
          { apartmentId: null }, { userId: 'resident-1' },
          { apartment: { residencies: { some: { userId: 'resident-1', endDate: null } } } },
        ],
      },
    }));
  });

  it('loads persisted tickets when the optional provider review table is not installed', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([{ available: false }]);
    mockPrisma.maintenanceRequest.findMany.mockResolvedValue([{ id: 'persisted-request', interventions: [{ id: 'work-1', serviceProvider: { id: 'provider-1' } }] }]);
    const result = await service.findAllRequests('building-1', 'owner-1', 'OWNER');
    expect(result).toEqual([expect.objectContaining({ id: 'persisted-request', providerReviewsAvailable: false })]);
    expect(mockPrisma.maintenanceRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({ interventions: { include: { serviceProvider: true } } }),
    }));
  });

  it.each(['OWNER', 'MANAGER'])('returns unfiltered building requests to %s for the requested workspace', async (role) => {
    mockPrisma.maintenanceRequest.findMany.mockResolvedValue([{ id: 'request-1', status: 'PENDING' }]);
    await expect(service.findAllRequests('demo-building-id', 'manager-user', role))
      .resolves.toEqual([expect.objectContaining({ id: 'request-1' })]);
    expect(mockPrisma.maintenanceRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { buildingId: 'demo-building-id' },
    }));
  });

  it('allows residents to report only their active apartment or a named shared area', async () => {
    mockPrisma.apartment.findFirst.mockResolvedValue({ id: 'apt-1' });
    mockPrisma.residency.findFirst.mockResolvedValue(null);
    mockPrisma.maintenanceRequest.create.mockResolvedValue({ id: 'req-shared' });
    await expect(service.createRequest('building-1', 'resident-1', 'RESIDENT', {
      title: 'Leak', description: 'Pipe leaking', category: 'PLUMBING', priority: 'MEDIUM', apartmentId: 'apt-1',
    })).rejects.toThrow(ForbiddenException);
    expect(mockPrisma.maintenanceRequest.create).not.toHaveBeenCalled();

    await expect(service.createRequest('building-1', 'resident-1', 'RESIDENT', {
      title: 'Lift issue', description: 'Noisy', category: 'ELEVATOR', priority: 'MEDIUM', locationLabel: 'Elevator',
    })).resolves.toBeDefined();
  });

  it('requires completed provider work before management can confirm a request', async () => {
    mockPrisma.maintenanceRequest.findFirst.mockResolvedValue({ id: 'req-1', status: MaintenanceStatus.IN_PROGRESS });
    mockPrisma.intervention.findFirst.mockResolvedValue(null);
    await expect(service.reviewRequest('building-1', 'req-1', 'manager-1', { status: 'COMPLETED' })).rejects.toThrow(BadRequestException);
    expect(mockPrisma.maintenanceRequest.update).not.toHaveBeenCalled();
  });

  it('lets management confirm completed provider work and records the status transition', async () => {
    mockPrisma.maintenanceRequest.findFirst.mockResolvedValue({ id: 'req-1', status: MaintenanceStatus.IN_PROGRESS });
    mockPrisma.intervention.findFirst.mockResolvedValue({ id: 'inv-1' });
    mockPrisma.maintenanceRequest.update.mockResolvedValue({ id: 'req-1', status: MaintenanceStatus.COMPLETED });
    await service.reviewRequest('building-1', 'req-1', 'manager-1', { status: 'COMPLETED' });
    expect(mockPrisma.maintenanceRequest.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { status: MaintenanceStatus.COMPLETED },
    }));
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'MAINTENANCE_STATUS_IN_PROGRESS_TO_COMPLETED' }),
    }));
  });

  it('denies providers access to general building request listings', async () => {
    await expect(service.findAllRequests('building-1', 'provider-1', 'PROVIDER')).rejects.toThrow(ForbiddenException);
    expect(mockPrisma.maintenanceRequest.findMany).not.toHaveBeenCalled();
  });

  it('rejects assigning an unlinked provider or one without an approved assignment', async () => {
    mockPrisma.maintenanceRequest.findFirst.mockResolvedValue({ id: 'req-1', status: MaintenanceStatus.ACCEPTED });
    mockPrisma.serviceProvider.findUnique.mockResolvedValue({ id: 'sp-1', userId: 'provider-user-1' });
    mockPrisma.providerAssignment.findFirst.mockResolvedValue(null);
    await expect(service.createIntervention('building-1', 'manager-1', {
      maintenanceRequestId: 'req-1', serviceProviderId: 'sp-1', instructions: 'Inspect lift',
    })).rejects.toThrow(ForbiddenException);
    expect(mockPrisma.intervention.create).not.toHaveBeenCalled();
  });

  it('prevents duplicate active interventions for a maintenance request', async () => {
    mockPrisma.maintenanceRequest.findFirst.mockResolvedValue({ id: 'req-1', status: MaintenanceStatus.ACCEPTED });
    mockPrisma.intervention.findFirst.mockResolvedValue({ id: 'existing-intervention' });
    await expect(service.createIntervention('building-1', 'manager-1', {
      maintenanceRequestId: 'req-1', serviceProviderId: 'provider-1', instructions: 'Inspect',
    })).rejects.toThrow(BadRequestException);
    expect(mockPrisma.serviceProvider.findUnique).not.toHaveBeenCalled();
  });
});

