import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateReminderDto, UpdateReminderDto } from './dto/create-reminder.dto.js';

@Injectable()
export class RemindersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(householdId: string, userId: string, dto: CreateReminderDto) {
    const reminder = await this.prisma.reminder.create({
      data: {
        title: dto.title.trim(),
        message: dto.message.trim(),
        category: dto.category?.trim() || 'GENERAL',
        reminderDate: new Date(dto.reminderDate),
        isCompleted: false,
        householdId,
        userId,
      },
      include: {
        user: { select: { id: true, fullName: true, avatar: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'REMINDER_CREATED',
        entityType: 'REMINDER',
        entityId: reminder.id,
        userId,
        workspaceId: householdId,
      },
    });

    return reminder;
  }

  async findAll(householdId: string) {
    return this.prisma.reminder.findMany({
      where: { householdId },
      include: {
        user: { select: { id: true, fullName: true, avatar: true } },
      },
      orderBy: [{ isCompleted: 'asc' }, { reminderDate: 'asc' }],
    });
  }

  async update(
    householdId: string,
    reminderId: string,
    userId: string,
    dto: UpdateReminderDto,
  ) {
    const reminder = await this.prisma.reminder.findFirst({
      where: { id: reminderId, householdId },
    });

    if (!reminder) {
      throw new NotFoundException(`Reminder ${reminderId} not found`);
    }

    const updated = await this.prisma.reminder.update({
      where: { id: reminderId },
      data: {
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.message ? { message: dto.message.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
        ...(dto.reminderDate ? { reminderDate: new Date(dto.reminderDate) } : {}),
        ...(dto.isCompleted !== undefined ? { isCompleted: dto.isCompleted } : {}),
      },
      include: {
        user: { select: { id: true, fullName: true, avatar: true } },
      },
    });

    return updated;
  }

  async delete(householdId: string, reminderId: string, userId: string) {
    const reminder = await this.prisma.reminder.findFirst({
      where: { id: reminderId, householdId },
    });

    if (!reminder) {
      throw new NotFoundException(`Reminder ${reminderId} not found`);
    }

    await this.prisma.reminder.delete({
      where: { id: reminderId },
    });

    return { message: 'Reminder deleted successfully' };
  }
}

