import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { BILL_CATEGORIES, CreateBillDto, RecordBillPaymentDto, UpdateBillDto } from './dto/create-bill.dto.js';
import { ContributionPointsService } from '../contribution-points/contribution-points.service.js';

const BILL_INCLUDE = {
  assignedMember: { select: { id: true, fullName: true, email: true } },
  payments: { include: { payer: { select: { id: true, fullName: true } } }, orderBy: { paidAt: 'desc' as const } },
};

export function calculateBillStatus(status: string, dueDate: Date | string, now = new Date()) {
  if (status === 'PAID') return 'PAID';
  const due = typeof dueDate === 'string' ? dueDate.slice(0, 10) : dueDate.toISOString().slice(0, 10);
  const today = now.toISOString().slice(0, 10);
  if (due < today) return 'OVERDUE';
  return status === 'PENDING' ? 'PENDING' : 'UNPAID';
}

@Injectable()
export class BillsService {
  private readonly pointsService: ContributionPointsService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() contributionPoints?: ContributionPointsService,
  ) {
    this.pointsService = contributionPoints ?? new ContributionPointsService(prisma);
  }

  async create(workspaceId: string, userId: string, dto: CreateBillDto) {
    this.validateDates(dto.issueDate, dto.dueDate);
    if (dto.reminderDaysBefore !== undefined && (!Number.isInteger(dto.reminderDaysBefore) || dto.reminderDaysBefore < 0 || dto.reminderDaysBefore > 30)) {
      throw new BadRequestException('reminderDaysBefore must be an integer between 0 and 30.');
    }
    await this.validateAssignee(workspaceId, dto.assignedMemberId);
    return this.prisma.$transaction(async (tx) => {
      const bill = await tx.householdBill.create({
        data: {
          name: dto.name.trim(), provider: dto.provider?.trim() || null, category: this.validateCategory(dto.category),
          amount: new Prisma.Decimal(dto.amount.toFixed(2)), billingPeriod: dto.billingPeriod?.trim() || null,
          frequency: dto.frequency?.trim() || null,
          issueDate: dto.issueDate ? new Date(dto.issueDate) : null, dueDate: new Date(dto.dueDate),
          isRecurring: dto.isRecurring ?? false, reminderDaysBefore: dto.reminderDaysBefore ?? 3,
          status: 'UNPAID', householdId: workspaceId, assignedMemberId: dto.assignedMemberId || null,
        }, include: BILL_INCLUDE,
      });
      await this.syncBillReminder(tx, bill, userId);
      await tx.auditLog.create({ data: { action: 'BILL_CREATED', entityType: 'BILL', entityId: bill.id, userId, workspaceId } });
      return this.present(bill);
    });
  }

  async findAll(workspaceId: string) {
    const bills = await this.prisma.householdBill.findMany({
      where: { householdId: workspaceId }, include: BILL_INCLUDE,
      orderBy: [{ dueDate: 'asc' }, { name: 'asc' }],
    });
    return bills.map((bill) => this.present(bill));
  }

  async findOne(workspaceId: string, billId: string) {
    const bill = await this.prisma.householdBill.findFirst({ where: { id: billId, householdId: workspaceId }, include: BILL_INCLUDE });
    if (!bill) throw new NotFoundException(`Bill ${billId} not found`);
    return this.present(bill);
  }

  async update(workspaceId: string, billId: string, userId: string, dto: UpdateBillDto) {
    const existing = await this.requireBill(workspaceId, billId);
    const issueDate = dto.issueDate !== undefined ? dto.issueDate : existing.issueDate?.toISOString().slice(0, 10);
    const dueDate = dto.dueDate ?? existing.dueDate.toISOString().slice(0, 10);
    this.validateDates(issueDate || undefined, dueDate);
    if (dto.reminderDaysBefore !== undefined && (!Number.isInteger(dto.reminderDaysBefore) || dto.reminderDaysBefore < 0 || dto.reminderDaysBefore > 30)) {
      throw new BadRequestException('reminderDaysBefore must be an integer between 0 and 30.');
    }
    if (dto.assignedMemberId !== undefined) await this.validateAssignee(workspaceId, dto.assignedMemberId);

    return this.prisma.$transaction(async (tx) => {
      let updated = await tx.householdBill.update({
        where: { id: billId }, include: BILL_INCLUDE,
        data: {
          ...(dto.name != null ? { name: dto.name.trim() } : {}),
          ...(dto.provider !== undefined ? { provider: dto.provider?.trim() || null } : {}),
          ...(dto.category !== undefined ? { category: this.validateCategory(dto.category) } : {}),
          ...(dto.amount != null ? { amount: new Prisma.Decimal(dto.amount.toFixed(2)) } : {}),
          ...(dto.billingPeriod !== undefined ? { billingPeriod: dto.billingPeriod?.trim() || null } : {}),
          ...(dto.frequency !== undefined ? { frequency: dto.frequency?.trim() || null } : {}),
          ...(dto.issueDate !== undefined ? { issueDate: dto.issueDate ? new Date(dto.issueDate) : null } : {}),
          ...(dto.dueDate != null ? { dueDate: new Date(dto.dueDate) } : {}),
          ...(dto.isRecurring != null ? { isRecurring: dto.isRecurring } : {}),
          ...(dto.reminderDaysBefore !== undefined ? { reminderDaysBefore: dto.reminderDaysBefore } : {}),
          ...(dto.assignedMemberId !== undefined ? { assignedMemberId: dto.assignedMemberId || null } : {}),
        },
      });
      const paymentTotal = await tx.billPayment.aggregate({ where: { billId }, _sum: { amount: true } });
      if (paymentTotal._sum.amount) {
        const derivedPaymentState = Number(paymentTotal._sum.amount) >= Number(updated.amount) ? 'PAID' : 'PENDING';
        if (updated.status !== derivedPaymentState) {
          updated = await tx.householdBill.update({ where: { id: billId }, data: { status: derivedPaymentState }, include: BILL_INCLUDE });
        }
      }
      await this.syncBillReminder(tx, updated, userId);
      await tx.auditLog.create({ data: { action: 'BILL_UPDATED', entityType: 'BILL', entityId: billId, userId, workspaceId } });
      return this.present(updated);
    });
  }

  async updateStatus(workspaceId: string, billId: string, userId: string, status: 'UNPAID' | 'PENDING') {
    const bill = await this.requireBill(workspaceId, billId);
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.householdBill.update({ where: { id: bill.id }, data: { status }, include: BILL_INCLUDE });
      await this.syncBillReminder(tx, result, userId);
      await tx.auditLog.create({ data: { action: 'BILL_STATUS_UPDATED', entityType: 'BILL', entityId: bill.id, userId, workspaceId } });
      return result;
    });
    return this.present(updated);
  }

  async recordPayment(workspaceId: string, billId: string, userId: string, dto: RecordBillPaymentDto) {
    if (!Number.isFinite(dto.amount) || dto.amount <= 0) throw new BadRequestException('Payment amount must be positive.');
    const paidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();
    if (Number.isNaN(paidAt.getTime())) throw new BadRequestException('Invalid payment date.');
    return this.prisma.$transaction(async (tx) => {
      const bill = await tx.householdBill.findFirst({ where: { id: billId, householdId: workspaceId } });
      if (!bill) throw new NotFoundException(`Bill ${billId} not found`);
      const payer = await tx.user.findUnique({ where: { id: userId }, select: { fullName: true } });
      if (!payer) throw new NotFoundException('Payer not found.');
      const previous = await tx.billPayment.aggregate({ where: { billId }, _sum: { amount: true } });
      const payment = await tx.billPayment.create({
        data: {
          billId, payerId: userId, payerNameSnapshot: payer.fullName, billNameSnapshot: bill.name,
          workspaceId, amount: new Prisma.Decimal(dto.amount.toFixed(2)), paidAt,
        },
      });
      await this.pointsService.awardProportionalPayment(
        {
          householdId: workspaceId,
          userId,
          actionType: 'BILL_PAYMENT_RECORDED',
          entityType: 'BILL',
          parentEntityId: billId,
          paymentEntityId: payment.id,
          paidAmount: dto.amount,
          totalAmount: Number(bill.amount),
          idempotencyKey: `BILL_PAYMENT:${payment.id}`,
        },
        tx,
      );
      const totalPaid = Number(previous._sum.amount ?? 0) + dto.amount;
      const updated = await tx.householdBill.update({
        where: { id: billId }, data: { status: totalPaid >= Number(bill.amount) ? 'PAID' : 'PENDING' }, include: BILL_INCLUDE,
      });
      if (updated.status === 'PAID') await tx.reminder.updateMany({ where: { billId }, data: { isCompleted: true } });
      await tx.auditLog.create({ data: { action: 'BILL_PAYMENT_RECORDED', entityType: 'BILL', entityId: billId, userId, workspaceId } });
      return this.present(updated);
    });
  }

  async paymentHistory(workspaceId: string, billId: string) {
    await this.requireBill(workspaceId, billId);
    return this.prisma.billPayment.findMany({
      where: { billId, workspaceId }, include: { payer: { select: { id: true, fullName: true } } },
      orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async delete(workspaceId: string, billId: string, userId: string) {
    await this.requireBill(workspaceId, billId);
    await this.prisma.$transaction(async (tx) => {
      await tx.reminder.updateMany({ where: { billId }, data: { isCompleted: true, billId: null } });
      await tx.householdBill.delete({ where: { id: billId } });
      await tx.auditLog.create({ data: { action: 'BILL_DELETED', entityType: 'BILL', entityId: billId, userId, workspaceId } });
    });
    return { message: 'Bill deleted successfully' };
  }

  async runReminderNotifications(now = new Date()) {
    const bills = await this.prisma.householdBill.findMany({
      where: { status: { not: 'PAID' }, household: { workspace: { status: 'ACTIVE' } } },
    });
    let created = 0;
    const today = now.toISOString().slice(0, 10);
    for (const bill of bills) {
      const due = bill.dueDate.toISOString().slice(0, 10);
      const daysBefore = (Date.parse(`${due}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000;
      const event = daysBefore < 0 ? 'OVERDUE' : daysBefore <= bill.reminderDaysBefore ? 'DUE_SOON' : null;
      if (!event) continue;
      const memberships = await this.prisma.membership.findMany({
        where: { workspaceId: bill.householdId, status: 'ACTIVE', role: { name: { in: ['OWNER', 'ROOMMATE'] } } },
        select: { userId: true, user: { select: { accountSettings: { select: { billReminders: true } } } } },
      });
      const recipients = memberships.filter((membership) => membership.user.accountSettings?.billReminders !== false);
      if (!recipients.length) continue;
      const dateKey = due.replaceAll('-', '');
      const data = recipients.map(({ userId }) => ({
        userId, workspaceId: bill.householdId,
        title: event === 'OVERDUE' ? 'Household bill overdue' : 'Household bill due soon',
        message: event === 'OVERDUE'
          ? `${bill.name} is overdue (due ${due}).`
          : `${bill.name} is due ${due} (${daysBefore} day${daysBefore === 1 ? '' : 's'} remaining).`,
        type: `BILL_${event}`, isRead: false,
        dedupeKey: `bill:${bill.id}:${dateKey}:${event}:${userId}`,
      }));
      const result = await this.prisma.notification.createMany({ data, skipDuplicates: true });
      created += result.count;
    }
    return { created };
  }

  private async requireBill(workspaceId: string, billId: string) {
    const bill = await this.prisma.householdBill.findFirst({ where: { id: billId, householdId: workspaceId } });
    if (!bill) throw new NotFoundException(`Bill ${billId} not found`);
    return bill;
  }

  private async validateAssignee(workspaceId: string, userId?: string | null) {
    if (!userId) return;
    const membership = await this.prisma.membership.findFirst({
      where: { workspaceId, userId, status: 'ACTIVE', role: { name: { in: ['OWNER', 'ROOMMATE'] } } },
      select: { id: true },
    });
    if (!membership) throw new BadRequestException('Assigned member must be an active OWNER or ROOMMATE in this household.');
  }

  private validateDates(issueDate?: string, dueDate?: string) {
    if (issueDate && dueDate && issueDate.slice(0, 10) > dueDate.slice(0, 10)) {
      throw new BadRequestException('Issue date cannot be later than the due date.');
    }
  }

  private validateCategory(category?: string) {
    if (!category || !BILL_CATEGORIES.includes(category as (typeof BILL_CATEGORIES)[number])) {
      throw new BadRequestException('Unsupported bill category.');
    }
    return category;
  }

  private async syncBillReminder(tx: Prisma.TransactionClient, bill: any, creatorId: string) {
    const base = bill.dueDate as Date;
    const reminderDate = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() - bill.reminderDaysBefore, 9));
    const current = await tx.reminder.findUnique({ where: { billId: bill.id } });
    const userId = bill.assignedMemberId || current?.userId || creatorId;
    const reminderData = {
      title: `Pay ${bill.name}`,
      message: `${bill.category} bill${bill.billingPeriod ? ` for ${bill.billingPeriod}` : ''} is due ${base.toISOString().slice(0, 10)}.`,
      category: 'BILL', reminderDate, isCompleted: bill.status === 'PAID',
      householdId: bill.householdId, userId,
    };
    await tx.reminder.upsert({
      where: { billId: bill.id },
      create: { ...reminderData, billId: bill.id },
      update: reminderData,
    });
  }

  private present<T extends { status: string; dueDate: Date }>(bill: T): T & { status: string } {
    return { ...bill, status: calculateBillStatus(bill.status, bill.dueDate) };
  }
}
