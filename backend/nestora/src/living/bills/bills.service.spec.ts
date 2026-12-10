import { BadRequestException, NotFoundException } from '@nestjs/common';
import { calculateBillStatus, BillsService } from './bills.service.js';

describe('BillsService', () => {
  let service: BillsService;
  let prisma: any;
  const bill = (overrides: Record<string, unknown> = {}) => ({
    id: 'bill-1', name: 'Internet', category: 'Internet', provider: 'ISP', amount: { toString: () => '50.00' },
    billingPeriod: 'December 2026', issueDate: null, dueDate: new Date('2026-12-20T00:00:00.000Z'),
    reminderDaysBefore: 3, status: 'UNPAID', householdId: 'living-1', assignedMemberId: null,
    isRecurring: false, assignedMember: null, payments: [], ...overrides,
  });

  beforeEach(() => {
    prisma = {
      $transaction: vi.fn(async (callback) => callback(prisma)),
      householdBill: { create: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn(), delete: vi.fn() },
      billPayment: { aggregate: vi.fn().mockResolvedValue({ _sum: { amount: null } }), create: vi.fn(), findMany: vi.fn(), deleteMany: vi.fn() },
      membership: { findFirst: vi.fn().mockResolvedValue({ id: 'membership-1' }), findMany: vi.fn() },
      user: { findUnique: vi.fn().mockResolvedValue({ fullName: 'Roommate One' }) },
      reminder: { findUnique: vi.fn().mockResolvedValue(null), upsert: vi.fn(), updateMany: vi.fn() },
      auditLog: { create: vi.fn() },
      notification: { createMany: vi.fn().mockResolvedValue({ count: 2 }) },
    };
    service = new BillsService(prisma);
  });

  it('creates and edits persisted bill fields, assignee, and linked reminder', async () => {
    prisma.householdBill.create.mockResolvedValue(bill());
    await service.create('living-1', 'owner-1', {
      name: 'Internet', provider: 'ISP', category: 'Internet', amount: 50,
      billingPeriod: 'December 2026', dueDate: '2026-12-20', issueDate: '2026-12-01',
      assignedMemberId: 'roommate-1', reminderDaysBefore: 5, frequency: 'Monthly', isRecurring: true,
    });
    expect(prisma.membership.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ workspaceId: 'living-1', userId: 'roommate-1' }) }));
    expect(prisma.householdBill.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ category: 'Internet', billingPeriod: 'December 2026', assignedMemberId: 'roommate-1', reminderDaysBefore: 5 }) }));
    expect(prisma.reminder.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { billId: 'bill-1' } }));

    prisma.householdBill.findFirst.mockResolvedValue(bill());
    prisma.householdBill.update.mockResolvedValue(bill({ name: 'Updated Internet', category: 'Other' }));
    await service.update('living-1', 'bill-1', 'owner-1', { name: 'Updated Internet', category: 'Other', dueDate: '2026-12-22' });
    expect(prisma.householdBill.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'bill-1' }, data: expect.objectContaining({ name: 'Updated Internet', dueDate: new Date('2026-12-22') }) }));
    expect(prisma.reminder.upsert).toHaveBeenCalledTimes(2);
  });

  it('appends payment actor, amount, and date and marks paid only after the balance is covered', async () => {
    prisma.householdBill.findFirst.mockResolvedValue(bill());
    prisma.billPayment.aggregate.mockResolvedValue({ _sum: { amount: 20 } });
    prisma.billPayment.create.mockResolvedValue({ id: 'payment-1' });
    prisma.householdBill.update.mockResolvedValue(bill({ status: 'PAID', payments: [{ id: 'payment-1' }] }));
    const result = await service.recordPayment('living-1', 'bill-1', 'roommate-1', { amount: 30, paidAt: '2026-12-10T10:00:00Z' });
    expect(prisma.billPayment.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ payerId: 'roommate-1', payerNameSnapshot: 'Roommate One', amount: expect.anything(), paidAt: new Date('2026-12-10T10:00:00Z') }) }));
    expect(prisma.householdBill.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'PAID' } }));
    expect(prisma.reminder.updateMany).toHaveBeenCalledWith({ where: { billId: 'bill-1' }, data: { isCompleted: true } });
    expect(result.status).toBe('PAID');
  });

  it('keeps a partial payment pending and returns append-only payment history', async () => {
    prisma.householdBill.findFirst.mockResolvedValue(bill());
    prisma.billPayment.aggregate.mockResolvedValue({ _sum: { amount: 0 } });
    prisma.billPayment.create.mockResolvedValue({});
    prisma.householdBill.update.mockResolvedValue(bill({ status: 'PENDING' }));
    await service.recordPayment('living-1', 'bill-1', 'roommate-1', { amount: 10 });
    expect(prisma.householdBill.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'PENDING' } }));
    prisma.billPayment.findMany.mockResolvedValue([{ id: 'older' }, { id: 'newer' }]);
    await expect(service.paymentHistory('living-1', 'bill-1')).resolves.toHaveLength(2);
    expect(prisma.billPayment.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { billId: 'bill-1', workspaceId: 'living-1' } }));
  });

  it('derives overdue status from due date and rejects non-member assignees', async () => {
    expect(calculateBillStatus('UNPAID', '2026-12-01', new Date('2026-12-02T12:00:00Z'))).toBe('OVERDUE');
    expect(calculateBillStatus('PAID', '2026-12-01', new Date('2026-12-02T12:00:00Z'))).toBe('PAID');
    prisma.membership.findFirst.mockResolvedValue(null);
    await expect(service.create('living-1', 'owner-1', { name: 'Rent', category: 'Rent', amount: 100, dueDate: '2026-12-20', assignedMemberId: 'provider-1' })).rejects.toThrow(BadRequestException);
  });

  it('scopes bill lookups and payment history to the requested workspace', async () => {
    prisma.householdBill.findFirst.mockResolvedValue(null);
    await expect(service.paymentHistory('other-workspace', 'bill-1')).rejects.toThrow(NotFoundException);
    expect(prisma.householdBill.findFirst).toHaveBeenCalledWith({ where: { id: 'bill-1', householdId: 'other-workspace' } });
  });

  it('validates assignee membership in the same workspace and disconnects reminders safely on deletion', async () => {
    prisma.householdBill.findFirst.mockResolvedValue(bill());
    prisma.membership.findFirst.mockResolvedValue(null);
    await expect(service.update('living-1', 'bill-1', 'owner-1', { assignedMemberId: 'outsider' })).rejects.toThrow(BadRequestException);
    expect(prisma.membership.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ workspaceId: 'living-1', userId: 'outsider', status: 'ACTIVE' }) }));

    prisma.householdBill.findFirst.mockResolvedValue(bill());
    await service.delete('living-1', 'bill-1', 'owner-1');
    expect(prisma.reminder.updateMany).toHaveBeenCalledWith({ where: { billId: 'bill-1' }, data: { isCompleted: true, billId: null } });
    expect(prisma.householdBill.delete).toHaveBeenCalledWith({ where: { id: 'bill-1' } });
    expect(prisma.billPayment.deleteMany).not.toHaveBeenCalled();
  });

  it('sends one deduplicated upcoming or overdue notification to every active owner and roommate', async () => {
    prisma.householdBill.findMany.mockResolvedValue([bill({ dueDate: new Date('2026-12-03T00:00:00Z'), reminderDaysBefore: 3 })]);
    prisma.membership.findMany.mockResolvedValue([
      { userId: 'owner-1', user: { accountSettings: { billReminders: true } } },
      { userId: 'roommate-1', user: { accountSettings: { billReminders: true } } },
      { userId: 'roommate-opted-out', user: { accountSettings: { billReminders: false } } },
    ]);
    await service.runReminderNotifications(new Date('2026-12-02T12:00:00Z'));
    expect(prisma.membership.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: 'ACTIVE', role: { name: { in: ['OWNER', 'ROOMMATE'] } } }),
    }));
    const recipientRows = prisma.notification.createMany.mock.calls[0][0].data;
    expect(recipientRows).toHaveLength(2);
    expect(recipientRows.map((item: any) => item.userId)).not.toContain('roommate-opted-out');
    expect(new Set(recipientRows.map((item: any) => item.dedupeKey)).size).toBe(2);
    await service.runReminderNotifications(new Date('2026-12-02T12:15:00Z'));
    expect(prisma.notification.createMany).toHaveBeenCalledTimes(2);
    expect(prisma.notification.createMany.mock.calls[1][0]).toMatchObject({ skipDuplicates: true });
    expect(prisma.notification.createMany.mock.calls[1][0].data.map((item: any) => item.dedupeKey)).toEqual(recipientRows.map((item: any) => item.dedupeKey));
  });

  it('emits an overdue event with stable per-member dedupe keys after the due date', async () => {
    prisma.householdBill.findMany.mockResolvedValue([bill({ dueDate: new Date('2026-12-01T00:00:00Z'), reminderDaysBefore: 3 })]);
    prisma.membership.findMany.mockResolvedValue([
      { userId: 'owner-1', user: { accountSettings: { billReminders: true } } },
      { userId: 'roommate-1', user: { accountSettings: { billReminders: true } } },
      { userId: 'roommate-2', user: { accountSettings: { billReminders: true } } },
    ]);
    await service.runReminderNotifications(new Date('2026-12-02T12:00:00Z'));
    const notifications = prisma.notification.createMany.mock.calls[0][0].data;
    expect(notifications).toHaveLength(3);
    expect(notifications.every((item: any) => item.type === 'BILL_OVERDUE')).toBe(true);
    expect(notifications.map((item: any) => item.dedupeKey)).toEqual(expect.arrayContaining([
      'bill:bill-1:20261201:OVERDUE:owner-1',
      'bill:bill-1:20261201:OVERDUE:roommate-1',
      'bill:bill-1:20261201:OVERDUE:roommate-2',
    ]));
  });
});
