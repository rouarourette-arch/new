import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiClient } = vi.hoisted(() => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

vi.mock('../services/apiClient', () => ({ apiClient }));

import { buildingsService } from '../services/buildingsService';

describe('building calendar meeting actions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('persists meeting edits through the existing workspace-scoped meeting endpoint', async () => {
    apiClient.patch.mockResolvedValue({ meeting: { id: 'meeting-1' } });
    await buildingsService.updateMeeting('building-1', 'meeting-1', {
      title: 'Updated assembly', description: 'Agenda', meetingDate: '2026-12-09T17:00:00.000Z',
    });
    expect(apiClient.patch).toHaveBeenCalledWith('/buildings/building-1/meetings/meeting-1', {
      title: 'Updated assembly', description: 'Agenda', meetingDate: '2026-12-09T17:00:00.000Z',
    });
  });

  it('uses the persisted meeting delete operation and propagates failures', async () => {
    const failure = new Error('Delete denied');
    apiClient.delete.mockRejectedValue(failure);
    await expect(buildingsService.deleteMeeting('building-1', 'meeting-1')).rejects.toBe(failure);
    expect(apiClient.delete).toHaveBeenCalledWith('/buildings/building-1/meetings/meeting-1');
  });

  it('updates vote lifecycle through the workspace-scoped API', async () => {
    apiClient.patch.mockResolvedValue({ vote: { id: 'vote-1', status: 'CLOSED' } });
    await buildingsService.updateVote('building-1', 'vote-1', { status: 'CLOSED' });
    expect(apiClient.patch).toHaveBeenCalledWith('/buildings/building-1/votes/vote-1', { status: 'CLOSED' });
  });

  it('calls the existing create and publish endpoints with workspace scoped IDs', async () => {
    apiClient.post.mockResolvedValueOnce({ meeting: { id: 'meeting-1' } }).mockResolvedValueOnce({ vote: { id: 'vote-1' } });
    await buildingsService.createMeeting('building-1', { title: 'Annual assembly', meetingDate: '2027-04-15T17:00:00.000Z' });
    await buildingsService.createVote('building-1', 'meeting-1', { title: 'Approve roof repair', startDate: '2027-04-15T18:00:00.000Z', endDate: '2027-04-20T18:00:00.000Z' });
    expect(apiClient.post).toHaveBeenNthCalledWith(1, '/buildings/building-1/meetings', { title: 'Annual assembly', meetingDate: '2027-04-15T17:00:00.000Z' });
    expect(apiClient.post).toHaveBeenNthCalledWith(2, '/buildings/building-1/meetings/meeting-1/votes', { title: 'Approve roof repair', startDate: '2027-04-15T18:00:00.000Z', endDate: '2027-04-20T18:00:00.000Z' });
  });

  it('submits a resident ballot to the existing response endpoint', async () => {
    apiClient.post.mockResolvedValue({ message: 'Vote cast successfully' });
    await buildingsService.castVote('building-1', 'vote-1', 'ABSTAIN');
    expect(apiClient.post).toHaveBeenCalledWith('/buildings/building-1/votes/vote-1/respond', { choice: 'ABSTAIN' });
  });

  it('maps the authenticated resident ballot choice without relying on other members’ responses', async () => {
    apiClient.get.mockResolvedValue({ meetings: [{
      id: 'meeting-1', title: 'Assembly', meetingDate: '2026-12-07T18:00:00.000Z', status: 'VOTING_OPEN',
      votes: [{ id: 'vote-1', title: 'Roof repair', status: 'OPEN', startDate: '2026-12-07T17:00:00.000Z', endDate: '2026-12-08T17:00:00.000Z', userVote: 'FOR', responses: [] }],
    }] });
    const [meeting] = await buildingsService.getMeetings('building-1', 'resident-1');
    expect(meeting.agendaItems[0].userVote).toBe('FOR');
    expect(apiClient.get).toHaveBeenCalledWith('/buildings/building-1/meetings');
  });
});
