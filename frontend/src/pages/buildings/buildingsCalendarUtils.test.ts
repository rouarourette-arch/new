import { describe, expect, it } from 'vitest';
import { buildBuildingCalendarEvents, calendarDate, calendarEventActions, eventsForCalendarPeriod, projectBuildingCalendarSourceResults, toMeetingIsoDate } from './buildingsCalendarUtils';

describe('building calendar event projection', () => {
  it('keeps successful event sources when an optional source request fails', async () => {
    const [interventions, meetings, contributions] = await Promise.allSettled([
      Promise.reject(new Error('forbidden')),
      Promise.resolve([{ id: 'meeting-1', title: 'Assembly', date: '2026-12-08', status: 'SCHEDULED' as const, agendaItems: [] }]),
      Promise.resolve([]),
    ]);

    const result = projectBuildingCalendarSourceResults([interventions, meetings, contributions]);
    expect(result.failedSources).toEqual(['maintenance interventions']);
    expect(result.events.map((event) => event.sourceType)).toEqual(['MEETING']);
  });

  it('treats empty event sources as a valid empty calendar', () => {
    expect(buildBuildingCalendarEvents([], [], [])).toEqual([]);
  });

  it('projects persisted meetings, scheduled interventions, and one deadline per expense/date', () => {
    const events = buildBuildingCalendarEvents(
      [
        { id: 'meeting-1', title: 'Assembly', date: '2026-12-08', status: 'SCHEDULED', agendaItems: [], description: 'Budget review' },
        { id: 'cancelled', title: 'Cancelled', date: '2026-12-09', status: 'CANCELLED', agendaItems: [] },
      ],
      [{ id: 'work-1', instructions: 'Replace pump', plannedDate: '2026-12-10', status: 'ASSIGNED', maintenanceRequestId: 'req-1', serviceProviderId: 'provider-1', maintenanceRequest: { id: 'req-1', title: 'Water pump', location: 'Shared area: basement', description: 'Pump noise' } }],
      [
        { id: 'c1', expenseId: 'expense-1', purpose: 'Lift repair', dueDate: '2026-12-12', totalDue: 100, unitNumber: '101', status: 'UNPAID' },
        { id: 'c2', expenseId: 'expense-1', purpose: 'Lift repair', dueDate: '2026-12-12', totalDue: 100, unitNumber: '102', status: 'UNPAID' },
      ],
    );

    expect(events.map(({ type, date }) => [type, date])).toEqual([
      ['MEETING', '2026-12-08'], ['MAINTENANCE', '2026-12-10'], ['CONTRIBUTION', '2026-12-12'],
    ]);
    expect(events[2].location).toBe('2 apartments');
  });

  it('projects providers only their assigned intervention records', () => {
    const events = buildBuildingCalendarEvents(
      [{ id: 'meeting-1', title: 'Assembly', date: '2026-12-08', status: 'SCHEDULED', agendaItems: [] }],
      [{ id: 'work-1', instructions: 'Repair', plannedDate: '2026-12-10', status: 'ASSIGNED', maintenanceRequestId: 'req-1', serviceProviderId: 'provider-1' }],
      [{ id: 'c1', expenseId: 'e1', purpose: 'Dues', dueDate: '2026-12-12', totalDue: 20, status: 'UNPAID' }],
      false,
    );
    expect(events.map((event) => event.sourceType)).toEqual(['INTERVENTION']);
  });

  it('keeps dates stable, validates impossible dates, and bounds week/day views', () => {
    expect(calendarDate('2026-12-03T23:30:00-05:00')).toBe('2026-12-03');
    expect(calendarDate('2026-02-30')).toBe('');
    const meetingDate = toMeetingIsoDate('2026-12-03', '18:30');
    expect(meetingDate).not.toBeNull();
    expect(new Date(meetingDate!).getHours()).toBe(18);
    expect(new Date(meetingDate!).getMinutes()).toBe(30);
    const events: import('./buildingsCalendarUtils').BuildingCalendarEvent[] = [
      { id: 'a', rawId: 'a', sourceType: 'MEETING' as const, type: 'MEETING' as const, title: 'A', date: '2026-12-03', time: '18:30', location: null, organizer: null, description: null, status: 'PLANNED' },
      { id: 'b', rawId: 'b', sourceType: 'MEETING' as const, type: 'MEETING' as const, title: 'B', date: '2026-12-15', time: null, location: null, organizer: null, description: null, status: 'PLANNED' },
    ];
    expect(eventsForCalendarPeriod(events, 'ALL', 'day', new Date(2026, 11, 3)).map((event) => event.id)).toEqual(['a']);
    expect(eventsForCalendarPeriod(events, 'ALL', 'week', new Date(2026, 11, 3)).map((event) => event.id)).toEqual(['a']);
  });

  it('limits meeting edit/delete actions to managers with the meeting permission', () => {
    const meeting = buildBuildingCalendarEvents(
      [{ id: 'm-1', title: 'Assembly', date: '2026-12-08', status: 'PLANNED', agendaItems: [] }], [], [],
    )[0];
    expect(calendarEventActions(meeting, 'OWNER', true)).toMatchObject({ canEdit: true, canDelete: true });
    expect(calendarEventActions(meeting, 'MANAGER', false)).toMatchObject({ canEdit: false, canDelete: false });
    expect(calendarEventActions(meeting, 'RESIDENT', true)).toMatchObject({ canEdit: false, canDelete: false });
    expect(calendarEventActions(meeting, 'PROVIDER', true)).toMatchObject({ canEdit: false, canDelete: false });
  });

  it('routes source actions to the original intervention, contribution, meeting, or provider assignment', () => {
    const meeting = buildBuildingCalendarEvents([{ id: 'meeting /1', title: 'Meeting', date: '2026-12-08', status: 'PLANNED', agendaItems: [] }], [], [])[0];
    const intervention = buildBuildingCalendarEvents([], [{ id: 'int-1', instructions: '', plannedDate: '2026-12-10', status: 'ASSIGNED', maintenanceRequestId: 'req-1', serviceProviderId: 'sp-1' }], [])[0];
    const contribution = buildBuildingCalendarEvents([], [], [{ id: 'c-1', purpose: 'Dues', dueDate: '2026-12-12', totalDue: 10, status: 'UNPAID' }])[0];
    expect(calendarEventActions(meeting, 'OWNER', true).sourcePath).toContain('meetingId=meeting%20%2F1');
    expect(calendarEventActions(intervention, 'MANAGER', false).sourcePath).toContain('requestId=req-1');
    expect(calendarEventActions({ ...intervention, providerAssignmentId: 'assignment-1' }, 'PROVIDER', false).sourcePath).toBe('/app/provider/assignments/assignment-1');
    expect(calendarEventActions(contribution, 'RESIDENT', false).sourcePath).toContain('contributionId=c-1');
  });
});
