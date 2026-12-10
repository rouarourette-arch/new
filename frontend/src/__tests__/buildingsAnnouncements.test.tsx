import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Announcement } from '../types';

const useDataMock = vi.fn();
vi.mock('../contexts/DataContext', () => ({ useData: () => useDataMock() }));

import { BuildingsAnnouncementsPage } from '../pages/buildings/BuildingsAnnouncementsPage';

const announcement: Announcement = {
  id: 'notice-1', title: 'Water service update', category: 'Maintenance Window',
  targetAudience: 'ALL_RESIDENTS', date: '2026-12-03', content: 'Water will be unavailable tomorrow.',
  pinned: true, acknowledgedCount: 1, eligibleResidentCount: 2, unacknowledgedCount: 1,
  acknowledgedResidents: ['Resident One'], unacknowledgedResidents: ['Resident Two'], isAcknowledged: false,
};

function renderPage(role: string, overrides: Record<string, unknown> = {}) {
  useDataMock.mockReturnValue({
    announcements: [announcement], addAnnouncement: vi.fn(), updateAnnouncement: vi.fn(), deleteAnnouncement: vi.fn(), acknowledgeAnnouncement: vi.fn(),
    activeWorkspace: { id: 'building-1', name: 'Demo Residence', role, permissions: ['workspace:view', 'announcements:publish'] },
    currentUser: { id: 'user-1' }, isWorkspaceDataLoading: false, workspaceDataErrors: [], refreshBuildingData: vi.fn(),
    ...overrides,
  });
  return renderToStaticMarkup(<MemoryRouter><BuildingsAnnouncementsPage /></MemoryRouter>);
}

describe('BuildingsAnnouncementsPage', () => {
  beforeEach(() => useDataMock.mockReset());

  it.each(['OWNER', 'MANAGER', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER'])('%s can manage published announcements', (role) => {
    const markup = renderPage(role);
    expect(markup).toContain('Post Announcement');
    expect(markup).toContain('Edit Notice');
    expect(markup).toContain('Delete Notice');
    expect(markup).toContain('Archived notices');
    expect(markup).toContain('Water service update');
    expect(markup).toContain('Resident One');
    expect(markup).toContain('Resident Two');
  });

  it('lets residents read announcements but hides management actions even with stale permissions', () => {
    const markup = renderPage('RESIDENT');
    expect(markup).toContain('Water service update');
    expect(markup).not.toContain('Post Announcement');
    expect(markup).not.toContain('Edit Notice');
    expect(markup).not.toContain('Delete Notice');
    expect(markup).toContain('Unread');
    expect(markup).toContain('I’ve Seen This');
  });

  it('does not render management controls for provider role', () => {
    const markup = renderPage('PROVIDER');
    expect(markup).not.toContain('Post Announcement');
    expect(markup).not.toContain('Archived notices');
    expect(markup).not.toContain('Edit Notice');
  });

  it('distinguishes loading, retryable errors, and genuinely empty results', () => {
    expect(renderPage('OWNER', { announcements: [], isWorkspaceDataLoading: true })).toContain('Loading announcements');
    const failed = renderPage('OWNER', { announcements: [], workspaceDataErrors: ['building announcements could not be loaded'] });
    expect(failed).toContain('Retry');
    expect(failed).not.toContain('No published announcements yet');
    expect(renderPage('RESIDENT', { announcements: [] })).toContain('No published announcements yet');
  });
});
