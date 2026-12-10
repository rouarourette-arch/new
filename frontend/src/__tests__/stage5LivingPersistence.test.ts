import { livingService } from '../services/livingService';
import { apiClient } from '../services/apiClient';

describe('Stage 5: Living Shared Persistence & API Integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  // 1. House Rules
  describe('House Rules API', () => {
    it('fetches rules and calculates consensus & user agreement flags', async () => {
      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
        rules: [
          {
            id: 'rul-1',
            title: 'Quiet Hours',
            description: 'No loud music after 22:00',
            category: 'Noise & Quiet Hours',
            updatedAt: '2026-11-18T10:00:00Z',
            agreedByCount: 4,
            totalMembers: 4,
            isActive: true,
            hasUserAgreed: true,
            author: { id: 'u-1', fullName: 'Alice' },
          },
        ],
      });

      const rules = await livingService.getRules('ws-living-1');
      expect(rules).toHaveLength(1);
      expect(rules[0].agreedByCount).toBe(4);
      expect(rules[0].hasUserAgreed).toBe(true);
      expect(rules[0].category).toBe('Noise & Quiet Hours');
    });

    it('acknowledges a rule through backend API endpoint', async () => {
      vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
        rule: {
          id: 'rul-1',
          title: 'Quiet Hours',
          agreedByCount: 3,
          totalMembers: 4,
          hasUserAgreed: true,
        },
      });

      const res = await livingService.acknowledgeRule('ws-living-1', 'rul-1');
      expect(apiClient.post).toHaveBeenCalledWith(
        '/households/ws-living-1/rules/rul-1/acknowledge',
        {}
      );
      expect(res.hasUserAgreed).toBe(true);
    });
  });

  // 2. Onboarding Checklist
  describe('Onboarding Checklist API', () => {
    it('toggles onboarding item status', async () => {
      vi.spyOn(apiClient, 'patch').mockResolvedValueOnce({
        item: {
          id: 'onb-1',
          roommateName: 'Bob',
          checklistStatus: 'COMPLETED',
        },
      });

      const res = await livingService.toggleOnboardingItem('ws-living-1', 'onb-1');
      expect(apiClient.patch).toHaveBeenCalledWith(
        '/households/ws-living-1/onboarding/onb-1/toggle',
        {}
      );
      expect(res.checklistStatus).toBe('COMPLETED');
    });
  });

  // 3. Guest Registry
  describe('Guest Registry API', () => {
    it('registers a new guest and lists visits', async () => {
      vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
        guest: {
          id: 'gst-1',
          guestName: 'Charlie',
          status: 'EXPECTED',
        },
      });

      const res = await livingService.createGuest('ws-living-1', {
        guestName: 'Charlie',
        arrivalDate: '2026-12-01T12:00:00Z',
        departureDate: '2026-12-03T12:00:00Z',
      });

      expect(apiClient.post).toHaveBeenCalledWith(
        '/households/ws-living-1/guests',
        expect.objectContaining({ guestName: 'Charlie' })
      );
      expect(res.guestName).toBe('Charlie');
    });
  });

  // 4. Facilities & Reservations
  describe('Facilities & Reservations API', () => {
    it('creates a facility reservation and logs equipment inspection', async () => {
      vi.spyOn(apiClient, 'post')
        .mockResolvedValueOnce({
          reservation: {
            id: 'res-1',
            title: 'Group Cooking',
            status: 'CONFIRMED',
          },
        })
        .mockResolvedValueOnce({
          inspection: {
            id: 'insp-1',
            status: 'PASSED',
          },
        });

      const res = await livingService.createReservation('ws-living-1', 'fac-1', {
        title: 'Group Cooking',
        startTime: '2026-12-01T18:00:00Z',
        endTime: '2026-12-01T20:00:00Z',
      });
      expect(res.status).toBe('CONFIRMED');

      const insp = await livingService.recordInspection('ws-living-1', 'fac-1', {
        status: 'PASSED',
        notes: 'Sanitized counters',
      });
      expect(insp.status).toBe('PASSED');
    });
  });

  // 5. Household Maintenance
  describe('Household Maintenance API', () => {
    it('submits a repair ticket and transitions status to RESOLVED', async () => {
      vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
        request: {
          id: 'hm-1',
          title: 'Dripping Faucet',
          category: 'Plumbing',
          urgency: 'Medium',
          status: 'SUBMITTED',
        },
      });

      vi.spyOn(apiClient, 'patch').mockResolvedValueOnce({
        request: {
          id: 'hm-1',
          title: 'Dripping Faucet',
          status: 'RESOLVED',
        },
      });

      const created = await livingService.createMaintenanceRequest('ws-living-1', {
        title: 'Dripping Faucet',
        category: 'Plumbing',
        urgency: 'Medium',
        room: 'Kitchen',
        description: 'Drip underneath',
      });
      expect(created.status).toBe('SUBMITTED');

      const updated = await livingService.updateMaintenanceRequest('ws-living-1', 'hm-1', {
        status: 'RESOLVED',
      });
      expect(updated.status).toBe('RESOLVED');
    });
  });

  // 6. Calendar Events
  describe('Calendar Events API', () => {
    it('creates and deletes household calendar events', async () => {
      vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
        event: {
          id: 'evt-1',
          title: 'Movie Night',
          location: 'Living Room',
        },
      });
      vi.spyOn(apiClient, 'delete').mockResolvedValueOnce({});

      const evt = await livingService.createCalendarEvent('ws-living-1', {
        title: 'Movie Night',
        location: 'Living Room',
        startDate: '2026-12-05T20:00:00Z',
        endDate: '2026-12-05T23:00:00Z',
      });
      expect(evt.title).toBe('Movie Night');

      await livingService.deleteCalendarEvent('ws-living-1', 'evt-1');
      expect(apiClient.delete).toHaveBeenCalledWith('/households/ws-living-1/calendar-events/evt-1');
    });
  });

  // 7. Reminders API
  describe('Reminders API', () => {
    it('creates, updates and deletes reminders', async () => {
      vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
        reminder: {
          id: 'rem-1',
          title: 'Pay Wifi',
          category: 'BILL',
          reminderDate: '2026-12-01T10:00:00Z',
          isCompleted: false,
          user: { id: 'owner-1', fullName: 'Demo Owner' },
          assignedMemberId: 'roommate-1',
          assignedMember: { id: 'roommate-1', fullName: 'Demo Roommate' },
        },
      });
      vi.spyOn(apiClient, 'patch').mockResolvedValueOnce({
        reminder: {
          id: 'rem-1',
          isCompleted: true,
        },
      });
      vi.spyOn(apiClient, 'delete').mockResolvedValueOnce({});

      const created = await livingService.createReminder('ws-living-1', {
        title: 'Pay Wifi',
        category: 'BILL',
        reminderDate: '2026-12-01T10:00:00Z',
        assignedMemberId: 'roommate-1',
      });
      expect(created.title).toBe('Pay Wifi');
      expect(created.category).toBe('BILL');
      expect(created.message).toBe('');
      expect(created.createdBy?.fullName).toBe('Demo Owner');
      expect(created.assignedMember?.fullName).toBe('Demo Roommate');
      expect(apiClient.post).toHaveBeenCalledWith('/households/ws-living-1/reminders', expect.objectContaining({ assignedMemberId: 'roommate-1' }));

      const updated = await livingService.updateReminder('ws-living-1', 'rem-1', {
        isCompleted: true,
      });
      expect(updated.isCompleted).toBe(true);

      await livingService.deleteReminder('ws-living-1', 'rem-1');
      expect(apiClient.delete).toHaveBeenCalledWith('/households/ws-living-1/reminders/rem-1');
    });
  });
});
