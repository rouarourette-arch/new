import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateReminderDto, UpdateReminderDto } from './dto/create-reminder.dto.js';

const REMINDER_INCLUDE = {
  user: { select: { id: true, fullName: true, avatar: true } },
  assignedMember: { select: { id: true, fullName: true, avatar: true } },
};
const DUE_SOON_WINDOW_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class RemindersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(householdId: string, userId: string, dto: CreateReminderDto) {
    await this.validateAssignee(householdId, dto.assignedMemberId);
    return this.prisma.$transaction(async (tx) => {
      const reminder = await tx.reminder.create({
        data: {
          title: dto.title.trim(),
          message: dto.message?.trim() ?? '',
          category: dto.category?.trim() || 'GENERAL',
          reminderDate: new Date(dto.reminderDate),
          isCompleted: false,
          householdId,
          userId,
          assignedMemberId: dto.assignedMemberId || null,
        },
        include: REMINDER_INCLUDE,
      });
      await tx.auditLog.create({
        data: { action: 'REMINDER_CREATED', entityType: 'REMINDER', entityId: reminder.id, userId, workspaceId: householdId },
      });
      return reminder;
    });
  }

  async findAll(householdId: string) {
    return this.prisma.reminder.findMany({
      where: { householdId },
      include: REMINDER_INCLUDE,
      orderBy: [{ isCompleted: 'asc' }, { reminderDate: 'asc' }],
    });
  }

  async update(householdId: string, reminderId: string, userId: string, dto: UpdateReminderDto) {
    await this.findScoped(householdId, reminderId);
    if (dto.assignedMemberId !== undefined) await this.validateAssignee(householdId, dto.assignedMemberId);
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.reminder.update({
        where: { id: reminderId },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.message !== undefined ? { message: dto.message.trim() } : {}),
          ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
          ...(dto.reminderDate !== undefined ? { reminderDate: new Date(dto.reminderDate) } : {}),
          ...(dto.isCompleted !== undefined ? { isCompleted: dto.isCompleted } : {}),
          ...(dto.assignedMemberId !== undefined ? { assignedMemberId: dto.assignedMemberId || null } : {}),
        },
        include: REMINDER_INCLUDE,
      });
      await tx.auditLog.create({
        data: {
          action: dto.isCompleted === true ? 'REMINDER_COMPLETED' : dto.isCompleted === false ? 'REMINDER_REOPENED' : 'REMINDER_UPDATED',
          entityType: 'REMINDER', entityId: reminderId, userId, workspaceId: householdId,
        },
      });
      return updated;
    });
  }

  async delete(householdId: string, reminderId: string, userId: string) {
    await this.findScoped(householdId, reminderId);
    await this.prisma.$transaction(async (tx) => {
      await tx.reminder.delete({ where: { id: reminderId } });
      await tx.auditLog.create({
        data: { action: 'REMINDER_DELETED', entityType: 'REMINDER', entityId: reminderId, userId, workspaceId: householdId },
      });
    });
    return { message: 'Reminder deleted successfully' };
  }

  /** Called by the existing Living scheduler. Bill-linked reminders use the Bills scheduler. */
  async runReminderNotifications(now = new Date()) {
    const windowEnd = new Date(now.getTime() + DUE_SOON_WINDOW_MS);
    const reminders = await this.prisma.reminder.findMany({
      where: {
        isCompleted: false,
        billId: null,
        household: { workspace: { status: 'ACTIVE' } },
        reminderDate: { lte: windowEnd },
      },
      select: { id: true, title: true, reminderDate: true, householdId: true },
    });
    let created = 0;
    for (const reminder of reminders) {
      const overdue = reminder.reminderDate.getTime() <= now.getTime();
      const event = overdue ? 'OVERDUE' : 'DUE_SOON';
      const dueKey = reminder.reminderDate.toISOString();
      const memberships = await this.prisma.membership.findMany({
        where: { workspaceId: reminder.householdId, status: 'ACTIVE', role: { name: { in: ['OWNER', 'ROOMMATE'] } } },
        select: { userId: true, user: { select: { accountSettings: { select: { reminderNotifications: true } } } } },
      });
      const recipients = memberships.filter((member) => member.user.accountSettings?.reminderNotifications !== false);
      if (!recipients.length) continue;
      const data = recipients.map(({ userId }) => ({
        userId,
        workspaceId: reminder.householdId,
        title: overdue ? 'Household reminder overdue' : 'Household reminder due soon',
        message: overdue
          ? `${reminder.title} was due ${dueKey}.`
          : `${reminder.title} is due by ${dueKey}.`,
        type: `REMINDER_${event}`,
        isRead: false,
        dedupeKey: `reminder:${reminder.id}:${dueKey}:${event}:${userId}`,
      }));
      const result = await this.prisma.notification.createMany({ data, skipDuplicates: true });
      created += result.count;
    }
    return { created };
  }

  private async findScoped(householdId: string, reminderId: string) {
    const reminder = await this.prisma.reminder.findFirst({ where: { id: reminderId, householdId } });
    if (!reminder) throw new NotFoundException(`Reminder ${reminderId} not found`);
    return reminder;
  }

  private async validateAssignee(householdId: string, userId?: string | null) {
    if (!userId) return;
    const membership = await this.prisma.membership.findFirst({
      where: { workspaceId: householdId, userId, status: 'ACTIVE', role: { name: { in: ['OWNER', 'ROOMMATE'] } } },
      select: { id: true },
    });
    if (!membership) throw new BadRequestException('Assignee must be an active OWNER or ROOMMATE in this household.');
  }
}
