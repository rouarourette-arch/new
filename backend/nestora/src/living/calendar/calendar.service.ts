import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateCalendarEventDto, UpdateCalendarEventDto } from './dto/create-calendar-event.dto.js';

@Injectable()
export class CalendarService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    householdId: string,
    userId: string,
    dto: CreateCalendarEventDto,
  ) {
    const start = new Date(dto.startDate);
    const end = new Date(dto.endDate);

    if (end < start) {
      throw new BadRequestException('End date cannot be earlier than start date');
    }

    const event = await this.prisma.calendarEvent.create({
      data: {
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        location: dto.location?.trim() || null,
        startDate: start,
        endDate: end,
        householdId,
        creatorId: userId,
      },
      include: {
        creator: { select: { id: true, fullName: true, avatar: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'CALENDAR_EVENT_CREATED',
        entityType: 'CALENDAR_EVENT',
        entityId: event.id,
        userId,
        workspaceId: householdId,
      },
    });

    return event;
  }

  async findAll(
    householdId: string,
    filters?: { fromDate?: string; toDate?: string },
  ) {
    return this.prisma.calendarEvent.findMany({
      where: {
        householdId,
        ...(filters?.fromDate || filters?.toDate
          ? {
              startDate: {
                ...(filters.fromDate ? { gte: new Date(filters.fromDate) } : {}),
                ...(filters.toDate ? { lte: new Date(filters.toDate) } : {}),
              },
            }
          : {}),
      },
      include: {
        creator: { select: { id: true, fullName: true, avatar: true } },
      },
      orderBy: { startDate: 'asc' },
    });
  }

  async update(
    householdId: string,
    eventId: string,
    userId: string,
    dto: UpdateCalendarEventDto,
  ) {
    const event = await this.prisma.calendarEvent.findFirst({
      where: { id: eventId, householdId },
    });

    if (!event) {
      throw new NotFoundException(`Calendar event ${eventId} not found`);
    }

    const start = dto.startDate ? new Date(dto.startDate) : event.startDate;
    const end = dto.endDate ? new Date(dto.endDate) : event.endDate;

    if (end < start) {
      throw new BadRequestException('End date cannot be earlier than start date');
    }

    const updated = await this.prisma.calendarEvent.update({
      where: { id: eventId },
      data: {
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() || null }
          : {}),
        ...(dto.location !== undefined
          ? { location: dto.location?.trim() || null }
          : {}),
        ...(dto.startDate ? { startDate: start } : {}),
        ...(dto.endDate ? { endDate: end } : {}),
      },
      include: {
        creator: { select: { id: true, fullName: true, avatar: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: { action: 'CALENDAR_EVENT_UPDATED', entityType: 'CALENDAR_EVENT', entityId: eventId, userId, workspaceId: householdId },
    });

    return updated;
  }

  async delete(householdId: string, eventId: string, userId: string) {
    const event = await this.prisma.calendarEvent.findFirst({
      where: { id: eventId, householdId },
    });

    if (!event) {
      throw new NotFoundException(`Calendar event ${eventId} not found`);
    }

    await this.prisma.calendarEvent.delete({
      where: { id: eventId },
    });

    await this.prisma.auditLog.create({
      data: { action: 'CALENDAR_EVENT_DELETED', entityType: 'CALENDAR_EVENT', entityId: eventId, userId, workspaceId: householdId },
    });

    return { message: 'Calendar event deleted successfully' };
  }
}

