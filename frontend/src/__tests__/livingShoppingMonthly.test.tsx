import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

const useDataMock = vi.fn();
vi.mock('../contexts/DataContext', () => ({ useData: () => useDataMock() }));

import { getAdjacentMonthlyKey, getMonthlyHistoryOptions, getMonthlyListForMonth, isReadOnlyMonthlyKey, LivingShoppingPage } from '../pages/living/LivingShoppingPage';
import type { LivingShoppingList } from '../services/livingService';

describe('Living monthly shopping experience', () => {
  const monthLists: LivingShoppingList[] = [
    { id: 'month-current', name: 'December list', listType: 'MONTHLY', monthKey: '2026-12', items: [{ id: 'milk' }] },
    { id: 'month-empty', name: 'November list', listType: 'MONTHLY', monthKey: '2026-11', items: [] },
    { id: 'month-populated', name: 'October list', listType: 'MONTHLY', monthKey: '2026-10', items: [{ id: 'rice' }, { id: 'tea' }] },
    { id: 'restock-1', name: 'Restock', listType: 'RESTOCK', monthKey: null, items: [] },
  ];

  it('keeps an empty previous month in the persisted history selector', () => {
    const options = getMonthlyHistoryOptions(monthLists, '2026-12');
    expect(options.map((option) => option.value)).toEqual(['2026-12', '2026-11', '2026-10']);
    expect(options.find((option) => option.value === '2026-11')?.label).toContain('Empty');
    expect(getMonthlyListForMonth(monthLists, '2026-11')).toMatchObject({ id: 'month-empty', items: [] });
  });

  it('shows the actual populated previous month record and its items', () => {
    expect(getMonthlyListForMonth(monthLists, '2026-10')).toMatchObject({
      id: 'month-populated',
      items: [{ id: 'rice' }, { id: 'tea' }],
    });
  });

  it('navigates between persisted months in both directions', () => {
    const keys = getMonthlyHistoryOptions(monthLists, '2026-12').map((option) => option.value);
    const previous = getAdjacentMonthlyKey(keys, '2026-12', -1);
    expect(previous).toBe('2026-11');
    expect(getAdjacentMonthlyKey(keys, previous, -1)).toBe('2026-10');
    expect(getAdjacentMonthlyKey(keys, '2026-11', 1)).toBe('2026-12');
  });

  it('labels future lists as upcoming and allows edits only for the current month', () => {
    const future = { id: 'month-future', name: 'January list', listType: 'MONTHLY' as const, monthKey: '2027-01', items: [{ id: 'flour' }] };
    const options = getMonthlyHistoryOptions([...monthLists, future], '2026-12');
    expect(options.find((option) => option.value === '2027-01')?.label).toContain('Upcoming');
    expect(isReadOnlyMonthlyKey('2026-11', '2026-12')).toBe(true);
    expect(isReadOnlyMonthlyKey('2026-12', '2026-12')).toBe(false);
    expect(isReadOnlyMonthlyKey('2027-01', '2026-12')).toBe(true);
  });

  it('shows the automatic empty state without asking an owner to create a monthly list', () => {
    useDataMock.mockReturnValue({
      activeWorkspace: { id: 'living-1', name: 'Maple House', role: 'OWNER', permissions: ['shopping:manage'] },
      currentUser: { id: 'owner-1' },
    });

    const html = renderToStaticMarkup(<MemoryRouter><LivingShoppingPage /></MemoryRouter>);
    expect(html).toContain('No saved list is available for the current month');
    expect(html).toContain('Maple House');
    expect(html).not.toContain('Create Monthly List');
  });
});
