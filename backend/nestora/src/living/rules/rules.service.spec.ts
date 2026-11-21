import { RulesService } from './rules.service.js';
import { NotFoundException } from '@nestjs/common';

describe('RulesService', () => {
  let service: RulesService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      householdRule: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      ruleAcknowledgment: {
        create: vi.fn(),
        upsert: vi.fn(),
      },
      membership: {
        count: vi.fn().mockResolvedValue(4),
      },
    };
    service = new RulesService(mockPrisma);
  });

  it('creates a new house rule and auto-acknowledges for author', async () => {
    const mockRule = {
      id: 'rule-1',
      householdId: 'ws-1',
      authorId: 'u-1',
      title: 'Quiet Hours',
      description: 'Keep noise low after 22:00',
      category: 'Noise & Quiet Hours',
      isActive: true,
      author: { id: 'u-1', fullName: 'Alice', avatar: null },
      acknowledgments: [{ userId: 'u-1', user: { id: 'u-1', fullName: 'Alice', avatar: null } }],
    };

    mockPrisma.householdRule.create.mockResolvedValue(mockRule);
    mockPrisma.householdRule.findFirst.mockResolvedValue(mockRule);
    mockPrisma.ruleAcknowledgment.create.mockResolvedValue({});

    const res = await service.create('ws-1', 'u-1', {
      title: 'Quiet Hours',
      description: 'Keep noise low after 22:00',
      category: 'Noise & Quiet Hours',
    });

    expect(mockPrisma.householdRule.create).toHaveBeenCalled();
    expect(res.agreedByCount).toBe(1);
    expect(res.hasUserAgreed).toBe(true);
  });

  it('lists rules with acknowledgment counts and flags for current user', async () => {
    mockPrisma.householdRule.findMany.mockResolvedValue([
      {
        id: 'rule-1',
        title: 'Cleaning',
        acknowledgments: [{ userId: 'u-2' }],
      },
    ]);

    const res = await service.findAll('ws-1', 'u-1');
    expect(res[0].agreedByCount).toBe(1);
    expect(res[0].hasUserAgreed).toBe(false);
  });

  it('allows a roommate to acknowledge an existing rule', async () => {
    mockPrisma.householdRule.findFirst.mockResolvedValue({
      id: 'rule-1',
      householdId: 'ws-1',
      acknowledgments: [{ userId: 'u-1' }, { userId: 'u-2' }],
    });
    mockPrisma.ruleAcknowledgment.upsert.mockResolvedValue({});

    const res = await service.acknowledge('ws-1', 'rule-1', 'u-2');
    expect(mockPrisma.ruleAcknowledgment.upsert).toHaveBeenCalled();
    expect(res.agreedByCount).toBe(2);
    expect(res.hasUserAgreed).toBe(true);
  });

  it('throws NotFoundException when rule is missing', async () => {
    mockPrisma.householdRule.findFirst.mockResolvedValue(null);
    await expect(service.findOne('ws-1', 'missing-rule')).rejects.toThrow(NotFoundException);
  });
});
