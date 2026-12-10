import { describe, expect, it } from 'vitest';
import { filterProviderWorkHistory } from '../pages/shared-core/ProviderWorkHistoryPage';
import { summarizeProviderRatings } from '../pages/shared-core/ProviderRatingsPage';
import type { ProviderWorkItem } from '../pages/shared-core/ProviderHomePage';
import type { ProviderReceivedRating } from '../services/providerService';

const workItem = (id: string, overrides: Partial<ProviderWorkItem> = {}): ProviderWorkItem => ({
  id, assignmentId: 'assignment-1', workspaceId: 'workspace-1', workspaceName: 'Oak Court', workspaceType: 'BUILDING',
  title: id, description: '', priority: 'MEDIUM', status: 'COMPLETED', historyDate: '2026-11-01T00:00:00Z', canUpdate: false,
  ...overrides,
});

const review = (id: string, rating: number): ProviderReceivedRating => ({
  id, rating, review: null, createdAt: '2026-11-01T00:00:00Z', author: { id: `author-${id}`, fullName: 'Customer' },
  building: { id: 'building-1', name: 'Oak Court' },
  intervention: { id: `intervention-${id}`, maintenanceRequest: { id: `request-${id}`, title: 'Repair' } },
});

describe('provider history and rating views', () => {
  it('retains every dated history item, newest first, and applies workspace and status filters', () => {
    const items = [
      workItem('older', { historyDate: '2026-10-01T00:00:00Z' }),
      workItem('newer', { historyDate: '2026-12-01T00:00:00Z', workspaceType: 'LIVING' }),
      workItem('undated', { historyDate: null }),
    ];
    expect(filterProviderWorkHistory(items).map((item) => item.id)).toEqual(['newer', 'older']);
    expect(filterProviderWorkHistory(items, 'LIVING').map((item) => item.id)).toEqual(['newer']);
    expect(filterProviderWorkHistory(items, 'ALL', 'IN_PROGRESS')).toEqual([]);
  });

  it('summarizes the received ratings and returns a five to one star breakdown', () => {
    const summary = summarizeProviderRatings([review('1', 5), review('2', 4), review('3', 5)]);
    expect(summary.average).toBeCloseTo(14 / 3);
    expect(summary.breakdown).toEqual([
      { score: 5, count: 2 }, { score: 4, count: 1 }, { score: 3, count: 0 }, { score: 2, count: 0 }, { score: 1, count: 0 },
    ]);
    expect(summarizeProviderRatings([])).toMatchObject({ average: null });
  });
});
