import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useDataMock = vi.fn();
vi.mock('../contexts/DataContext', () => ({ useData: () => useDataMock() }));

import { BuildingsResidentsPage } from '../pages/buildings/BuildingsResidentsPage';

function renderDirectory(contextOverrides: Record<string, unknown> = {}) {
  useDataMock.mockReturnValue({
    units: [
      { id: 'unit-101', unitNumber: '101', floor: 1, status: 'OCCUPIED', residentUserId: 'resident-active', residentName: 'Amira Resident', ownerName: 'Omar Owner', monthlyRent: 750, currentMonthlyDues: 120 },
      { id: 'unit-802', unitNumber: '802', floor: 8, status: 'VACANT', residentUserId: null },
      { id: 'unit-903', unitNumber: '903', floor: 9, status: 'VACANT', residentUserId: null },
    ],
    members: [
      { id: 'membership-active', userId: 'resident-active', name: 'Amira Resident', email: 'amira@example.test', phone: '+21620000001', role: 'RESIDENT', status: 'ACTIVE' },
      { id: 'membership-unassigned', userId: 'resident-unassigned', name: 'Unassigned Member', email: 'unassigned@example.test', role: 'RESIDENT', status: 'ACTIVE' },
      { id: 'membership-ended', userId: 'resident-ended', name: 'Ended Resident', email: 'ended@example.test', role: 'RESIDENT', status: 'ACTIVE' },
      { id: 'membership-provider', userId: 'provider-1', name: 'Provider', email: 'provider@example.test', role: 'PROVIDER', status: 'ACTIVE' },
    ],
    activeWorkspace: { name: 'Cedar Residence', permissions: ['members:view'] },
    ...contextOverrides,
  });
  return renderToStaticMarkup(
    <MemoryRouter><BuildingsResidentsPage /></MemoryRouter>,
  );
}

describe('BuildingsResidentsPage', () => {
  beforeEach(() => useDataMock.mockReset());

  it('lists active apartment residents with their member role and apartment details only', () => {
    const markup = renderDirectory();

    expect(markup).toContain('Amira Resident');
    expect(markup).toContain('RESIDENT');
    expect(markup).toContain('Apartment 101 (Floor 1)');
    expect(markup).not.toContain('Unassigned Member');
    expect(markup).not.toContain('Ended Resident');
    expect(markup).not.toContain('Apartment 802');
  });

  it('keeps apartment management for managers and leaves residents read-only', () => {
    const managerMarkup = renderDirectory({
      activeWorkspace: { name: 'Cedar Residence', permissions: ['members:view', 'workspace:edit'] },
    });
    expect(managerMarkup).toContain('Manage apartments and occupancy');

    const residentMarkup = renderDirectory();
    expect(residentMarkup).not.toContain('Manage apartments and occupancy');
  });

  it('keeps owner and resident names visible while hiding private contact and financial data from residents', () => {
    const markup = renderDirectory({
      activeWorkspace: { name: 'Cedar Residence', role: 'RESIDENT', permissions: ['members:view'] },
      currentUser: { id: 'resident-active' },
    });
    expect(markup).toContain('Amira Resident');
    expect(markup).toContain('Omar Owner');
    expect(markup).not.toContain('amira@example.test');
    expect(markup).not.toContain('+21620000001');
    expect(markup).not.toContain('TND 750.00');
    expect(markup).not.toContain('TND 120.00');
  });

  it('shows the empty state when no active residency exists', () => {
    const markup = renderDirectory({
      units: [{ id: 'unit-802', unitNumber: '802', floor: 8, status: 'VACANT', residentUserId: null }],
    });
    expect(markup).toContain('No members currently have an active apartment residency.');
  });
});
