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
        findMany: vi.fn().mockResolvedValue([{ userId: 'u-1' }, { userId: 'u-2' }]),
      },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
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
        acknowledgments: [{ userId: 'u-2' }, { userId: 'u-left' }],
      },
    ]);

    const res = await service.findAll('ws-1', 'u-1');
    expect(res[0].agreedByCount).toBe(1);
    expect(res[0].totalMembers).toBe(2);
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

  it('persists edits and returns the updated rule', async () => {
    const current = { id: 'rule-1', householdId: 'ws-1', acknowledgments: [] };
    const updated = { ...current, title: 'Quiet hours', acknowledgments: [] };
    mockPrisma.householdRule.findFirst.mockResolvedValue(current);
    mockPrisma.householdRule.update.mockResolvedValue(updated);

    await service.update('ws-1', 'rule-1', { title: ' Quiet hours ' }, 'u-1');

    expect(mockPrisma.householdRule.update).toHaveBeenCalledWith({
      where: { id: 'rule-1' },
      data: { title: 'Quiet hours' },
    });
  });

  it('rejects blank rule text after trimming', async () => {
    await expect(service.create('ws-1', 'u-1', {
      title: '  ', description: 'Description', category: 'Other',
    })).rejects.toThrow('Rule title, description, and category are required');
    expect(mockPrisma.householdRule.create).not.toHaveBeenCalled();
  });
});
