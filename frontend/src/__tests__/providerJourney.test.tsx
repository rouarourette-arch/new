import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/apiClient', () => ({ apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));

import { apiClient } from '../services/apiClient';
import { providerRoutes } from '../app/providerRoutes';
import { mapAssignedWork, ProviderHomePage, statusGroup, workStatusLabel } from '../pages/shared-core/ProviderHomePage';
import { ProviderSetupPage } from '../pages/shared-core/ProviderSetupPage';
import { ProviderDiscoveryPage } from '../pages/shared-core/ProviderDiscoveryPage';
import { ProviderWorkHistoryPage } from '../pages/shared-core/ProviderWorkHistoryPage';
import { ProviderRatingsPage } from '../pages/shared-core/ProviderRatingsPage';
import { ProviderAssignedWorkPage } from '../pages/shared-core/ProviderAssignedWorkPage';
import { providerService, type ProviderAssignment, type ProviderIntervention, type ProviderLivingRequest, type ProviderProfile, type ProviderWorkspace } from '../services/providerService';
import { submitSelectedProviderRequests, toggleProviderWorkspaceSelection } from '../services/providerDiscovery';
import { validateProviderProfile } from '../services/providerValidation';

const profile: ProviderProfile = {
  id: 'provider-profile-real', userId: 'user-real', displayName: 'Northside Repair', companyName: null,
  contactName: 'Morgan Lee', phone: '+33123456789', serviceCategories: ['PLUMBING'], description: null,
  isActive: true,
};

const assignment: ProviderAssignment = {
  id: 'assignment-real', workspaceId: 'building-real', status: 'PENDING', requestMessage: null,
  rejectionReason: null, createdAt: '2026-11-26T09:30:00.000Z', reviewedAt: null, cancelledAt: null,
  workspace: { id: 'building-real', name: 'Oak Court', status: 'ACTIVE', type: 'BUILDING' }, events: [],
};

describe('provider onboarding and assignment contracts', () => {
  beforeEach(() => vi.resetAllMocks());

  it('replaces the setup placeholder with protected provider routes', () => {
    expect(providerRoutes.map((route) => route.path)).toEqual([
      'provider', 'provider/assigned-work', 'provider/setup', 'provider/discovery', 'provider/history', 'provider/ratings', 'provider/assignments/:assignmentId',
    ]);
  });

  it('keeps the dashboard operational and provides independent history and ratings pages', () => {
    const dashboard = renderToStaticMarkup(<MemoryRouter><ProviderHomePage /></MemoryRouter>);
    const history = renderToStaticMarkup(<MemoryRouter><ProviderWorkHistoryPage /></MemoryRouter>);
    const ratings = renderToStaticMarkup(<MemoryRouter><ProviderRatingsPage /></MemoryRouter>);
    expect(dashboard).toContain('Provider Dashboard');
    expect(dashboard).not.toContain('Assignment details');
    expect(dashboard).not.toContain('Mark work done');
    expect(dashboard).not.toContain('Recent work and request history');
    expect(dashboard).not.toContain('Ratings and reviews received');
    expect(dashboard).not.toContain('Review summary');
    expect(history).toContain('Work History');
    expect(ratings).toContain('Ratings &amp; Reviews');
    expect(ratings).toContain('Loading ratings and reviews');
    const assignedWork = renderToStaticMarkup(<MemoryRouter><ProviderAssignedWorkPage /></MemoryRouter>);
    expect(assignedWork).toContain('Assigned Work');
    expect(assignedWork).toContain('Loading assigned work');
  });

  it('reads and saves provider profile through the verified DTO endpoints', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ profile: null }).mockResolvedValueOnce({ profile });
    vi.mocked(apiClient.post).mockResolvedValue({ profile });
    await expect(providerService.getProfile()).resolves.toBeNull();
    const input = { displayName: profile.displayName, contactName: profile.contactName, phone: profile.phone, serviceCategories: ['PLUMBING'] as ProviderProfile['serviceCategories'] };
    await providerService.createProfile(input);
    expect(apiClient.get).toHaveBeenCalledWith('/providers/profile');
    expect(apiClient.post).toHaveBeenCalledWith('/providers/profile', input);
  });

  it('validates profile DTO limits and exact service category set', () => {
    expect(validateProviderProfile({ displayName: 'x', companyName: 'a'.repeat(101), contactName: '', phone: '', serviceCategories: [], description: 'a'.repeat(1001) })).toMatchObject({
      displayName: expect.any(String), companyName: expect.any(String), contactName: expect.any(String), phone: expect.any(String), serviceCategories: expect.any(String), description: expect.any(String),
    });
    expect(validateProviderProfile({ displayName: 'Provider', contactName: 'Morgan Lee', phone: '123', serviceCategories: ['PLUMBING'] })).toEqual({});
  });

  it('discovers eligible Living and Building workspaces without applying a member journey type filter', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ workspaces: [
      { id: 'living-real', name: 'Shared Home', type: 'LIVING', description: null },
      { id: 'building-real', name: 'Oak Court', type: 'BUILDING', description: null },
    ], pagination: { page: 1, limit: 50, total: 2, totalPages: 1 } });
    const result = await providerService.discoverWorkspaces({ page: 1, limit: 50 });
    expect(apiClient.get).toHaveBeenCalledWith('/providers/workspaces', { params: { page: 1, limit: 50 } });
    expect(result.workspaces.map((workspace) => workspace.type)).toEqual(['LIVING', 'BUILDING']);
  });

  it('selects multiple workspaces across types and sends an independent request to each', async () => {
    const living: ProviderWorkspace = { id: 'living-real', name: 'Shared Home', type: 'LIVING', description: null };
    const building: ProviderWorkspace = { id: 'building-real', name: 'Oak Court', type: 'BUILDING', description: null };
    let selected = new Map<string, ProviderWorkspace>();
    selected = toggleProviderWorkspaceSelection(selected, living);
    selected = toggleProviderWorkspaceSelection(selected, building);
    expect([...selected.keys()]).toEqual(['living-real', 'building-real']);
    const send = vi.fn(async (workspaceId: string, message?: string) => ({ ...assignment, id: `assignment-${workspaceId}`, workspaceId, requestMessage: message ?? null }));
    const outcomes = await submitSelectedProviderRequests(selected, send, 'Available this week');
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenNthCalledWith(1, 'living-real', 'Available this week');
    expect(send).toHaveBeenNthCalledWith(2, 'building-real', 'Available this week');
    expect(outcomes.every((outcome) => outcome.status === 'fulfilled')).toBe(true);
  });

  it('keeps batch request results independent when one workspace request fails', async () => {
    const selected = new Map<string, ProviderWorkspace>([
      ['living-real', { id: 'living-real', name: 'Shared Home', type: 'LIVING' as const, description: null }],
      ['building-real', { id: 'building-real', name: 'Oak Court', type: 'BUILDING' as const, description: null }],
    ]);
    const send = vi.fn(async (workspaceId: string) => {
      if (workspaceId === 'living-real') throw new Error('Request already exists');
      return { ...assignment, id: 'assignment-building', workspaceId };
    });
    const outcomes = await submitSelectedProviderRequests(selected, send);
    expect(outcomes.map((outcome) => outcome.status)).toEqual(['rejected', 'fulfilled']);
  });

  it('creates a provider assignment with requestMessage and retains actual returned status', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ assignment });
    await expect(providerService.requestAssignment('building-real', 'Available this week')).resolves.toMatchObject({ id: 'assignment-real', workspaceId: 'building-real', status: 'PENDING' });
    expect(apiClient.post).toHaveBeenCalledWith('/providers/workspaces/building-real/assignments', { requestMessage: 'Available this week' });
  });

  it('loads provider assignments, cancels pending requests, and reads only assigned interventions', async () => {
    vi.mocked(apiClient.get)
      .mockResolvedValueOnce({ assignments: [assignment] })
      .mockResolvedValueOnce({ interventions: [{ id: 'intervention-real', instructions: 'Inspect pipe', plannedDate: null, status: 'SCHEDULED', progress: 0, completedAt: null, maintenanceRequest: { id: 'maintenance-real', title: 'Leak repair', description: 'Leak reported', category: 'PLUMBING', priority: 'MEDIUM', status: 'ASSIGNED' } }] });
    vi.mocked(apiClient.post).mockResolvedValue({ assignment: { ...assignment, status: 'CANCELLED', cancelledAt: '2026-11-26T10:00:00.000Z' } });
    await expect(providerService.getMyAssignments()).resolves.toMatchObject([{ status: 'PENDING', workspace: { type: 'BUILDING' } }]);
    await expect(providerService.cancelAssignment('assignment-real')).resolves.toMatchObject({ status: 'CANCELLED' });
    await expect(providerService.getOperations('assignment-real')).resolves.toMatchObject([{ id: 'intervention-real', maintenanceRequest: { id: 'maintenance-real' } }]);
    expect(apiClient.post).toHaveBeenCalledWith('/providers/assignments/assignment-real/cancel', {});
    expect(apiClient.get).toHaveBeenCalledWith('/providers/assignments/assignment-real/operations');
  });

  it('maps assigned Living requests and Building interventions into provider-only dashboard items', () => {
    const livingAssignment: ProviderAssignment = { ...assignment, id: 'living-assignment', workspaceId: 'living-real', status: 'APPROVED', workspace: { id: 'living-real', name: 'Maple House', status: 'ACTIVE', type: 'LIVING' } };
    const livingRequest: ProviderLivingRequest = { id: 'living-request', title: 'Repair sink', description: 'Leaking pipe', category: 'PLUMBING', urgency: 'HIGH', room: 'Kitchen', status: 'IN_PROGRESS', resolvedAt: null, createdAt: '2026-11-27T12:00:00Z' };
    expect(mapAssignedWork(livingAssignment, [livingRequest], ['LIVING_MAINTENANCE_VIEW_ASSIGNED', 'LIVING_MAINTENANCE_UPDATE_ASSIGNED'])).toMatchObject([{ id: 'living-request', workspaceName: 'Maple House', workspaceType: 'LIVING', location: 'Kitchen', status: 'IN_PROGRESS', priority: 'HIGH', canUpdate: true }]);

    const buildingAssignment: ProviderAssignment = { ...assignment, id: 'building-assignment', status: 'APPROVED' };
    const intervention: ProviderIntervention = { id: 'intervention-1', instructions: 'Replace valve', plannedDate: '2026-12-01T09:00:00Z', status: 'SCHEDULED', progress: 0, completedAt: null, maintenanceRequest: { id: 'maintenance-1', title: 'Valve replacement', description: 'Replace the common valve', category: 'PLUMBING', priority: 'HIGH', status: 'ASSIGNED' } };
    expect(mapAssignedWork(buildingAssignment, [intervention], ['INTERVENTION_VIEW_ASSIGNED', 'INTERVENTION_UPDATE_ASSIGNED'])).toMatchObject([{ id: 'intervention-1', workspaceName: 'Oak Court', workspaceType: 'BUILDING', title: 'Valve replacement', plannedDate: intervention.plannedDate, canUpdate: true }]);
    expect(mapAssignedWork(livingAssignment, [livingRequest], ['LIVING_MAINTENANCE_VIEW_ASSIGNED'])[0].canUpdate).toBe(false);
  });

  it('groups provider work counts only into pending, in-progress, or completed statuses', () => {
    expect(statusGroup('SUBMITTED')).toBe('pending');
    expect(statusGroup('LANDLORD_NOTIFIED')).toBe('pending');
    expect(statusGroup('PROVIDER_ASSIGNED')).toBe('pending');
    expect(statusGroup('SCHEDULED')).toBe('pending');
    expect(statusGroup('IN_PROGRESS')).toBe('inProgress');
    expect(statusGroup('RESOLVED')).toBe('completed');
    expect(statusGroup('COMPLETED')).toBe('completed');
    expect(statusGroup('CANCELLED')).toBeNull();
  });

  it('distinguishes provider completion awaiting management confirmation from confirmed completion', () => {
    const assignedWork: ProviderAssignment = { ...assignment, status: 'APPROVED' };
    const completedIntervention = (requestStatus: string): ProviderIntervention => ({
      id: 'work-1', instructions: null, plannedDate: null, status: 'COMPLETED', progress: 100, completedAt: '2026-12-01',
      maintenanceRequest: { id: 'request-1', title: 'Repair', description: '', category: 'GENERAL', priority: 'MEDIUM', status: requestStatus },
    });
    const awaiting = mapAssignedWork(assignedWork, [completedIntervention('IN_PROGRESS')])[0];
    const confirmed = mapAssignedWork(assignedWork, [completedIntervention('COMPLETED')])[0];
    expect(workStatusLabel(awaiting)).toBe('Completed · awaiting management confirmation');
    expect(workStatusLabel(confirmed)).toBe('Confirmed completed');
  });

  it('uses backend-owned review and rejection reason contracts', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ assignments: [assignment] });
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({ assignment: { ...assignment, status: 'APPROVED' } })
      .mockResolvedValueOnce({ assignment: { ...assignment, status: 'REJECTED', rejectionReason: 'Scope unavailable' } })
      .mockResolvedValueOnce({ assignment: { ...assignment, status: 'REVOKED' } });
    await providerService.listWorkspaceRequests('building-real');
    await providerService.approveRequest('building-real', 'assignment-real');
    await providerService.rejectRequest('building-real', 'assignment-real', 'Scope unavailable');
    await providerService.revokeAssignment('building-real', 'assignment-real');
    expect(apiClient.get).toHaveBeenCalledWith('/providers/workspaces/building-real/assignments');
    expect(apiClient.post).toHaveBeenNthCalledWith(1, '/providers/workspaces/building-real/assignments/assignment-real/approve', {});
    expect(apiClient.post).toHaveBeenNthCalledWith(2, '/providers/workspaces/building-real/assignments/assignment-real/reject', { rejectionReason: 'Scope unavailable' });
    expect(apiClient.post).toHaveBeenNthCalledWith(3, '/providers/workspaces/building-real/assignments/assignment-real/revoke', {});
  });

  it('updates only an assigned intervention using the verified status payload', async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ intervention: { id: 'intervention-real', maintenanceRequestId: 'maintenance-real', instructions: 'Inspect pipe', plannedDate: null, status: 'COMPLETED', progress: 100, completedAt: '2026-11-26T12:00:00.000Z' } });
    await expect(providerService.updateOperation('assignment-real', 'intervention-real', { status: 'COMPLETED', progress: 100 })).resolves.toMatchObject({ id: 'intervention-real', maintenanceRequestId: 'maintenance-real', status: 'COMPLETED', progress: 100 });
    expect(apiClient.patch).toHaveBeenCalledWith('/providers/assignments/assignment-real/operations/intervention-real', { status: 'COMPLETED', progress: 100 });
  });

  it('renders the provider dashboard without household finances or mock work records', () => {
    const html = renderToStaticMarkup(<MemoryRouter><ProviderHomePage /></MemoryRouter>);
    expect(html).toContain('Provider Dashboard');
    expect(html).toContain('Loading operational overview');
    expect(html).not.toContain('Household Expenses');
    expect(html).not.toContain('Your Household Balance');
    expect(html).not.toContain('fake request');
  });

  it('retains the provider profile and discovery pages', () => {
    expect(renderToStaticMarkup(<MemoryRouter><ProviderSetupPage /></MemoryRouter>)).toContain('Set up your provider profile');
    const discovery = renderToStaticMarkup(<MemoryRouter><ProviderDiscoveryPage /></MemoryRouter>);
    expect(discovery).toContain('Find eligible workspaces');
    expect(discovery).toContain('Send provider requests');
  });
});
