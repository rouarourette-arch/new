import { describe, expect, it } from 'vitest';
import { getNotificationDestination } from '../services/notificationNavigation';

describe('notification destinations', () => {
  it.each([
    ['BILL_OVERDUE', 'LIVING', '/app/living/bills'],
    ['CHAT_MESSAGE', 'LIVING', '/app/living/chat'],
    ['TASK_ASSIGNED', 'LIVING', '/app/living/tasks'],
    ['PROVIDER_ASSIGNMENT_REQUEST', 'BUILDING', '/app/buildings/providers'],
    ['PROVIDER_ASSIGNMENT_APPROVED', 'BUILDING', '/app/provider'],
    ['ANNOUNCEMENT', 'BUILDING', '/app/buildings/announcements'],
  ] as const)('routes %s in a %s workspace to its module', (type, workspaceType, path) => {
    expect(getNotificationDestination(type, workspaceType)).toBe(path);
  });

  it('routes supported notification types and leaves general invitations without a module destination', () => {
    expect(getNotificationDestination('INVITATION', undefined)).toBeNull();
  });

  it.each([
    ['BUILDING_ANNOUNCEMENT', 'bldg:announcement:notice-7:published:resident-1', '/app/buildings/announcements?announcementId=notice-7'],
    ['BUILDING_DOCUMENT_UPLOADED', 'bldg:document:doc-8:uploaded:resident-1', '/app/buildings/documents?documentId=doc-8'],
    ['BUILDING_ASSEMBLY_PUBLISHED', 'bldg:meeting:meeting-9:published:resident-1', '/app/buildings/meetings?meetingId=meeting-9'],
    ['BUILDING_VOTE_STARTED', 'bldg:vote:vote-10:started:resident-1', '/app/buildings/meetings?voteId=vote-10'],
  ])('opens the exact building record for %s', (type, dedupeKey, expected) => {
    expect(getNotificationDestination(type, 'BUILDING', dedupeKey)).toBe(expected);
  });
});
