import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useDataMock = vi.fn();

vi.mock('../contexts/DataContext', () => ({ useData: () => useDataMock() }));
vi.mock('../services/buildingsService', () => ({
  buildingsService: {
    getBuilding: vi.fn().mockResolvedValue({
      id: 'bldg-1',
      name: 'Cedar Residence',
      address: '10 Rue du Lac',
      city: 'Tunis',
      numberOfFloors: 5,
      status: 'ACTIVE',
    }),
    getUnitDetails: vi.fn().mockResolvedValue(null),
    updateBuilding: vi.fn(),
    updateOwnership: vi.fn(),
    updateResidency: vi.fn(),
  },
}));

import { BuildingsUnitsPage } from '../pages/buildings/BuildingsUnitsPage';

function baseUnitsContext(overrides: Record<string, unknown> = {}) {
  return {
    units: [
      {
        id: 'u-0',
        buildingId: 'bldg-1',
        unitNumber: 'G01',
        floor: 0,
        areaSqFt: 75,
        residentUserId: 'u-res',
        residentName: 'Sami Ali',
        ownerName: 'Lina Owner',
        status: 'OCCUPIED',
        currentMonthlyDues: 120,
        currentMonthlyDuesMonth: '2026-12',
        monthlyRent: 800,
        description: 'Ground floor unit',
      },
    ],
    members: [
      { id: 'm-1', userId: 'u-res', name: 'Sami Ali', email: 'sami@test.dev', role: 'RESIDENT', status: 'ACTIVE' },
      { id: 'm-2', userId: 'u-prov', name: 'FixIt Co', email: 'fix@test.dev', role: 'PROVIDER', status: 'ACTIVE' },
    ],
    addUnit: vi.fn(),
    updateUnit: vi.fn(),
    deleteUnit: vi.fn(),
    assignOwnership: vi.fn(),
    assignResidency: vi.fn(),
    activeWorkspace: {
      id: 'bldg-1',
      name: 'Cedar Residence',
      type: 'BUILDING',
      role: 'WORKSPACE_OWNER',
      address: '10 Rue du Lac',
      city: 'Tunis',
      numberOfFloors: 5,
      permissions: ['workspace:view', 'workspace:edit'],
    },
    isWorkspaceDataLoading: false,
    workspaceDataErrors: [] as string[],
    refreshBuildingData: vi.fn().mockResolvedValue(undefined),
    currentUser: { id: 'u-res' },
    ...overrides,
  };
}

describe('BuildingsUnitsPage', () => {
  beforeEach(() => {
    useDataMock.mockReset();
  });

  it('renders building overview, Ground floor (Floor 0), sq m header, and OWNER/MANAGER controls', () => {
    useDataMock.mockReturnValue(baseUnitsContext());
    const markup = renderToStaticMarkup(React.createElement(BuildingsUnitsPage));

    expect(markup).toContain('Buildings &amp; Units Management');
    expect(markup).toContain('Edit Building');
    expect(markup).toContain('Add Unit');
    expect(markup).toContain('Area (sq m)');
    expect(markup).toContain('G01');
    expect(markup).toContain('Floor 0');
    expect(markup).toContain('75 sq m');
    expect(markup).toContain('Ground floor unit');
    expect(markup).toContain('10 Rue du Lac, Tunis');
    expect(markup).toContain('Monthly Rent');
    expect(markup).toContain('TND 120.00/mo · 2026-12');
    expect(markup).toContain('TND 800.00/mo');
    expect(markup).not.toContain('Ownership Share');
    expect(markup).toContain('Title Deed Owner');
  });

  it('hides Add Unit, Edit Building, and mutation controls for RESIDENT', () => {
    useDataMock.mockReturnValue(
      baseUnitsContext({
        activeWorkspace: {
          id: 'bldg-1',
          name: 'Cedar Residence',
          type: 'BUILDING',
          role: 'RESIDENT',
          permissions: ['workspace:view', 'members:view'],
        },
      }),
    );

    const markup = renderToStaticMarkup(React.createElement(BuildingsUnitsPage));
    expect(markup).toContain('G01');
    expect(markup).toContain('View Unit Details');
    expect(markup).not.toContain('Add Unit');
    expect(markup).not.toContain('Edit Building');
    expect(markup).not.toContain('Delete Unit');
  });

  it('renders loading, error, and empty states cleanly', () => {
    useDataMock.mockReturnValue(
      baseUnitsContext({
        units: [],
        isWorkspaceDataLoading: true,
        workspaceDataErrors: ['Building units could not be loaded.'],
      }),
    );

    const loadingMarkup = renderToStaticMarkup(React.createElement(BuildingsUnitsPage));
    expect(loadingMarkup).toContain('Loading building units');
    expect(loadingMarkup).toContain('Building units could not be loaded.');
    expect(loadingMarkup).toContain('Retry');

    useDataMock.mockReturnValue(
      baseUnitsContext({
        units: [],
        isWorkspaceDataLoading: false,
        workspaceDataErrors: [],
      }),
    );

    const emptyMarkup = renderToStaticMarkup(React.createElement(BuildingsUnitsPage));
    expect(emptyMarkup).toContain('No units registered in this building yet.');
  });

  it('lets a resident see their own rent and hides private rent and dues from providers', () => {
    useDataMock.mockReturnValue(baseUnitsContext({
      activeWorkspace: { id: 'bldg-1', name: 'Cedar Residence', type: 'BUILDING', role: 'RESIDENT', permissions: ['workspace:view'] },
    }));
    const residentMarkup = renderToStaticMarkup(React.createElement(BuildingsUnitsPage));
    expect(residentMarkup).toContain('TND 800.00/mo');

    useDataMock.mockReturnValue(baseUnitsContext({
      activeWorkspace: { id: 'bldg-1', name: 'Cedar Residence', type: 'BUILDING', role: 'PROVIDER', permissions: ['workspace:view'] },
    }));
    const providerMarkup = renderToStaticMarkup(React.createElement(BuildingsUnitsPage));
    expect(providerMarkup).not.toContain('Monthly Rent');
    expect(providerMarkup).not.toContain('Monthly Dues');
    expect(providerMarkup).not.toContain('TND 800.00');
  });
});
