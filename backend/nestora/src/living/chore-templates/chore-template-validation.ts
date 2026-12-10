import { BadRequestException } from '@nestjs/common';
import { ChoreFrequency } from '../../../../generated/prisma/client.js';

export interface ChoreScheduleInput {
  title: string;
  frequency: ChoreFrequency;
  customIntervalDays?: number;
  startDate: string;
  endDate?: string;
  dueOffsetDays?: number;
}

export function validateChoreScheduleInput(dto: ChoreScheduleInput) {
  if (dto.title.trim().length < 2) {
    throw new BadRequestException('Title must contain at least 2 characters');
  }
  const startDate = parseChoreCalendarDate(dto.startDate, 'startDate');
  const endDate = dto.endDate !== undefined
    ? parseChoreCalendarDate(dto.endDate, 'endDate')
    : null;
  validateChoreDateRange(startDate, endDate);

  if (dto.frequency === ChoreFrequency.CUSTOM) {
    if (!Number.isInteger(dto.customIntervalDays) || (dto.customIntervalDays ?? 0) <= 0) {
      throw new BadRequestException('CUSTOM recurrence requires a positive customIntervalDays value');
    }
  } else if (dto.customIntervalDays !== undefined) {
    throw new BadRequestException('customIntervalDays is only allowed for CUSTOM recurrence');
  }
  if (dto.dueOffsetDays !== undefined && (!Number.isInteger(dto.dueOffsetDays) || dto.dueOffsetDays < 0)) {
    throw new BadRequestException('dueOffsetDays must be a non-negative integer');
  }
  return { startDate, endDate };
}

export function parseChoreCalendarDate(value: string, field: string): Date {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException(`${field} must be a valid YYYY-MM-DD calendar date`);
  }
  return date;
}

export function validateChoreDateRange(startDate: Date, endDate: Date | null) {
  if (endDate && endDate < startDate) {
    throw new BadRequestException('endDate cannot be earlier than startDate');
  }
}
