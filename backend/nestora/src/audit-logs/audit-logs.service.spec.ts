import { AuditLogsService } from './audit-logs.service.js';

describe('AuditLogsService', () => {
  let service: AuditLogsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      auditLog: {
        create: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
      },
    };

    service = new AuditLogsService(mockPrisma);
  });

  it('records an audit entry successfully', async () => {
    mockPrisma.auditLog.create.mockResolvedValue({
      id: 'log-1',
      action: 'EXPENSE_CREATED',
      entityType: 'EXPENSE',
      entityId: 'e-1',
      userId: 'user-1',
      workspaceId: 'ws-1',
    });

    const res = await service.record(
      'expense_created',
      'expense',
      'e-1',
      'user-1',
      'ws-1',
    );

    expect(res.id).toBe('log-1');
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        action: 'EXPENSE_CREATED',
        entityType: 'EXPENSE',
        entityId: 'e-1',
        userId: 'user-1',
        workspaceId: 'ws-1',
      },
    });
  });

  it('queries audit logs with workspace scoping and filters', async () => {
    mockPrisma.auditLog.findMany.mockResolvedValue([
      { id: 'log-1', action: 'LOGIN_SUCCESS' },
    ]);
    mockPrisma.auditLog.count.mockResolvedValue(1);

    const res = await service.findAll({
      workspaceId: 'ws-1',
      action: 'LOGIN_SUCCESS',
      page: 1,
      limit: 10,
    });

    expect(res.items.length).toBe(1);
    expect(res.total).toBe(1);
    expect(mockPrisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          workspaceId: 'ws-1',
          action: 'LOGIN_SUCCESS',
        }),
      }),
    );
  });
});

