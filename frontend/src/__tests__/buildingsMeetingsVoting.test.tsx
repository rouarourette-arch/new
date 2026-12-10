import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useDataMock = vi.fn();
vi.mock('../contexts/DataContext', () => ({ useData: () => useDataMock() }));

import { BuildingsMeetingsPage } from '../pages/buildings/BuildingsMeetingsPage';

function makeMeeting(overrides: Record<string, unknown> = {}) {
  return {
    id: 'm-1',
    title: 'Annual Assembly',
    date: '2026-12-07',
    location: 'Main Lobby',
    type: 'ORDINARY',
    status: 'VOTING_OPEN',
    quorumPercentage: 75,
    agendaItems: [
      {
        id: 'v-open',
        topic: 'Approve Garden Lighting',
        requiresVote: true,
        voteStatus: 'OPEN',
        startDate: '2026-12-01T00:00:00.000Z',
        endDate: '2099-12-31T00:00:00.000Z',
        userVote: null,
      },
      {
        id: 'v-voted',
        topic: 'Approve Roof Inspection',
        requiresVote: true,
        voteStatus: 'OPEN',
        startDate: '2026-12-01T00:00:00.000Z',
        endDate: '2099-12-31T00:00:00.000Z',
        userVote: 'FOR',
      },
      {
        id: 'v-closed',
        topic: 'Closed Elevator Vote',
        requiresVote: true,
        voteStatus: 'CLOSED',
        startDate: '2026-11-01T00:00:00.000Z',
        endDate: '2026-11-10T00:00:00.000Z',
        votesFor: 3,
        votesAgainst: 1,
        votesAbstain: 0,
      },
      {
        id: 'v-cancelled',
        topic: 'Cancelled Pool Vote',
        requiresVote: true,
        voteStatus: 'CANCELLED',
        startDate: '2026-12-01T00:00:00.000Z',
        endDate: '2099-12-31T00:00:00.000Z',
      },
      {
        id: 'v-finalized',
        topic: 'Finalized Security Vote',
        requiresVote: true,
        voteStatus: 'FINALIZED',
        startDate: '2026-11-01T00:00:00.000Z',
        endDate: '2026-11-10T00:00:00.000Z',
      },
      {
        id: 'v-future',
        topic: 'Future Gate Vote',
        requiresVote: true,
        voteStatus: 'SCHEDULED',
        startDate: '2099-01-01T00:00:00.000Z',
        endDate: '2099-02-01T00:00:00.000Z',
      },
    ],
    ...overrides,
  };
}

describe('BuildingsMeetingsPage (Resident & Owner Voting)', () => {
  beforeEach(() => {
    useDataMock.mockReset();
  });

  it('shows RESIDENT separated Active Votes and Past Votes, hides unvoted badge when userVote is null, and disables voting in Past Votes', () => {
    useDataMock.mockReturnValue({
      meetings: [makeMeeting()],
      castVote: vi.fn(),
      refreshMeetings: vi.fn(),
      refreshBuildingData: vi.fn(),
      activeWorkspace: {
        id: 'bldg-1',
        name: 'Demo Residence',
        type: 'BUILDING',
        role: 'RESIDENT',
        permissions: ['workspace:view', 'votes:participate'],
      },
    });

    const markup = renderToStaticMarkup(
      React.createElement(MemoryRouter, null, React.createElement(BuildingsMeetingsPage)),
    );

    expect(markup).toContain('Active Votes (2)');
    expect(markup).toContain('Past Votes (2)');
    expect(markup).toContain('Approve Garden Lighting');
    expect(markup).toContain('Approve Roof Inspection');
    expect(markup).toContain('You voted for: FOR');
    expect(markup).toContain('Closed Elevator Vote');
    expect(markup).toContain('Finalized Security Vote');
    expect(markup).toContain('FOR: 3 (75%)');
    expect(markup).not.toContain('Cancelled Pool Vote');
    expect(markup).not.toContain('Future Gate Vote');
    expect(markup).not.toContain('Add Resolution');
    expect(markup).not.toContain('Vote FOR on Closed Elevator Vote');
    expect(markup).not.toContain('Voting Participation');
    expect(markup).not.toContain('View participation');
  });

  it('does not render You voted for when resident has no submitted userVote', () => {
    useDataMock.mockReturnValue({
      meetings: [
        makeMeeting({
          agendaItems: [
            {
              id: 'v-open',
              topic: 'Unvoted Active Motion',
              requiresVote: true,
              voteStatus: 'OPEN',
              startDate: '2026-12-01T00:00:00.000Z',
              endDate: '2099-12-31T00:00:00.000Z',
              userVote: null,
            },
          ],
        }),
      ],
      castVote: vi.fn(),
      refreshMeetings: vi.fn(),
      refreshBuildingData: vi.fn(),
      activeWorkspace: {
        id: 'bldg-1',
        name: 'Demo Residence',
        type: 'BUILDING',
        role: 'RESIDENT',
        permissions: ['workspace:view', 'votes:participate'],
      },
    });

    const markup = renderToStaticMarkup(
      React.createElement(MemoryRouter, null, React.createElement(BuildingsMeetingsPage)),
    );

    expect(markup).toContain('Active Votes (1)');
    expect(markup).toContain('Unvoted Active Motion');
    expect(markup).not.toContain('You voted for:');
  });

  it('keeps all vote lifecycle states visible for OWNER and MANAGER', () => {
    useDataMock.mockReturnValue({
      meetings: [makeMeeting()],
      castVote: vi.fn(),
      refreshMeetings: vi.fn(),
      refreshBuildingData: vi.fn(),
      activeWorkspace: {
        id: 'bldg-1',
        name: 'Demo Residence',
        type: 'BUILDING',
        role: 'WORKSPACE_OWNER',
        permissions: ['workspace:view', 'meetings:organize', 'votes:participate'],
      },
    });

    const markup = renderToStaticMarkup(
      React.createElement(MemoryRouter, null, React.createElement(BuildingsMeetingsPage)),
    );

    expect(markup).toContain('Resolutions on the Ballot (6)');
    expect(markup).toContain('Approve Garden Lighting');
    expect(markup).toContain('Closed Elevator Vote');
    expect(markup).toContain('Cancelled Pool Vote');
    expect(markup).toContain('Finalized Security Vote');
    expect(markup).toContain('Future Gate Vote');
    expect(markup).toContain('Add Resolution');
    expect(markup).toContain('Close Vote');
    expect(markup).toContain('Voting Participation');
    expect(markup).toContain('View participation');
  });
});
