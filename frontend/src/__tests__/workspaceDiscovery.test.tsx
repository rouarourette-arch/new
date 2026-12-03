import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/apiClient', () => ({ apiClient: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../contexts/DataContext', () => ({
  useData: () => ({ workspaces: [] as import('../types').Workspace[], refreshWorkspaces: vi.fn(), switchWorkspace: vi.fn() }),
}));
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ currentUser: { onboardingJourney: 'LIVING_MEMBER' } }),
}));

import { apiClient } from '../services/apiClient';
import { workspaceDiscoveryRoutes } from '../app/discoveryRoutes';
import { getJoinRequestAction, workspaceDiscoveryService } from '../services/workspaceDiscoveryService';
import { WorkspaceDiscoveryPage } from '../pages/shared-core/WorkspaceDiscoveryPage';
import { Modal } from '../components/ui/Modal';
import type { JoinRequestRecord } from '../services/workspaceDiscoveryService';

const requestRecord = (status: JoinRequestRecord['status'] = 'PENDING'): JoinRequestRecord => ({
  id: 'request-from-api', status, createdAt: '2026-11-26T10:00:00.000Z',
  reviewedAt: null, rejectionReason: null, cancelledAt: null,
  workspace: { id: 'workspace-from-api', name: 'A real workspace', type: 'LIVING' },
});

function renderDiscovery(type: 'LIVING' | 'BUILDING'): string {
  return renderToStaticMarkup(<MemoryRouter><WorkspaceDiscoveryPage type={type} /></MemoryRouter>);
}

describe('workspace discovery journeys and verified contracts', () => {
  beforeEach(() => vi.clearAllMocks());

  it('routes both membership-free discovery journeys to the shared public discovery page', () => {
    expect(workspaceDiscoveryRoutes.map((route) => route.path)).toEqual([
      'living/discovery', 'buildings/discovery',
    ]);
    expect(renderDiscovery('LIVING')).toContain('Find a shared home');
    expect(renderDiscovery('BUILDING')).toContain('Find a building community');
    expect(renderDiscovery('LIVING')).toContain('Search workspaces');
    expect(renderDiscovery('BUILDING')).toContain('Sort by');
  });

  it('does not offer a control to switch to the other member journey', () => {
    const markup = renderDiscovery('LIVING');
    expect(markup).not.toContain('Explore Buildings');
    expect(markup).not.toContain('Onboarding choices');
  });

  it('renders the shared details dialog with accessible dialog semantics', () => {
    const markup = renderToStaticMarkup(<Modal isOpen onClose={() => {}} title="Workspace details" description="Public information"><p>Details</p></Modal>);
    expect(markup).toContain('role="dialog"');
    expect(markup).toContain('aria-modal="true"');
    expect(markup).toContain('aria-labelledby="nestora-modal-title"');
    expect(markup).toContain('aria-label="Close dialog"');
  });

  it('sends authenticated search, pagination, sort, and type parameters to discovery', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      workspaces: [{ id: 'living-1', name: 'Oak House', description: null, type: 'LIVING', allowJoinRequests: true, memberCount: 99 }],
      pagination: { page: 2, limit: 12, total: 13, totalPages: 2 },
    });
    const result = await workspaceDiscoveryService.discover({ type: 'LIVING', search: 'oak', page: 2, limit: 12, sort: 'NAME_ASC' });
    expect(apiClient.get).toHaveBeenCalledWith('/workspaces/discovery', {
      params: { type: 'LIVING', search: 'oak', page: 2, limit: 12, sort: 'NAME_ASC' },
    });
    expect(result).toEqual({
      workspaces: [{ id: 'living-1', name: 'Oak House', description: null, type: 'LIVING', allowJoinRequests: true }],
      pagination: { page: 2, limit: 12, total: 13, totalPages: 2 },
    });
  });

  it('filters the Buildings discovery response to the public projection', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      workspaces: [{ id: 'building-1', name: 'Garden Court', description: 'Public description', type: 'BUILDING', allowJoinRequests: false, residents: ['private'] }],
      pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
    });
    const result = await workspaceDiscoveryService.discover({ type: 'BUILDING', page: 1, limit: 12, sort: 'NEWEST' });
    expect(result.workspaces[0]).toEqual({
      id: 'building-1', name: 'Garden Court', description: 'Public description', type: 'BUILDING', allowJoinRequests: false,
    });
    expect(result.workspaces[0]).not.toHaveProperty('residents');
  });

  it('loads only safe public details from the verified endpoint', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ workspace: {
      id: 'workspace/1', name: 'Maple House', description: null, type: 'LIVING', allowJoinRequests: true,
      residents: [{ email: 'private@example.test' }], expenses: [{ amount: 500 }],
    } });
    const result = await workspaceDiscoveryService.getPublicDetails('workspace/1');
    expect(apiClient.get).toHaveBeenCalledWith('/workspaces/workspace%2F1/public');
    expect(result).toEqual({ id: 'workspace/1', name: 'Maple House', description: null, type: 'LIVING', allowJoinRequests: true });
  });

  it('submits and cancels using the exact bodyless Join Request contracts', async () => {
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({ request: requestRecord('PENDING') })
      .mockResolvedValueOnce({ request: requestRecord('CANCELLED') });
    const pending = await workspaceDiscoveryService.submitJoinRequest('workspace-1');
    const cancelled = await workspaceDiscoveryService.cancelJoinRequest(pending.id);
    expect(apiClient.post).toHaveBeenNthCalledWith(1, '/workspaces/workspace-1/join-requests');
    expect(apiClient.post).toHaveBeenNthCalledWith(2, '/join-requests/request-from-api/cancel');
    expect(pending.status).toBe('PENDING');
    expect(cancelled.status).toBe('CANCELLED');
  });

  it('uses guarded workspace review routes and returns backend decisions', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ requests: [{
      ...requestRecord(), requester: { id: 'requester-1', fullName: 'Backend Applicant' },
    }] });
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({ request: requestRecord('APPROVED'), membership: { id: 'membership-1', status: 'ACTIVE', role: 'ROOMMATE' } })
      .mockResolvedValueOnce({ request: requestRecord('REJECTED') });

    const pending = await workspaceDiscoveryService.listWorkspaceJoinRequests('workspace-1');
    const approved = await workspaceDiscoveryService.approveJoinRequest('workspace-1', pending[0].id);
    const rejected = await workspaceDiscoveryService.rejectJoinRequest('workspace-1', pending[0].id);

    expect(apiClient.get).toHaveBeenCalledWith('/workspaces/workspace-1/join-requests');
    expect(apiClient.post).toHaveBeenNthCalledWith(1, '/workspaces/workspace-1/join-requests/request-from-api/approve');
    expect(apiClient.post).toHaveBeenNthCalledWith(2, '/workspaces/workspace-1/join-requests/request-from-api/reject', {});
    expect(pending[0].requester.fullName).toBe('Backend Applicant');
    expect(approved.status).toBe('APPROVED');
    expect(rejected.status).toBe('REJECTED');
  });

  it('loads backend request status including approved and rejected results', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ requests: [requestRecord('APPROVED'), { ...requestRecord('REJECTED'), rejectionReason: 'Not eligible at this time.' }] });
    const requests = await workspaceDiscoveryService.listMyJoinRequests();
    expect(apiClient.get).toHaveBeenCalledWith('/join-requests');
    expect(requests.map((request) => request.status)).toEqual(['APPROVED', 'REJECTED']);
    expect(requests[1].rejectionReason).toBe('Not eligible at this time.');
  });

  it('maps backend membership and request statuses to permitted user actions', () => {
    expect(getJoinRequestAction({ allowJoinRequests: true, hasActiveMembership: true, requestStatus: null })).toBe('OPEN_WORKSPACE');
    expect(getJoinRequestAction({ allowJoinRequests: true, hasActiveMembership: false, requestStatus: 'PENDING' })).toBe('CANCEL_REQUEST');
    expect(getJoinRequestAction({ allowJoinRequests: true, hasActiveMembership: false, requestStatus: 'APPROVED' })).toBe('REFRESH_ACCESS');
    expect(getJoinRequestAction({ allowJoinRequests: true, hasActiveMembership: false, requestStatus: 'REJECTED' })).toBe('SUBMIT_REQUEST');
    expect(getJoinRequestAction({ allowJoinRequests: true, hasActiveMembership: false, requestStatus: 'CANCELLED' })).toBe('SUBMIT_REQUEST');
    expect(getJoinRequestAction({ allowJoinRequests: false, hasActiveMembership: false, requestStatus: null })).toBe('REQUESTS_CLOSED');
  });

  it('preserves backend conflicts and API failures for real UI error handling', async () => {
    const conflict = Object.assign(new Error('A pending join request already exists for this workspace'), { statusCode: 409 });
    vi.mocked(apiClient.post).mockRejectedValue(conflict);
    await expect(workspaceDiscoveryService.submitJoinRequest('workspace-1')).rejects.toBe(conflict);
  });
});
