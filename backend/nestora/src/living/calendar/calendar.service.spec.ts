import { CalendarService } from './calendar.service.js';

describe('CalendarService activity history', () => {
  let service: CalendarService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      calendarEvent: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue({ id: 'event-1', startDate: new Date('2026-12-10T10:00:00Z'), endDate: new Date('2026-12-10T11:00:00Z') }),
        update: vi.fn().mockResolvedValue({ id: 'event-1' }),
        delete: vi.fn().mockResolvedValue({ id: 'event-1' }),
      },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
    };
    service = new CalendarService(prisma);
  });

  it('returns an empty event list for a household with no saved calendar events', async () => {
    await expect(service.findAll('ws-1')).resolves.toEqual([]);
    expect(prisma.calendarEvent.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { householdId: 'ws-1' },
      orderBy: { startDate: 'asc' },
    }));
  });

  it('records the actor, event, and household when an event is edited', async () => {
    await service.update('ws-1', 'event-1', 'user-1', { title: 'Updated event' });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: { action: 'CALENDAR_EVENT_UPDATED', entityType: 'CALENDAR_EVENT', entityId: 'event-1', userId: 'user-1', workspaceId: 'ws-1' },
    });
  });

  it('records the actor, event, and household when an event is deleted', async () => {
    await service.delete('ws-1', 'event-1', 'user-1');
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: { action: 'CALENDAR_EVENT_DELETED', entityType: 'CALENDAR_EVENT', entityId: 'event-1', userId: 'user-1', workspaceId: 'ws-1' },
    });
  });
});
