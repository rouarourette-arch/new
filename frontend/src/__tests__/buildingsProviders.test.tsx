import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useDataMock = vi.fn();
vi.mock('../contexts/DataContext', () => ({ useData: () => useDataMock() }));

import { BuildingsProvidersPage } from '../pages/buildings/BuildingsProvidersPage';

describe('BuildingsProvidersPage', () => {
  beforeEach(() => useDataMock.mockReset());

  it('shows approved provider profiles, completed work, and ratings without invitation controls', () => {
    useDataMock.mockReturnValue({
      providers: [{ id: 'provider-1', name: 'FixIt Services', isApprovedForBuilding: true, serviceCategories: ['PLUMBING'], completedInterventionsCount: 1, reviewCount: 1, averageRating: 5, providerReviewsAvailable: true, reviews: [] }],
      activeWorkspace: { id: 'building-1', name: 'Demo Residence', role: 'OWNER', permissions: ['workspace:edit'] }, activeWorkspaceId: 'building-1',
      workspaceDataErrors: [], isWorkspaceDataLoading: false, refreshBuildingData: vi.fn(),
    });

    const markup = renderToStaticMarkup(<BuildingsProvidersPage />);
    expect(markup).toContain('FixIt Services');
    expect(markup).toContain('Approved');
    expect(markup).toContain('Completed work and review history');
    expect(markup).toContain('Average rating');
    expect(markup).not.toContain('Invite provider');
    expect(markup).not.toContain('Pending provider invitations');
  });

  it.each(['RESIDENT', 'PROVIDER'])('blocks %s from the provider directory page', (role) => {
    useDataMock.mockReturnValue({ providers: [{ id: 'private', name: 'Private provider' }], activeWorkspace: { role }, activeWorkspaceId: 'building-1', workspaceDataErrors: [], isWorkspaceDataLoading: false, refreshBuildingData: vi.fn() });
    const markup = renderToStaticMarkup(<BuildingsProvidersPage />);
    expect(markup).toContain('available to building owners and managers');
    expect(markup).not.toContain('Private provider');
    expect(markup).not.toContain('Invite provider');
  });

  it('shows a retryable load error instead of presenting an empty directory', () => {
    useDataMock.mockReturnValue({
      providers: [], activeWorkspace: { id: 'building-1', name: 'Demo Residence', role: 'OWNER', permissions: [] },
      activeWorkspaceId: 'building-1',
      workspaceDataErrors: ['serviceProviders could not be loaded.'], isWorkspaceDataLoading: false,
      refreshBuildingData: vi.fn(),
    });
    const markup = renderToStaticMarkup(<BuildingsProvidersPage />);
    expect(markup).toContain('Provider directory could not be loaded.');
    expect(markup).toContain('Retry');
    expect(markup).not.toContain('No approved service providers');
  });
});
