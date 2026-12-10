import { ChoreFrequency } from '../../../../generated/prisma/client.js';
import {
  addCalendarDays,
  endOfLocalCalendarDateUtc,
  localCalendarDateAt,
  recurrenceCalendarDates,
} from './chore-calendar.js';

describe('chore calendar calculations', () => {
  it('uses calendar-date arithmetic across month and leap-day boundaries', () => {
    expect(addCalendarDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addCalendarDays('2028-02-29', 1)).toBe('2028-03-01');
  });

  it('anchors DAILY dates to startDate and emits no dates before the local current date', () => {
    expect(recurrenceCalendarDates(
      ChoreFrequency.DAILY,
      null,
      '2026-03-07',
      '2026-03-09',
      '2026-03-11',
      null,
    )).toEqual(['2026-03-09', '2026-03-10', '2026-03-11']);
  });

  it('anchors WEEKLY dates to startDate rather than the generation date', () => {
    expect(recurrenceCalendarDates(
      ChoreFrequency.WEEKLY,
      null,
      '2026-01-01',
      '2026-01-02',
      '2026-01-20',
      null,
    )).toEqual(['2026-01-08', '2026-01-15']);
  });

  it('uses the configured CUSTOM interval in calendar days', () => {
    expect(recurrenceCalendarDates(
      ChoreFrequency.CUSTOM,
      3,
      '2026-01-01',
      '2026-01-04',
      '2026-01-11',
      '2026-01-10',
    )).toEqual(['2026-01-04', '2026-01-07', '2026-01-10']);
  });

  it('uses the workspace timezone to determine the current local date', () => {
    const instant = new Date('2026-01-01T23:30:00.000Z');
    expect(localCalendarDateAt(instant, 'Africa/Tunis')).toBe('2026-01-02');
    expect(localCalendarDateAt(instant, 'America/Los_Angeles')).toBe('2026-01-01');
  });

  it('calculates the final millisecond of a local day across spring and fall DST changes', () => {
    expect(endOfLocalCalendarDateUtc('2026-03-08', 'America/New_York').toISOString())
      .toBe('2026-03-09T03:59:59.999Z');
    expect(endOfLocalCalendarDateUtc('2026-11-01', 'America/New_York').toISOString())
      .toBe('2026-11-02T04:59:59.999Z');
  });
});
