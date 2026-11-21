import { livingService } from '../services/livingService';
import { apiClient } from '../services/apiClient';

describe('Living Discussions & Chat Service', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches discussions with category filter', async () => {
    const mockTopics = [
      {
        id: 'disc-1',
        householdId: 'ws-123',
        authorId: 'user-1',
        title: 'Quiet hours policy proposal',
        content: 'Let us keep noise down after 10 PM on weekdays.',
        category: 'RULES',
        isPinned: true,
        commentsCount: 2,
        createdAt: '2026-11-18T10:00:00.000Z',
        updatedAt: '2026-11-18T10:00:00.000Z',
      },
    ];

    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      discussions: mockTopics,
    });

    const results = await livingService.getDiscussions('ws-123', 'RULES');

    expect(getSpy).toHaveBeenCalledWith('/households/ws-123/discussions', {
      params: { category: 'RULES' },
    });
    expect(results).toHaveLength(1);
    expect(results[0].title).toBe('Quiet hours policy proposal');
    expect(results[0].isPinned).toBe(true);
  });

  it('creates discussion topic with proper payload', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      discussion: {
        id: 'disc-2',
        householdId: 'ws-123',
        authorId: 'user-1',
        title: 'New cleaning schedule',
        content: 'Proposed rotating weekly tasks',
        category: 'RULES',
        isPinned: false,
        commentsCount: 0,
        createdAt: '2026-11-18T11:00:00.000Z',
        updatedAt: '2026-11-18T11:00:00.000Z',
      },
    });

    const topic = await livingService.createDiscussion('ws-123', {
      title: 'New cleaning schedule',
      content: 'Proposed rotating weekly tasks',
      category: 'RULES',
    });

    expect(postSpy).toHaveBeenCalledWith('/households/ws-123/discussions', {
      title: 'New cleaning schedule',
      content: 'Proposed rotating weekly tasks',
      category: 'RULES',
    });
    expect(topic.id).toBe('disc-2');
  });

  it('updates discussion topic', async () => {
    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({
      discussion: {
        id: 'disc-2',
        householdId: 'ws-123',
        authorId: 'user-1',
        title: 'Updated cleaning schedule',
        content: 'Updated content',
        category: 'RULES',
        isPinned: true,
        createdAt: '2026-11-18T11:00:00.000Z',
        updatedAt: '2026-11-18T11:30:00.000Z',
      },
    });

    const updated = await livingService.updateDiscussion('ws-123', 'disc-2', {
      title: 'Updated cleaning schedule',
      isPinned: true,
    });

    expect(patchSpy).toHaveBeenCalledWith('/households/ws-123/discussions/disc-2', {
      title: 'Updated cleaning schedule',
      isPinned: true,
    });
    expect(updated.title).toBe('Updated cleaning schedule');
    expect(updated.isPinned).toBe(true);
  });

  it('adds a discussion comment', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      comment: {
        id: 'comm-1',
        discussionId: 'disc-1',
        authorId: 'user-2',
        content: 'Totally agreed with the 10 PM quiet hours!',
        createdAt: '2026-11-18T12:00:00.000Z',
        updatedAt: '2026-11-18T12:00:00.000Z',
      },
    });

    const comment = await livingService.addDiscussionComment('ws-123', 'disc-1', {
      content: 'Totally agreed with the 10 PM quiet hours!',
    });

    expect(postSpy).toHaveBeenCalledWith('/households/ws-123/discussions/disc-1/comments', {
      content: 'Totally agreed with the 10 PM quiet hours!',
    });
    expect(comment.id).toBe('comm-1');
  });

  it('fetches chat conversations for household', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      conversations: [
        {
          id: 'conv-1',
          householdId: 'ws-123',
          title: 'Household Chat',
          type: 'HOUSEHOLD',
          createdAt: '2026-11-18T08:00:00.000Z',
          updatedAt: '2026-11-18T12:30:00.000Z',
        },
      ],
    });

    const convs = await livingService.getConversations('ws-123');
    expect(getSpy).toHaveBeenCalledWith('/households/ws-123/chat/conversations');
    expect(convs).toHaveLength(1);
    expect(convs[0].type).toBe('HOUSEHOLD');
  });

  it('sends chat message and marks conversation read', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      message: {
        id: 'msg-1',
        conversationId: 'conv-1',
        senderId: 'user-1',
        content: 'Groceries are delivered, in the fridge!',
        createdAt: '2026-11-18T13:00:00.000Z',
      },
    });

    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({
      success: true,
    });

    const msg = await livingService.sendChatMessage('ws-123', 'conv-1', 'Groceries are delivered, in the fridge!');
    expect(postSpy).toHaveBeenCalledWith('/households/ws-123/chat/conversations/conv-1/messages', {
      content: 'Groceries are delivered, in the fridge!',
    });
    expect(msg.content).toBe('Groceries are delivered, in the fridge!');

    await livingService.markConversationRead('ws-123', 'conv-1');
    expect(patchSpy).toHaveBeenCalledWith('/households/ws-123/chat/conversations/conv-1/read');
  });
});
