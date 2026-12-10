import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useDataMock = vi.fn();
const navigateMock = vi.fn();

vi.mock('../contexts/DataContext', () => ({ useData: () => useDataMock() }));
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateMock };
});

import { BuildingsDashboardPage } from '../pages/buildings/BuildingsDashboardPage';
import {
  buildExpenseAllocationSeries,
  buildMonthlyFinanceSeries,
  getResidentContributions,
  getResidentUnitNumbers,
  resolveBuildingDashboardRole,
} from '../pages/buildings/buildingsDashboardModel';

function baseContext(overrides: Record<string, unknown> = {}) {
  return {
    currentUser: { id: 'user-1', name: 'Test User', isPlatformAdmin: false },
    activeWorkspace: {
      id: 'bldg-1',
      name: 'Cedar Residence',
      type: 'BUILDING',
      role: 'WORKSPACE_OWNER',
      address: '10 Rue du Lac',
      permissions: [
        'workspace:view',
        'workspace:edit',
        'expenses:view',
        'payments:record',
        'maintenance:view',
        'maintenance:submit',
        'interventions:assign',
        'meetings:organize',
        'reports:export',
      ],
    },
    units: [
      { id: 'u1', buildingId: 'bldg-1', unitNumber: 'A1', floor: 1, areaSqFt: 85, status: 'OCCUPIED', residentUserId: 'resident-1' },
      { id: 'u2', buildingId: 'bldg-1', unitNumber: 'A2', floor: 1, areaSqFt: 90, status: 'VACANT' },
    ],
    contributions: [
      { id: 'c1', unitNumber: 'A1', period: 'Dec 2026', totalDue: 150, amountPaid: 0, remainingBalance: 150, category: 'MONTHLY DUES', status: 'UNPAID' },
      { id: 'c2', unitNumber: 'A1', period: 'Nov 2026', totalDue: 150, amountPaid: 150, remainingBalance: 0, category: 'MONTHLY DUES', status: 'RECORDED_PAID', recordedDate: '2026-11-10' },
      { id: 'c3', unitNumber: 'A2', period: 'Dec 2026', totalDue: 200, amountPaid: 200, remainingBalance: 0, category: 'RENT', status: 'RECORDED_PAID', recordedDate: '2026-12-01' },
    ],
    payments: [
      { id: 'p1', contributionId: 'c2', unitNumber: 'A1', amount: 150, paymentDate: '2026-11-10', method: 'CARD' },
      { id: 'p2', contributionId: 'c3', unitNumber: 'A2', amount: 200, paymentDate: '2026-12-01', method: 'TRANSFER' },
    ],
    buildingExpenses: [
      { id: 'e1', title: 'Elevator Service', amount: 300, category: 'MAINTENANCE', expenseDate: '2026-11-05', status: 'APPROVED', buildingId: 'bldg-1' },
      { id: 'e2', title: 'Lobby Cleaning', amount: 120, category: 'CLEANING', expenseDate: '2026-12-01', status: 'APPROVED', buildingId: 'bldg-1' },
    ],
    tickets: [
      { id: 't1', ticketNumber: 'TKT-101', title: 'Hallway Light', priority: 'HIGH', status: 'OPEN', location: 'Floor 1' },
    ],
    interventions: [] as unknown[],
    announcements: [
      { id: 'a1', title: 'Water Shutoff Notice', content: 'Maintenance tomorrow 9-11am.', pinned: true },
    ],
    meetings: [
      { id: 'm1', title: 'Annual Assembly', date: '2026-12-15', location: 'Lobby', status: 'VOTING_OPEN', quorumPercentage: 65, agendaItems: [{ id: 'ag1' }] },
    ],
    members: [] as unknown[],
    isWorkspaceDataLoading: false,
    workspaceDataErrors: [] as string[],
    workspaceResourceStates: { maintenanceTickets: { workspaceId: 'bldg-1', workspaceType: 'BUILDING', status: 'success' } },
    refreshBuildingData: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('BuildingsDashboardModel & Page', () => {
  beforeEach(() => {
    useDataMock.mockReset();
  });

  it('resolves OWNER, MANAGER, RESIDENT, and PROVIDER roles accurately', () => {
    expect(resolveBuildingDashboardRole({ role: 'WORKSPACE_OWNER' } as any)).toBe('OWNER');
    expect(resolveBuildingDashboardRole({ role: 'OWNER' } as any)).toBe('OWNER');
    expect(resolveBuildingDashboardRole({ role: 'WORKSPACE_MANAGER' } as any)).toBe('MANAGER');
    expect(resolveBuildingDashboardRole({ role: 'MANAGER' } as any)).toBe('MANAGER');
    expect(resolveBuildingDashboardRole({ role: 'RESIDENT' } as any)).toBe('RESIDENT');
    expect(resolveBuildingDashboardRole({ role: 'PROVIDER' } as any)).toBe('PROVIDER');
  });

  it('computes resident unit matching, monthly finance series, and expense allocation from real data', () => {
    const units = [
      { id: 'u1', unitNumber: 'A1', residentUserId: 'res-1' },
      { id: 'u2', unitNumber: 'B2', ownerUserId: 'other-1' },
    ] as any;
    const matched = getResidentUnitNumbers(units, 'res-1', []);
    expect(Array.from(matched)).toEqual(['A1']);

    const residentContribs = getResidentContributions(
      [
        { id: 'c1', unitNumber: 'A1', totalDue: 100, status: 'PENDING' },
        { id: 'c2', unitNumber: 'B2', totalDue: 200, status: 'PENDING' },
      ] as any,
      matched,
    );
    expect(residentContribs).toHaveLength(1);
    expect(residentContribs[0].id).toBe('c1');

    const series = buildMonthlyFinanceSeries(
      [{ category: 'MAINTENANCE', expenseDate: '2026-11-05', amount: 300 }, { category: 'CLEANING', expenseDate: '2026-12-01', amount: 120 }] as any,
      [{ paymentDate: '2026-11-10', amount: 150 }, { paymentDate: '2026-12-01', amount: 200 }] as any,
    );
    expect(series).toHaveLength(2);
    expect(series[0].value).toBe(300);
    expect(series[0].secondaryValue).toBe(150);

    const alloc = buildExpenseAllocationSeries([
      { category: 'MAINTENANCE', amount: 300 },
      { category: 'CLEANING', amount: 120 },
    ] as any);
    expect(alloc.map((a) => a.label)).toEqual(['MAINTENANCE', 'CLEANING']);
    expect(alloc.map((a) => a.value)).toEqual([300, 120]);
  });

  it('renders OWNER/MANAGER management dashboard with real KPIs, charts, and management actions', () => {
    useDataMock.mockReturnValue(baseContext());
    const markup = renderToStaticMarkup(React.createElement(BuildingsDashboardPage));

    expect(markup).toContain('Cedar Residence');
    expect(markup).toContain('Common Dues Collected');
    expect(markup).toContain('TND 150');
    expect(markup).toContain('Shared Operating Expenses');
    expect(markup).toContain('TND 420');
    expect(markup).toContain('50%');
    expect(markup).toContain('1 of 2 units occupied');
    expect(markup).toContain('Dispatch Ticket');
    expect(markup).toContain('Financial Reports');
    expect(markup).toContain('Annual Assembly');
    expect(markup).toContain('TKT-101');
    expect(markup).not.toContain('Operating Capital Fund');
    expect(markup).not.toContain('Financial history is unavailable.');
  });

  it('renders RESIDENT dashboard with personal dues, announcements, meetings, and hides management-only controls', () => {
    useDataMock.mockReturnValue(
      baseContext({
        currentUser: { id: 'resident-1', name: 'Resident User', isPlatformAdmin: false },
        activeWorkspace: {
          id: 'bldg-1',
          name: 'Cedar Residence',
          type: 'BUILDING',
          role: 'RESIDENT',
          address: '10 Rue du Lac',
          permissions: [
            'workspace:view',
            'members:view',
            'expenses:view',
            'payments:record',
            'maintenance:submit',
            'maintenance:view',
            'votes:participate',
          ],
        },
      }),
    );

    const markup = renderToStaticMarkup(React.createElement(BuildingsDashboardPage));
    expect(markup).toContain('Resident');
    expect(markup).toContain('My Pending Dues');
    expect(markup).toContain('TND 150');
    expect(markup).toContain('My Paid Contributions');
    expect(markup).toContain('My Unit Assessments &amp; Dues');
    expect(markup).toContain('Building Announcements');
    expect(markup).toContain('Water Shutoff Notice');
    expect(markup).toContain('Submit Request');
    expect(markup).not.toContain('Dispatch Ticket');
    expect(markup).not.toContain('Financial Reports');
    expect(markup).not.toContain('Building Occupancy');
  });

  it('renders PROVIDER dashboard with only assigned interventions and hides building financials and governance', () => {
    useDataMock.mockReturnValue(
      baseContext({
        activeWorkspace: {
          id: 'bldg-1',
          name: 'Cedar Residence',
          type: 'BUILDING',
          role: 'PROVIDER',
          permissions: ['interventions:update'],
        },
        interventions: [
          {
            id: 'int-1',
            instructions: 'Fix main gate motor',
            plannedDate: '2026-12-03',
            status: 'IN_PROGRESS',
            maintenanceRequest: { id: 'mr-1', title: 'Main Gate Repair', location: 'Entrance' },
          },
        ],
      }),
    );

    const markup = renderToStaticMarkup(React.createElement(BuildingsDashboardPage));
    expect(markup).toContain('Provider');
    expect(markup).toContain('Assigned Interventions');
    expect(markup).toContain('Main Gate Repair');
    expect(markup).toContain('Open Provider Portal');
    expect(markup).not.toContain('Common Dues Collected');
    expect(markup).not.toContain('Annual Assembly');
    expect(markup).not.toContain('Water Shutoff Notice');
  });

  it('renders loading, error, and empty states cleanly', () => {
    useDataMock.mockReturnValue(
      baseContext({
        units: [],
        contributions: [],
        payments: [],
        buildingExpenses: [],
        tickets: [],
        announcements: [],
        meetings: [],
        isWorkspaceDataLoading: true,
        workspaceDataErrors: ['Building units could not be loaded.'],
      }),
    );

    const markup = renderToStaticMarkup(React.createElement(BuildingsDashboardPage));
    expect(markup).toContain('Loading building dashboard data');
    expect(markup).toContain('Some building data could not be loaded.');
    expect(markup).toContain('Retry');
    expect(markup).toContain('No assembly meetings scheduled yet.');
    expect(markup).toContain('No maintenance tickets have been submitted for this building.');
  });

  it('shows maintenance ticket counts as unavailable after a failed request, with a retry', () => {
    useDataMock.mockReturnValue(baseContext({
      tickets: [],
      workspaceDataErrors: ['maintenanceTickets could not be loaded.'],
      workspaceResourceStates: { maintenanceTickets: { workspaceId: 'bldg-1', workspaceType: 'BUILDING', status: 'error', message: 'maintenanceTickets could not be loaded.' } },
    }));
    const markup = renderToStaticMarkup(React.createElement(BuildingsDashboardPage));
    expect(markup).toContain('Maintenance unavailable');
    expect(markup).toContain('Unavailable');
    expect(markup).toContain('Maintenance tickets could not be loaded.');
    expect(markup).toContain('Retry maintenance');
    expect(markup).not.toContain('No maintenance tickets have been submitted for this building.');
  });

  it('shows an empty maintenance list only after a successful empty response', () => {
    useDataMock.mockReturnValue(baseContext({
      tickets: [],
      workspaceResourceStates: { maintenanceTickets: { workspaceId: 'bldg-1', workspaceType: 'BUILDING', status: 'empty' } },
    }));
    const markup = renderToStaticMarkup(React.createElement(BuildingsDashboardPage));
    expect(markup).toContain('No maintenance tickets have been submitted for this building.');
    expect(markup).not.toContain('Maintenance tickets could not be loaded.');
  });
});
