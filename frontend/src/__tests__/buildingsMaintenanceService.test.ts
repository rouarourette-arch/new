import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }));
vi.mock('../services/apiClient', () => ({ apiClient: { get: getMock } }));

import { buildingsService } from '../services/buildingsService';

describe('buildingsService.getTickets', () => {
  beforeEach(() => getMock.mockReset());

  it('requests the selected workspace and maps the returned persisted request rows', async () => {
    const workspaceId = '10000000-0000-4000-8000-000000000002';
    getMock.mockResolvedValue({ requests: [
      {
        id: 'request-1', title: 'Entrance lighting repair scheduled', status: 'ACCEPTED',
        locationLabel: 'Entrance', priority: 'MEDIUM', createdAt: '2026-12-01T09:00:00.000Z',
        description: 'Replace the entrance fixture.',
        interventions: [{ status: 'SCHEDULED', serviceProviderId: 'provider-1', serviceProvider: { companyName: 'FixIt Services' } }],
      },
    ] });

    await expect(buildingsService.getTickets(workspaceId)).resolves.toEqual([expect.objectContaining({
      id: 'request-1', title: 'Entrance lighting repair scheduled', status: 'ACCEPTED',
      location: 'Shared area: Entrance', assignedProviderName: 'FixIt Services', assignedProviderId: 'provider-1',
    })]);
    expect(getMock).toHaveBeenCalledWith(`/buildings/${workspaceId}/maintenance-requests`);
  });
});
