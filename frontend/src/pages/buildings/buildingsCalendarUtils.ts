import type { AssemblyMeeting, CommonContribution, Intervention } from '../../types';

export type BuildingCalendarType = 'MEETING' | 'MAINTENANCE' | 'CONTRIBUTION';
export interface BuildingCalendarEvent {
  id: string;
  rawId: string;
  sourceType: 'MEETING' | 'INTERVENTION' | 'CONTRIBUTION';
  type: BuildingCalendarType;
  title: string;
  date: string;
  time: string | null;
  location: string | null;
  organizer: string | null;
  description: string | null;
  status: string;
  sourceRecordIds?: string[];
  providerAssignmentId?: string;
  maintenanceRequestId?: string;
}

export function calendarEventActions(event: BuildingCalendarEvent, role: string, canOrganizeMeetings: boolean) {
  const normalizedRole = role.toUpperCase();
  const manager = ['OWNER', 'MANAGER', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER'].includes(normalizedRole);
  const manageMeeting = manager && canOrganizeMeetings && event.sourceType === 'MEETING';
  let sourcePath = '/app/buildings/meetings';
  let sourceAction = 'Open in Building Meetings';
  if (event.sourceType === 'INTERVENTION') {
    sourcePath = normalizedRole === 'PROVIDER' && event.providerAssignmentId
      ? `/app/provider/assignments/${encodeURIComponent(event.providerAssignmentId)}`
      : `/app/buildings/maintenance?interventionId=${encodeURIComponent(event.rawId)}${event.maintenanceRequestId ? `&requestId=${encodeURIComponent(event.maintenanceRequestId)}` : ''}`;
    sourceAction = normalizedRole === 'PROVIDER' ? 'Open assigned intervention' : 'Open in Maintenance Dispatch';
  } else if (event.sourceType === 'CONTRIBUTION') {
    sourcePath = `/app/buildings/contributions?contributionId=${encodeURIComponent(event.sourceRecordIds?.[0] ?? event.rawId)}`;
    sourceAction = 'Open in Common Contributions';
  } else {
    sourcePath = `/app/buildings/meetings?meetingId=${encodeURIComponent(event.rawId)}`;
  }
  return { canEdit: manageMeeting, canDelete: manageMeeting, sourcePath, sourceAction };
}

export function calendarDate(value: string | Date | null | undefined): string {
  if (!value) return '';
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  const datePrefix = /^(\d{4}-\d{2}-\d{2})/.exec(value)?.[1];
  if (datePrefix) {
    const parsed = new Date(`${datePrefix}T00:00:00.000Z`);
    return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== datePrefix ? '' : datePrefix;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
}

export function toMeetingIsoDate(date: string, time = '12:00'): string | null {
  const normalized = calendarDate(date);
  if (!normalized || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const localMeetingDate = new Date(`${normalized}T${time}:00`);
  return Number.isNaN(localMeetingDate.getTime()) ? null : localMeetingDate.toISOString();
}

export function buildBuildingCalendarEvents(
  meetings: AssemblyMeeting[],
  interventions: Intervention[],
  contributions: CommonContribution[],
  includeBuildingWideEvents = true,
): BuildingCalendarEvent[] {
  const events: BuildingCalendarEvent[] = [];
  if (includeBuildingWideEvents) {
    meetings.forEach((meeting) => {
      const date = calendarDate(meeting.date);
      if (!date || (meeting.status as string) === 'CANCELLED') return;
      events.push({
        id: `meeting:${meeting.id}`, rawId: meeting.id, sourceType: 'MEETING', type: 'MEETING',
        title: meeting.title, date, time: meeting.time ?? null, location: meeting.location ?? null, organizer: null,
        description: meeting.description ?? null, status: meeting.status,
      });
    });

    const grouped = new Map<string, CommonContribution[]>();
    contributions.forEach((contribution) => {
      const date = calendarDate(contribution.dueDate);
      if (!date) return;
      const key = `${contribution.expenseId ?? contribution.id}:${date}`;
      grouped.set(key, [...(grouped.get(key) ?? []), contribution]);
    });
    grouped.forEach((allocations, key) => {
      const first = allocations[0];
      const units = [...new Set(allocations.map((row) => row.unitNumber).filter(Boolean))];
      events.push({
        id: `contribution:${key}`, rawId: first.id, sourceType: 'CONTRIBUTION',
        type: 'CONTRIBUTION', title: `${first.purpose || 'Building contribution'} due`, date: calendarDate(first.dueDate),
        time: null, location: units.length === 1 ? `Apartment ${units[0]}` : `${units.length} apartments`,
        organizer: 'Building contributions', description: null,
        status: [...new Set(allocations.map((row) => row.status))].join(', '),
        sourceRecordIds: allocations.map((row) => row.id),
      });
    });
  }

  interventions.forEach((intervention) => {
    const date = calendarDate(intervention.plannedDate);
    if (!date || intervention.status === 'CANCELLED') return;
    events.push({
      id: `intervention:${intervention.id}`, rawId: intervention.id, sourceType: 'INTERVENTION',
      type: 'MAINTENANCE',
      title: intervention.maintenanceRequest?.title || 'Scheduled maintenance work', date, time: null, status: intervention.status,
      location: intervention.maintenanceRequest?.location ?? null,
      organizer: intervention.serviceProvider?.name ?? null,
      description: intervention.instructions || intervention.maintenanceRequest?.description || null,
      maintenanceRequestId: intervention.maintenanceRequestId,
    });
  });

  return events.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

export function projectBuildingCalendarSourceResults(
  results: [
    PromiseSettledResult<Intervention[]>,
    PromiseSettledResult<AssemblyMeeting[]>,
    PromiseSettledResult<CommonContribution[]>,
  ],
): { events: BuildingCalendarEvent[]; failedSources: string[] } {
  const failedSources: string[] = [];
  const values = results.map((result, index) => {
    if (result.status === 'fulfilled') return result.value;
    failedSources.push(['maintenance interventions', 'meetings', 'contributions'][index]);
    return [];
  });
  return {
    events: buildBuildingCalendarEvents(
      values[1] as AssemblyMeeting[],
      values[0] as Intervention[],
      values[2] as CommonContribution[],
    ),
    failedSources,
  };
}

export function eventsForCalendarPeriod(
  events: BuildingCalendarEvent[],
  type: string,
  mode: 'month' | 'week' | 'day',
  currentDate: Date,
): BuildingCalendarEvent[] {
  const date = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`;
  let start = date;
  let end = date;
  if (mode === 'month') {
    start = `${date.slice(0, 7)}-01`;
    const lastDay = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate();
    end = `${date.slice(0, 7)}-${String(lastDay).padStart(2, '0')}`;
  } else if (mode === 'week') {
    const first = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());
    first.setDate(first.getDate() - first.getDay());
    const last = new Date(first);
    last.setDate(last.getDate() + 6);
    start = calendarDate(first);
    end = calendarDate(last);
  }
  return events.filter((event) => (type === 'ALL' || event.type === type) && event.date >= start && event.date <= end);
}
