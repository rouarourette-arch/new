import { describe, expect, it } from 'vitest';
import { getEligibleResidents } from '../pages/buildings/buildingsUnitsEligibility';
import type { Unit } from '../types';

const residents = [
  { userId: 'resident-1', role: 'RESIDENT', status: 'ACTIVE' },
  { userId: 'resident-2', role: 'RESIDENT', status: 'ACTIVE' },
  { userId: 'resident-3', role: 'RESIDENT', status: 'PENDING' },
  { userId: 'provider-1', role: 'PROVIDER', status: 'ACTIVE' },
];

describe('building apartment resident eligibility', () => {
  it('excludes active residents assigned to any apartment in the building', () => {
    const units = [
      { id: 'unit-101', status: 'OCCUPIED', residentUserId: 'resident-1' },
      { id: 'unit-402', status: 'OCCUPIED', residentUserId: 'resident-2' },
      { id: 'unit-503', status: 'VACANT', residentUserId: null },
    ] as Unit[];

    expect(getEligibleResidents(residents, units).map(({ userId }) => userId)).toEqual([]);
  });

  it('makes an ended resident eligible when refreshed units have no active residency', () => {
    const refreshedUnits = [
      { id: 'unit-101', status: 'VACANT', residentUserId: null },
      { id: 'unit-402', status: 'OCCUPIED', residentUserId: 'resident-2' },
    ] as Unit[];

    expect(getEligibleResidents(residents, refreshedUnits).map(({ userId }) => userId)).toEqual([
      'resident-1',
    ]);
  });
});
