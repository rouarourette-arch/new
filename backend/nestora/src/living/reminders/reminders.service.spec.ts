import { BadRequestException, NotFoundException } from '@nestjs/common';
import { RemindersService } from './reminders.service.js';

describe('RemindersService', () => {
  let service: RemindersService;
  let prisma: any;
  const reminder = (overrides: Record<string, unknown> = {}) => ({
    id: 'reminder-1', title: 'Pay electricity', message: '', category: 'GENERAL',
    reminderDate: new Date('2026-12-10T09:00:00.000Z'), isCompleted: false,
    householdId: 'living-1', userId: 'owner-1', assignedMemberId: null,
    ...overrides,
  });

  beforeEach(() => {
    prisma = {
      $transaction: vi.fn(async (callback) => callback(prisma)),
      reminder: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn(), delete: vi.fn() },
      membership: { findFirst: vi.fn().mockResolvedValue({ id: 'active-membership' }), findMany: vi.fn() },
      notification: { createMany: vi.fn().mockResolvedValue({ count: 2 }) },
      auditLog: { create: vi.fn() },
    };
    service = new RemindersService(prisma);
  });

  it('creates and persists a reminder with an optional description and active assignee', async () => {
    prisma.reminder.create.mockResolvedValue(reminder({ user: { id: 'owner-1', fullName: 'Owner' }, assignedMember: { id: 'roommate-1', fullName: 'Roommate' } }));
    const created = await service.create('living-1', 'owner-1', {
      title: 'Pay electricity', reminderDate: '2026-12-10T09:00:00Z', assignedMemberId: 'roommate-1',
    });
    expect(prisma.reminder.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ title: 'Pay electricity', message: '', userId: 'owner-1', assignedMemberId: 'roommate-1' }),
    }));
    expect(prisma.membership.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ workspaceId: 'living-1', userId: 'roommate-1', status: 'ACTIVE', role: { name: { in: ['OWNER', 'ROOMMATE'] } } }) }));
    expect(created.user.fullName).toBe('Owner');
    expect(created.assignedMember.fullName).toBe('Roommate');
  });

  it('lists reminders only in the requested household with creator and assignee details', async () => {
    const expected = [reminder({ user: { id: 'owner-1' }, assignedMember: { id: 'roommate-1' } })];
    prisma.reminder.findMany.mockResolvedValue(expected);
    await expect(service.findAll('living-1')).resolves.toBe(expected);
    expect(prisma.reminder.findMany).toHaveBeenCalledWith({
      where: { householdId: 'living-1' },
      include: { user: { select: { id: true, fullName: true, avatar: true } }, assignedMember: { select: { id: true, fullName: true, avatar: true } } },
      orderBy: [{ isCompleted: 'asc' }, { reminderDate: 'asc' }],
    });
  });

  it('rejects inactive, cross-workspace, and PROVIDER assignees', async () => {
    prisma.membership.findFirst.mockResolvedValue(null);
    await expect(service.create('living-1', 'owner-1', { title: 'Reminder', reminderDate: '2026-12-10T09:00:00Z', assignedMemberId: 'provider-1' })).rejects.toThrow(BadRequestException);
    expect(prisma.membership.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ workspaceId: 'living-1', userId: 'provider-1' }) }));
  });

  it('edits content, due time, assignment, and completion in the scoped workspace', async () => {
    prisma.reminder.findFirst.mockResolvedValue(reminder());
    prisma.reminder.update.mockResolvedValue(reminder({ title: 'Updated', reminderDate: new Date('2026-12-11T10:30:00.000Z'), isCompleted: true, assignedMemberId: 'roommate-1' }));
    const updated = await service.update('living-1', 'reminder-1', 'owner-1', {
      title: 'Updated', message: '', reminderDate: '2026-12-11T10:30:00Z', isCompleted: true, assignedMemberId: 'roommate-1',
    });
    expect(prisma.reminder.findFirst).toHaveBeenCalledWith({ where: { id: 'reminder-1', householdId: 'living-1' } });
    expect(prisma.reminder.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ title: 'Updated', message: '', reminderDate: new Date('2026-12-11T10:30:00Z'), isCompleted: true, assignedMemberId: 'roommate-1' }),
    }));
    expect(updated.isCompleted).toBe(true);
  });

  it('returns not found for another workspace and will not update its reminder', async () => {
    prisma.reminder.findFirst.mockResolvedValue(null);
    await expect(service.update('other-workspace', 'reminder-1', 'owner-1', { title: 'Hijack' })).rejects.toThrow(NotFoundException);
    expect(prisma.reminder.update).not.toHaveBeenCalled();
  });

  it('deletes only a reminder in the requested workspace', async () => {
    prisma.reminder.findFirst.mockResolvedValue(reminder());
    await service.delete('living-1', 'reminder-1', 'owner-1');
    expect(prisma.reminder.delete).toHaveBeenCalledWith({ where: { id: 'reminder-1' } });
    prisma.reminder.findFirst.mockResolvedValue(null);
    await expect(service.delete('other-workspace', 'reminder-1', 'owner-1')).rejects.toThrow(NotFoundException);
  });

  it('fans out in-app reminders to active OWNER/ROOMMATE members and honors reminder preferences', async () => {
    prisma.reminder.findMany.mockResolvedValue([reminder()]);
    prisma.membership.findMany.mockResolvedValue([
      { userId: 'owner-1', user: { accountSettings: { reminderNotifications: true } } },
      { userId: 'roommate-1', user: { accountSettings: { reminderNotifications: true } } },
      { userId: 'roommate-opted-out', user: { accountSettings: { reminderNotifications: false } } },
    ]);
    const result = await service.runReminderNotifications(new Date('2026-12-09T10:00:00Z'));
    const notificationData = prisma.notification.createMany.mock.calls[0][0].data;
    expect(result.created).toBe(2);
    expect(notificationData.map((item: any) => item.userId)).toEqual(['owner-1', 'roommate-1']);
    expect(notificationData.every((item: any) => item.type === 'REMINDER_DUE_SOON')).toBe(true);
    expect(prisma.reminder.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ isCompleted: false, billId: null }) }));
    expect(prisma.membership.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ workspaceId: 'living-1', status: 'ACTIVE', role: { name: { in: ['OWNER', 'ROOMMATE'] } } }) }));
  });

  it('deduplicates each member/event and emits a separate overdue event', async () => {
    prisma.reminder.findMany.mockResolvedValue([reminder({ reminderDate: new Date('2026-12-10T09:00:00Z') })]);
    prisma.membership.findMany.mockResolvedValue([
      { userId: 'owner-1', user: { accountSettings: { reminderNotifications: true } } },
      { userId: 'roommate-1', user: { accountSettings: { reminderNotifications: true } } },
    ]);
    await service.runReminderNotifications(new Date('2026-12-10T10:00:00Z'));
    const overdueItems = prisma.notification.createMany.mock.calls[0][0].data;
    expect(overdueItems.map((item: any) => item.dedupeKey)).toEqual([
      'reminder:reminder-1:2026-12-10T09:00:00.000Z:OVERDUE:owner-1',
      'reminder:reminder-1:2026-12-10T09:00:00.000Z:OVERDUE:roommate-1',
    ]);
    expect(prisma.notification.createMany.mock.calls[0][0].skipDuplicates).toBe(true);
    await service.runReminderNotifications(new Date('2026-12-10T10:15:00Z'));
    expect(prisma.notification.createMany.mock.calls[1][0].data.map((item: any) => item.dedupeKey)).toEqual(overdueItems.map((item: any) => item.dedupeKey));
  });
});
