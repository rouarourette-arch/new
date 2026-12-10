import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useDataMock = vi.fn();
vi.mock('../contexts/DataContext', () => ({ useData: () => useDataMock() }));
vi.mock('../components/navigation/WorkspaceSwitcher', () => ({ WorkspaceSwitcher: () => React.createElement('div', null, 'Workspace switcher') }));

import { Sidebar } from '../components/navigation/Sidebar';

const renderSidebar = (role: string) => {
  useDataMock.mockReturnValue({
    activeWorkspace: { id: 'workspace-1', type: 'LIVING', role, permissions: ['workspace:view', 'members:view', 'expenses:view', 'workspace:edit', 'reports:export'] },
    proposedActions: [], notifications: [], currentUser: { isPlatformAdmin: false },
  });
  return renderToStaticMarkup(React.createElement(MemoryRouter, null,
    React.createElement(Sidebar, { providerNavigation: { available: false, status: 'ready', assignments: [], error: null, retry: vi.fn() } }),
  ));
};

describe('continuous sidebar navigation', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(['OWNER', 'ROOMMATE'])('keeps the sidebar list and workspace modules available to %s without a Shared Core heading', (role) => {
    const markup = renderSidebar(role);
    expect(markup).not.toContain('Shared Core');
    expect(markup).toContain('Household Dashboard');
    expect(markup).toContain('Notification Center');
    expect(markup).toContain('Profile &amp; Account');
  });

  it('retains owner-only Shared Core destinations in the owner list', () => {
    const markup = renderSidebar('OWNER');
    expect(markup).toContain('Workspaces Hub');
    expect(markup).toContain('Members &amp; Roles');
    expect(markup).toContain('Audit &amp; Forensic Logs');
  });

  it('preserves the existing role-based hiding of owner-only destinations for roommates', () => {
    const markup = renderSidebar('ROOMMATE');
    expect(markup).not.toContain('Workspaces Hub');
    expect(markup).not.toContain('Members &amp; Roles');
    expect(markup).not.toContain('Audit &amp; Forensic Logs');
  });

  it('shows provider links only and hides workspace management navigation', () => {
    useDataMock.mockReturnValue({
      activeWorkspace: { id: 'building-1', type: 'BUILDING', role: 'PROVIDER', permissions: ['workspace:view', 'members:view', 'expenses:view', 'workspace:edit'] },
      proposedActions: [], notifications: [], currentUser: { isPlatformAdmin: false },
    });
    const markup = renderToStaticMarkup(React.createElement(MemoryRouter, null,
      React.createElement(Sidebar, { providerNavigation: {
        available: true, status: 'ready', error: null, retry: vi.fn(),
        assignments: [{ id: 'assignment-1', workspace: { name: 'Oak Court' }, status: 'APPROVED' } as never],
      } }),
    ));
    expect(markup).toContain('Dashboard');
    expect(markup).toContain('href="/app/provider/assigned-work"');
    expect(markup).not.toContain('href="/app/provider#');
    expect(markup).toContain('Work History');
    expect(markup).toContain('My Profile');
    expect(markup).toContain('Ratings &amp; Reviews');
    expect(markup).toContain('Notifications');
    expect(markup).not.toContain('Residents &amp; Owners');
    expect(markup).not.toContain('Units &amp; Apartments');
    expect(markup).not.toContain('Expenses &amp; Contributions');
    expect(markup).not.toContain('Nestora Buildings');

    useDataMock.mockReturnValue({
      activeWorkspace: { id: 'building-1', type: 'BUILDING', role: 'PROVIDER', permissions: [] },
      proposedActions: [], notifications: [], currentUser: { isPlatformAdmin: false },
    });
    const assignedWorkMarkup = renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: ['/app/provider/assigned-work'] },
      React.createElement(Sidebar, { providerNavigation: { available: true, status: 'ready', error: null, retry: vi.fn(), assignments: [] } }),
    ));
    const dashboardLink = assignedWorkMarkup.match(/<a[^>]*href="\/app\/provider"[^>]*>/)?.[0] ?? '';
    const assignedWorkLink = assignedWorkMarkup.match(/<a[^>]*href="\/app\/provider\/assigned-work"[^>]*>/)?.[0] ?? '';
    expect(dashboardLink).not.toContain('bg-[#234B3A]');
    expect(assignedWorkLink).toContain('bg-[#234B3A]');
  });
});
