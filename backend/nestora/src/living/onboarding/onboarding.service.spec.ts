import { OnboardingService } from './onboarding.service.js';
import { NotFoundException } from '@nestjs/common';

describe('OnboardingService', () => {
  let service: OnboardingService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      onboardingItem: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
    };
    service = new OnboardingService(mockPrisma);
  });

  it('creates an onboarding item', async () => {
    mockPrisma.onboardingItem.create.mockResolvedValue({
      id: 'onb-1',
      roommateName: 'Bob',
      email: 'bob@example.com',
      checklistStatus: 'IN_PROGRESS',
    });

    const res = await service.create('ws-1', {
      roommateName: 'Bob',
      email: 'bob@example.com',
      roomOrUnit: 'Room 2B',
    }, 'owner-1');

    expect(mockPrisma.onboardingItem.create).toHaveBeenCalled();
    expect(res.roommateName).toBe('Bob');
  });

  it('toggles onboarding status from IN_PROGRESS to COMPLETED', async () => {
    mockPrisma.onboardingItem.findFirst.mockResolvedValue({
      id: 'onb-1',
      householdId: 'ws-1',
      checklistStatus: 'IN_PROGRESS',
      completedAt: null,
      completedById: null,
    });
    mockPrisma.onboardingItem.update.mockResolvedValue({
      id: 'onb-1',
      checklistStatus: 'COMPLETED',
      completedById: 'u-1',
    });

    const res = await service.toggleStatus('ws-1', 'onb-1', 'u-1');
    expect(mockPrisma.onboardingItem.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          checklistStatus: 'COMPLETED',
          completedById: 'u-1',
        }),
      }),
    );
    expect(res.checklistStatus).toBe('COMPLETED');
  });

  it('throws NotFoundException for missing onboarding item', async () => {
    mockPrisma.onboardingItem.findFirst.mockResolvedValue(null);
    await expect(service.findOne('ws-1', 'missing-id')).rejects.toThrow(NotFoundException);
  });
});
