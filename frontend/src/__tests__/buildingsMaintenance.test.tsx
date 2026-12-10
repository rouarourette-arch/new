import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useDataMock = vi.fn();
vi.mock('../contexts/DataContext', () => ({ useData: () => useDataMock() }));

import { BuildingsMaintenancePage } from '../pages/buildings/BuildingsMaintenancePage';

function renderPage(role: string, options: { errors?: string[]; loading?: boolean } = {}) {
  useDataMock.mockReturnValue({
    tickets: [{ id: 'request-1', ticketNumber: 'MR-1', title: 'Lift noise', location: 'Shared area: Elevator', priority: 'HIGH', status: 'IN_PROGRESS', description: 'Noise at night', createdAt: '2026-12-01', completionPending: true, history: [{ id: 'history-1', action: 'INTERVENTION_STATUS_IN_PROGRESS_TO_COMPLETED', createdAt: '2026-12-02T10:00:00.000Z', actorName: 'Service Tech' }] }],
    addTicket: vi.fn(), updateTicketStatus: vi.fn(), reviewMaintenanceRequest: vi.fn(),
    providers: [
      { id: 'approved-provider', name: 'Approved Service', isApprovedForBuilding: true },
      { id: 'pending-provider', name: 'Pending Service', isApprovedForBuilding: false },
    ],
    interventions: [], createIntervention: vi.fn(), updateIntervention: vi.fn(),
    activeWorkspace: { id: 'building-1', name: 'Cedar Residence', role, permissions: role === 'RESIDENT'
      ? ['maintenance:view', 'maintenance:submit']
      : role === 'PROVIDER' ? ['interventions:update'] : ['maintenance:view', 'maintenance:submit', 'maintenance:process', 'interventions:assign', 'interventions:update'] },
    units: [
      { id: 'apt-own', unitNumber: '101', residentUserId: 'resident-1' },
      { id: 'apt-other', unitNumber: '102', residentUserId: 'resident-2' },
    ],
    currentUser: { id: 'resident-1' },
    isWorkspaceDataLoading: options.loading ?? false,
    workspaceDataErrors: options.errors ?? [],
    refreshBuildingData: vi.fn().mockResolvedValue(undefined),
  });
  return renderToStaticMarkup(<MemoryRouter><BuildingsMaintenancePage /></MemoryRouter>);
}

describe('BuildingsMaintenancePage', () => {
  beforeEach(() => useDataMock.mockReset());

  it('shows location, status history, and completion confirmation only to management', () => {
    const markup = renderPage('MANAGER');
    expect(markup).toContain('Shared area: Elevator');
    expect(markup).toContain('intervention status in progress to completed');
    expect(markup).toContain('Confirm Completion');
    expect(markup).toContain('Submit Maintenance Request');
  });

  it('keeps residents read only and leaves their request submission action available', () => {
    const markup = renderPage('RESIDENT');
    expect(markup).toContain('Submit Maintenance Request');
    expect(markup).not.toContain('Confirm Completion');
    expect(markup).not.toContain('Dispatch Contractor');
  });

  it('shows the maintenance load error with a retry action and a loading state', () => {
    expect(renderPage('OWNER', { errors: ['maintenanceTickets could not be loaded.'] })).toContain('Retry');
    expect(renderPage('OWNER', { loading: true })).toContain('Loading maintenance requests and interventions');
  });

  it('offers a refresh when a successful earlier response may have gone stale', () => {
    expect(renderPage('OWNER')).toContain('Refresh requests');
  });
});
