import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateBillDto, UpdateBillDto } from './dto/create-bill.dto.js';
import { Prisma } from '../../../../generated/prisma/client.js';

@Injectable()
export class BillsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(householdId: string, userId: string, dto: CreateBillDto) {
    const bill = await this.prisma.householdBill.create({
      data: {
        name: dto.name.trim(),
        amount: new Prisma.Decimal(dto.amount.toFixed(2)),
        dueDate: new Date(dto.dueDate),
        isRecurring: dto.isRecurring || false,
        status: (dto.status || 'PENDING').toUpperCase(),
        householdId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'BILL_CREATED',
        entityType: 'BILL',
        entityId: bill.id,
        userId,
        workspaceId: householdId,
      },
    });

    return bill;
  }

  async findAll(householdId: string) {
    return this.prisma.householdBill.findMany({
      where: { householdId },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
    });
  }

  async findOne(householdId: string, billId: string) {
    const bill = await this.prisma.householdBill.findFirst({
      where: { id: billId, householdId },
    });

    if (!bill) {
      throw new NotFoundException(`Bill ${billId} not found`);
    }

    return bill;
  }

  async update(
    householdId: string,
    billId: string,
    userId: string,
    dto: UpdateBillDto,
  ) {
    const bill = await this.prisma.householdBill.findFirst({
      where: { id: billId, householdId },
    });

    if (!bill) {
      throw new NotFoundException(`Bill ${billId} not found`);
    }

    const updated = await this.prisma.householdBill.update({
      where: { id: billId },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.amount !== undefined
          ? { amount: new Prisma.Decimal(dto.amount.toFixed(2)) }
          : {}),
        ...(dto.dueDate ? { dueDate: new Date(dto.dueDate) } : {}),
        ...(dto.isRecurring !== undefined ? { isRecurring: dto.isRecurring } : {}),
        ...(dto.status ? { status: dto.status.trim().toUpperCase() } : {}),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'BILL_UPDATED',
        entityType: 'BILL',
        entityId: billId,
        userId,
        workspaceId: householdId,
      },
    });

    return updated;
  }

  async delete(householdId: string, billId: string, userId: string) {
    const bill = await this.prisma.householdBill.findFirst({
      where: { id: billId, householdId },
    });

    if (!bill) {
      throw new NotFoundException(`Bill ${billId} not found`);
    }

    await this.prisma.householdBill.delete({
      where: { id: billId },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'BILL_DELETED',
        entityType: 'BILL',
        entityId: billId,
        userId,
        workspaceId: householdId,
      },
    });

    return { message: 'Bill deleted successfully' };
  }
}

