import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useDataMock = vi.fn();
vi.mock('../contexts/DataContext', () => ({ useData: () => useDataMock() }));

import { LivingMembersPage, MemberProfileModal } from '../pages/living/LivingMembersPage';
import { getDefaultMemberAvatar, getMemberAvatarSource } from '../services/memberAvatar';

const rosterMember = (overrides: Record<string, unknown> = {}) => ({
  id: 'membership-1', userId: 'member-1', name: 'Nadia Ben Ali', firstName: 'Nadia', lastName: 'Ben Ali',
  email: 'nadia@example.test', phone: '+21600000000', avatarUrl: 'data:image/jpeg;base64,/9j/',
  role: 'ROOMMATE', status: 'ACTIVE' as const, joinedDate: '2026-11-01', unitOrRoom: 'Room 2',
  emergencyContact: { name: 'Sam Ben Ali', relation: 'Sibling', phone: '+21600000001' },
  ...overrides,
});

describe('Living roommate roster', () => {
  beforeEach(() => {
    useDataMock.mockReturnValue({
      members: [rosterMember()], activeWorkspace: { name: 'Shared Home', type: 'LIVING' },
      inviteMember: vi.fn(), tasks: [],
    });
  });

  it('renders saved member photo and keeps labeled identity and contacts beside it', () => {
    const markup = renderToStaticMarkup(React.createElement(LivingMembersPage));
    expect(markup).toContain('src="data:image/jpeg;base64,/9j/"');
    expect(markup).toContain('Nadia Ben Ali');
    expect(markup).toContain('First name: Nadia');
    expect(markup).toContain('Last name: Ben Ali');
    expect(markup).toContain('nadia@example.test');
    expect(markup).toContain('Emergency contact: Sam Ben Ali · Sibling · +21600000001');
  });

  it('shows a stable generated profile avatar and member labels when no photo or emergency details exist', () => {
    useDataMock.mockReturnValue({
      members: [rosterMember({ avatarUrl: null, emergencyContact: null })],
      activeWorkspace: { name: 'Shared Home', type: 'LIVING' }, inviteMember: vi.fn(), tasks: [],
    });
    const markup = renderToStaticMarkup(React.createElement(LivingMembersPage));
    const member = rosterMember({ avatarUrl: null });
    const defaultAvatar = getDefaultMemberAvatar('member-1');
    expect(markup).toContain(defaultAvatar);
    expect(defaultAvatar).toBe(getDefaultMemberAvatar('member-1'));
    expect(defaultAvatar).not.toBe(getDefaultMemberAvatar('member-2'));
    expect(getMemberAvatarSource(member)).toBe(defaultAvatar);
    expect(markup).toContain('First name: Nadia');
    expect(markup).toContain('Last name: Ben Ali');
    expect(markup).not.toContain('Emergency contact:');
  });

  it('uses an uploaded photo over the default avatar', () => {
    const member = rosterMember();
    expect(getMemberAvatarSource(member)).toBe('data:image/jpeg;base64,/9j/');
    expect(getMemberAvatarSource({ ...member, avatarUrl: '  https://images.example/member.jpg  ' })).toBe('https://images.example/member.jpg');
  });

  it('shows the selected member complete contact details in the existing profile modal', () => {
    const selectedRoommate = rosterMember({
      id: 'membership-2', userId: 'member-2', name: 'Ari Cohen', firstName: 'Ari', lastName: 'Cohen',
      email: 'ari@example.test', phone: '+1-555-0100', avatarUrl: null,
      emergencyContact: { name: 'Maya Cohen', relation: 'Parent', phone: '+1-555-0101' },
    });
    const markup = renderToStaticMarkup(React.createElement(MemberProfileModal, {
      member: selectedRoommate, workspaceName: 'Shared Home', onClose: vi.fn(),
    }));
    expect(markup).toContain('Ari Cohen');
    expect(markup).toContain('ari@example.test');
    expect(markup).toContain('+1-555-0100');
    expect(markup).toContain('Emergency Contact');
    expect(markup).toContain('Maya Cohen');
    expect(markup).toContain('+1-555-0101');
    expect(markup).toContain('Parent');
    expect(markup).toContain(getDefaultMemberAvatar('member-2'));
    expect(markup).not.toContain('Nadia Ben Ali');
  });

  it('keeps the emergency section for partial details and hides only blank fields', () => {
    const partialRoommate = rosterMember({
      emergencyContact: { name: '', relation: 'Neighbor', phone: null },
    });
    const markup = renderToStaticMarkup(React.createElement(MemberProfileModal, {
      member: partialRoommate, onClose: vi.fn(),
    }));
    expect(markup).toContain('Emergency Contact');
    expect(markup).toContain('Relationship:</span> Neighbor');
    expect(markup).not.toContain('Name:');
    expect(markup).not.toContain('Phone:</span>');
  });

  it('displays persisted total household contributionPoints in the Roommate Roster Chore Score card', () => {
    useDataMock.mockReturnValue({
      members: [rosterMember({ contributionPoints: 43 })],
      activeWorkspace: { id: 'ws-1', name: 'Shared Home', type: 'LIVING' },
      inviteMember: vi.fn(),
      refreshWorkspaceMembers: vi.fn().mockResolvedValue([]),
      tasks: [],
    });

    const markup = renderToStaticMarkup(React.createElement(LivingMembersPage));
    expect(markup).toContain('Chore Score:');
    expect(markup).toContain('43 pts');
  });
});
