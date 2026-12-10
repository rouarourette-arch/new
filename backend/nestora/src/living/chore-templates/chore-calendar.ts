import { BadRequestException } from '@nestjs/common';
import { ChoreFrequency } from '../../../../generated/prisma/client.js';

const DAY_MS = 86_400_000;
const formatterCache = new Map<string, Intl.DateTimeFormat>();

export function calendarDateFromDatabase(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function databaseDateFromCalendar(value: string): Date {
  assertCalendarDate(value);
  return new Date(`${value}T00:00:00.000Z`);
}

export function addCalendarDays(value: string, days: number): string {
  assertCalendarDate(value);
  if (!Number.isInteger(days)) throw new BadRequestException('Calendar day offset must be an integer');
  const [year, month, day] = value.split('-').map(Number);
  const result = new Date(Date.UTC(year, month - 1, day + days));
  return result.toISOString().slice(0, 10);
}

export function localCalendarDateAt(instant: Date, timezone: string): string {
  const formatter = getDateFormatter(timezone);
  const parts = formatter.formatToParts(instant);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get('year')}-${values.get('month')}-${values.get('day')}`;
}

export function recurrenceCalendarDates(
  frequency: ChoreFrequency,
  customIntervalDays: number | null,
  startDate: string,
  fromDate: string,
  throughDate: string,
  endDate: string | null,
): string[] {
  assertCalendarDate(startDate);
  assertCalendarDate(fromDate);
  assertCalendarDate(throughDate);
  if (endDate) assertCalendarDate(endDate);

  const interval = frequency === ChoreFrequency.DAILY
    ? 1
    : frequency === ChoreFrequency.WEEKLY
      ? 7
      : customIntervalDays;
  if (typeof interval !== 'number' || !Number.isInteger(interval) || interval <= 0) {
    throw new BadRequestException('CUSTOM recurrence requires a positive customIntervalDays value');
  }
  const recurrenceInterval = interval;

  const lowerBound = startDate > fromDate ? startDate : fromDate;
  const upperBound = endDate && endDate < throughDate ? endDate : throughDate;
  if (lowerBound > upperBound) return [];

  const daysAfterStart = calendarDayOrdinal(lowerBound) - calendarDayOrdinal(startDate);
  const firstOccurrenceIndex = Math.max(0, Math.ceil(daysAfterStart / recurrenceInterval));
  let candidate = addCalendarDays(startDate, firstOccurrenceIndex * recurrenceInterval);
  const dates: string[] = [];

  while (candidate <= upperBound) {
    dates.push(candidate);
    candidate = addCalendarDays(candidate, recurrenceInterval);
  }
  return dates;
}

/** Returns the final millisecond before the next local calendar date begins. */
export function endOfLocalCalendarDateUtc(value: string, timezone: string): Date {
  assertCalendarDate(value);
  const nextDate = addCalendarDays(value, 1);
  const targetOrdinal = calendarDayOrdinal(nextDate);
  const nominalStart = databaseDateFromCalendar(nextDate).getTime();

  // Bracket the first instant of the target local date. Calendar dates are
  // monotonic across DST shifts even when the local clock skips or repeats an hour.
  let low = nominalStart - 2 * DAY_MS;
  let high = nominalStart + 2 * DAY_MS;
  while (calendarDayOrdinal(localCalendarDateAt(new Date(low), timezone)) >= targetOrdinal) {
    low -= 2 * DAY_MS;
  }
  while (calendarDayOrdinal(localCalendarDateAt(new Date(high), timezone)) < targetOrdinal) {
    high += 2 * DAY_MS;
  }

  while (high - low > 1) {
    const middle = low + Math.floor((high - low) / 2);
    if (calendarDayOrdinal(localCalendarDateAt(new Date(middle), timezone)) >= targetOrdinal) {
      high = middle;
    } else {
      low = middle;
    }
  }

  return new Date(high - 1);
}

function getDateFormatter(timezone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timezone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    formatterCache.set(timezone, formatter);
  }
  return formatter;
}

function calendarDayOrdinal(value: string): number {
  const [year, month, day] = value.split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}

function assertCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException(`Invalid calendar date: ${value}`);
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException(`Invalid calendar date: ${value}`);
  }
}
