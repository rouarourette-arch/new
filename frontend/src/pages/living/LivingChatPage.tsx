import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MessageCircle,
  Send,
  Plus,
  Users,
  User,
  RefreshCw,
  Search,
  AlertCircle,
  Hash,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { livingService } from '../../services/livingService';
import { ChatConversation, ChatMessage } from '../../types';
import { useLivingRealtime } from '../../hooks/useLivingRealtime';
import { bindLivingRealtimeEvents } from '../../services/livingRealtime';

export const LivingChatPage: React.FC = () => {
  const { activeWorkspace, currentUser, members } = useData();
  const { socket, state: realtimeState, workspaceReady, recoveryVersion } = useLivingRealtime(activeWorkspace?.id, Boolean(currentUser), currentUser?.id);

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [activeConversation, setActiveConversation] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messageText, setMessageText] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const [error, setError] = useState<string | null>(null);

  // New Conversation Modal
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [isCreatingConv, setIsCreatingConv] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const activeWorkspaceIdRef = useRef(activeWorkspace?.id);
  const pendingChatRequestRef = useRef<{ content: string; id: string } | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [onlineUsersByConversation, setOnlineUsersByConversation] = useState<Record<string, string[]>>({});
  const [typingUserId, setTypingUserId] = useState<string | null>(null);
  const conversationRoomIds = conversations.map((conversation) => conversation.id).join('|');
  activeWorkspaceIdRef.current = activeWorkspace?.id;

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const fetchConversations = useCallback(async (selectFirst = false) => {
    if (!activeWorkspace?.id) return;
    const requestWorkspaceId = activeWorkspace.id;
    try {
      const convs = await livingService.getConversations(activeWorkspace.id);
      if (activeWorkspaceIdRef.current !== requestWorkspaceId) return;
      setConversations(convs);

      // If no active conversation selected yet or selectFirst requested
      if (convs.length > 0 && (selectFirst || !activeConversationId)) {
        setActiveConversationId(convs[0].id);
      }
    } catch (err: any) {
      if (activeWorkspaceIdRef.current !== requestWorkspaceId) return;
      console.error('Failed to load conversations:', err);
      setError(err?.response?.data?.message || 'Failed to load conversations');
    } finally {
      if (activeWorkspaceIdRef.current === requestWorkspaceId) setIsLoading(false);
    }
  }, [activeWorkspace?.id, activeConversationId]);

  const fetchActiveConversation = useCallback(async (convId: string) => {
    if (!activeWorkspace?.id) return;
    const requestWorkspaceId = activeWorkspace.id;
    try {
      const conv = await livingService.getConversation(activeWorkspace.id, convId);
      if (activeWorkspaceIdRef.current !== requestWorkspaceId) return;
      setActiveConversation(conv);
      setMessages((previous) => {
        const combined = new Map(previous.map((message) => [message.id, message]));
        (conv.messages || []).forEach((message) => combined.set(message.id, message));
        return [...combined.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      });
      setError(null);
      // Mark as read
      await livingService.markConversationRead(activeWorkspace.id, convId).catch(() => {});
      setConversations((previous) => previous.map((item) => item.id === convId ? { ...item, unreadCount: 0 } : item));
    } catch (err: any) {
      if (activeWorkspaceIdRef.current !== requestWorkspaceId) return;
      console.error('Failed to fetch conversation detail:', err);
      setError(err?.response?.data?.message || 'Failed to load messages');
    }
  }, [activeWorkspace?.id]);

  useEffect(() => {
    activeWorkspaceIdRef.current = activeWorkspace?.id;
    setConversations([]);
    setActiveConversationId(null);
    setActiveConversation(null);
    setMessages([]);
    setMessageText('');
    setError(null);
    setIsLoading(true);
    fetchConversations(true);
  }, [activeWorkspace?.id]);

  useEffect(() => {
    if (activeConversationId) {
      fetchActiveConversation(activeConversationId);
    }
  }, [activeConversationId, fetchActiveConversation]);

  useEffect(() => {
    if (!socket || realtimeState !== 'connected' || !workspaceReady) return;
    const ids = conversationRoomIds ? conversationRoomIds.split('|') : [];
    ids.forEach((conversationId) => socket.emit('chat:join', { conversationId }, (result: { ok?: boolean } | Error) => {
      if (import.meta.env.DEV) console.debug('[living-realtime] chat subscription acknowledgement', { socketId: socket.id, userId: currentUser?.id, workspaceId: activeWorkspace?.id, conversationId, room: `living:chat:${conversationId}`, ok: !(result instanceof Error) && result?.ok === true });
    }));
    return () => {
      if (socket.connected) ids.forEach((conversationId) => socket.emit('chat:leave', { conversationId }));
    };
  }, [socket, realtimeState, workspaceReady, conversationRoomIds]);

  useEffect(() => {
    if (!socket) return;
    const onMessage = (event: { workspaceId: string; conversationId: string; message: unknown }) => {
      if (import.meta.env.DEV) console.debug('[living-realtime] chat event received', { socketId: socket.id, userId: currentUser?.id, workspaceId: activeWorkspaceIdRef.current, room: `living:chat:${event.conversationId}`, eventName: 'chat:message:new', updated: event.workspaceId === activeWorkspaceIdRef.current && Boolean((event.message as ChatMessage | undefined)?.id) });
      if (event.workspaceId !== activeWorkspaceIdRef.current) return;
      const message = event.message as ChatMessage;
      if (!message?.id) return;
      if (event.conversationId === activeConversationId) {
        setMessages((previous) => {
          const combined = new Map(previous.map((item) => [item.id, item]));
          combined.set(message.id, message);
          return [...combined.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        });
      }
      setConversations((previous) => previous.map((conversation) => conversation.id === event.conversationId ? {
        ...conversation,
        lastMessage: message,
        updatedAt: message.createdAt,
        unreadCount: message.senderId === currentUser?.id || event.conversationId === activeConversationId
          ? 0
          : (conversation.unreadCount ?? 0) + 1,
      } : conversation));
    };
    const onPresenceSnapshot = (event: { conversationId: string; onlineUserIds: string[] }) => {
      setOnlineUsersByConversation((previous) => ({ ...previous, [event.conversationId]: event.onlineUserIds }));
    };
    const onPresence = (event: { conversationId: string; userId: string; online: boolean }) => {
      setOnlineUsersByConversation((previous) => {
        const users = new Set(previous[event.conversationId] ?? []);
        if (event.online) users.add(event.userId); else users.delete(event.userId);
        return { ...previous, [event.conversationId]: [...users] };
      });
    };
    const onTyping = (event: { conversationId: string; userId: string; isTyping: boolean }) => {
      if (event.conversationId !== activeConversationId) return;
      setTypingUserId(event.isTyping ? event.userId : null);
    };
    const onRead = (event: { conversationId: string; userId: string }) => {
      if (event.userId === currentUser?.id) {
        setConversations((previous) => previous.map((conversation) => conversation.id === event.conversationId ? { ...conversation, unreadCount: 0 } : conversation));
      }
    };
    return bindLivingRealtimeEvents(socket, {
      'chat:message:new': onMessage,
      'chat:presence:snapshot': onPresenceSnapshot,
      'chat:presence': onPresence,
      'chat:typing': onTyping,
      'chat:read': onRead,
    });
  }, [socket, activeWorkspace?.id, activeConversationId, currentUser?.id]);

  useEffect(() => {
    if (recoveryVersion > 0) {
      void fetchConversations();
      if (activeConversationId) void fetchActiveConversation(activeConversationId);
    }
  }, [recoveryVersion, fetchConversations, fetchActiveConversation, activeConversationId]);

  useEffect(() => () => {
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
  }, []);

  // Scroll to bottom when messages update
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim() || !activeConversationId || !activeWorkspace?.id) return;

    const textToSend = messageText.trim();
    const requestWorkspaceId = activeWorkspace.id;
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (socket?.connected) socket.emit('chat:typing', { conversationId: activeConversationId, isTyping: false });
    setMessageText('');
    setIsSending(true);

    try {
      const sentMsg = await livingService.sendChatMessage(
        requestWorkspaceId,
        activeConversationId,
        textToSend,
        pendingChatRequestRef.current?.content === textToSend
          ? pendingChatRequestRef.current.id
          : (pendingChatRequestRef.current = { content: textToSend, id: crypto.randomUUID() }).id
      );
      if (activeWorkspaceIdRef.current !== requestWorkspaceId) return;
      pendingChatRequestRef.current = null;
      setMessages((prev) => {
        const combined = new Map(prev.map((message) => [message.id, message]));
        combined.set(sentMsg.id, sentMsg);
        return [...combined.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      });
      // Update snippet in conversation list
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversationId
            ? { ...c, lastMessage: sentMsg, updatedAt: sentMsg.createdAt, unreadCount: 0 }
            : c
        )
      );
    } catch (err: any) {
      if (activeWorkspaceIdRef.current !== requestWorkspaceId) return;
      alert(err?.response?.data?.message || 'Failed to send message');
      setMessageText(textToSend); // restore unsent message
    } finally {
      setIsSending(false);
    }
  };

  const handleMessageTextChange = (value: string) => {
    setMessageText(value);
    if (!activeConversationId || !socket?.connected) return;
    socket.emit('chat:typing', { conversationId: activeConversationId, isTyping: Boolean(value.trim()) });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (value.trim()) {
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('chat:typing', { conversationId: activeConversationId, isTyping: false });
      }, 1400);
    }
  };

  const handleCreateConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id) return;

    setIsCreatingConv(true);
    try {
      const newConv = await livingService.createConversation(activeWorkspace.id, {
        title: newTitle.trim() || undefined,
        type: selectedUserIds.length > 1 ? 'HOUSEHOLD' : 'DIRECT',
        participantUserIds: selectedUserIds,
      });

      setIsNewModalOpen(false);
      setNewTitle('');
      setSelectedUserIds([]);
      await fetchConversations(false);
      setActiveConversationId(newConv.id);
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to start conversation');
    } finally {
      setIsCreatingConv(false);
    }
  };

  const toggleUserSelection = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const getConversationTitle = (conv: ChatConversation) => {
    if (conv.title) return conv.title;
    if (conv.type === 'HOUSEHOLD') return 'Household Chat';
    // Direct chat: show other participant's name
    const otherPart = conv.participants?.find((p) => p.userId !== currentUser.id);
    if (otherPart?.user) {
      return otherPart.user.fullName || 'Household member';
    }
    return 'Direct Chat';
  };

  const filteredConversations = conversations.filter((c) => {
    const title = getConversationTitle(c).toLowerCase();
    return title.includes(searchFilter.toLowerCase());
  });

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0] flex items-center gap-2">
            <MessageCircle className="w-6 h-6 text-[#234B3A] dark:text-[#8FAF9A]" />
            Household Messaging & Chat
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Instant communication, group channels, and direct messages with roommates in {activeWorkspace.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={() => {
              setIsLoading(true);
              fetchConversations();
            }}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Plus className="w-3.5 h-3.5" />}
            onClick={() => setIsNewModalOpen(true)}
          >
            New Chat
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 flex items-center gap-2 text-red-700 dark:text-red-400 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div role="status" className={`flex items-center gap-2 text-xs ${realtimeState === 'connected' && workspaceReady ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}>
        {realtimeState === 'connected' && workspaceReady ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
        {realtimeState === 'connected' && workspaceReady ? 'Live updates connected' : realtimeState === 'connecting' ? 'Reconnecting to live updates… messages still work' : 'Live updates unavailable · messages still work through Nestora'}
      </div>

      {/* Chat Interface Container */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 h-[720px] bg-white dark:bg-[#1D2A23] rounded-2xl border border-[#E3EAE4] dark:border-[#354A3D] overflow-hidden shadow-sm">
        {/* Left Pane: Conversations List */}
        <div className="md:col-span-4 border-r border-[#E3EAE4] dark:border-[#354A3D] flex flex-col h-full bg-[#FAFBF9] dark:bg-[#18231E]">
          <div className="p-3 border-b border-[#E3EAE4] dark:border-[#354A3D]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#78847C] dark:text-[#B1BDB4]" />
              <input
                type="text"
                placeholder="Search conversations..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-[#E3EAE4] dark:border-[#354A3D] bg-white dark:bg-[#1D2A23] text-[#202B25] dark:text-[#F1F4F0] focus:outline-none focus:ring-1 focus:ring-[#234B3A]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {isLoading ? (
              <div className="p-8 text-center text-xs text-[#78847C] dark:text-[#B1BDB4]">
                Loading chats...
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#78847C] dark:text-[#B1BDB4]">
                No conversations found. Click "New Chat" to start.
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = activeConversationId === conv.id;
                const title = getConversationTitle(conv);
                const lastMsg = conv.lastMessage?.content || 'No messages yet';

                return (
                  <button
                    key={conv.id}
                    onClick={() => setActiveConversationId(conv.id)}
                    className={`w-full text-left p-3 rounded-xl transition-all flex items-start gap-3 ${
                      isSelected
                        ? 'bg-[#234B3A] text-white dark:bg-[#8FAF9A] dark:text-[#18231E] shadow-sm'
                        : 'hover:bg-black/5 dark:hover:bg-white/5 text-[#202B25] dark:text-[#F1F4F0]'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center font-bold text-xs ${
                        isSelected
                          ? 'bg-white/20 text-white dark:bg-black/20 dark:text-[#18231E]'
                          : 'bg-[#234B3A]/10 text-[#234B3A] dark:bg-[#8FAF9A]/20 dark:text-[#8FAF9A]'
                      }`}
                    >
                      {conv.type === 'HOUSEHOLD' ? (
                        <Hash className="w-4 h-4" />
                      ) : (
                        <User className="w-4 h-4" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-xs truncate">{title}</span>
                        {(conv.unreadCount ?? 0) > 0 && <span className="min-w-5 rounded-full bg-emerald-600 px-1.5 py-0.5 text-center text-[10px] font-bold text-white">{conv.unreadCount}</span>}
                        {conv.lastMessage && (
                          <span
                            className={`text-[10px] whitespace-nowrap ${
                              isSelected
                                ? 'text-white/80 dark:text-[#18231E]/80'
                                : 'text-[#78847C] dark:text-[#B1BDB4]'
                            }`}
                          >
                            {new Date(conv.lastMessage.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-[11px] truncate mt-0.5 ${
                          isSelected
                            ? 'text-white/80 dark:text-[#18231E]/80'
                            : 'text-[#78847C] dark:text-[#B1BDB4]'
                        }`}
                      >
                        {lastMsg}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Message Thread & Input */}
        <div className="md:col-span-8 flex flex-col h-full bg-white dark:bg-[#1D2A23]">
          {activeConversation ? (
            <>
              {/* Thread Header */}
              <div className="p-3.5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#234B3A]/10 dark:bg-[#8FAF9A]/20 flex items-center justify-center text-[#234B3A] dark:text-[#8FAF9A]">
                    {activeConversation.type === 'HOUSEHOLD' ? (
                      <Users className="w-4 h-4" />
                    ) : (
                      <User className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <h2 className="text-xs font-bold text-[#202B25] dark:text-[#F1F4F0] leading-none">
                      {getConversationTitle(activeConversation)}
                    </h2>
                    <p className="text-[10px] text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
                      {activeConversation.participants?.length || 0} participants · {(onlineUsersByConversation[activeConversationId] || []).length} online
                    </p>
                  </div>
                </div>
              </div>

              {/* Message List */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[#78847C] dark:text-[#B1BDB4]">
                    <MessageCircle className="w-8 h-8 mb-2 opacity-40" />
                    <p className="text-xs font-medium">No messages in this chat yet</p>
                    <p className="text-[11px] mt-0.5">Say hello to break the ice!</p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMe = msg.senderId === currentUser.id;
                    const senderName = msg.sender
                      ? msg.sender.fullName || 'Household member'
                      : 'Roommate';

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        {!isMe && (
                          <span className="text-[10px] font-semibold text-[#78847C] dark:text-[#B1BDB4] mb-1 px-1">
                            {senderName}
                          </span>
                        )}
                        <div
                          className={`max-w-[75%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                            isMe
                              ? 'bg-[#234B3A] text-white dark:bg-[#8FAF9A] dark:text-[#18231E] rounded-br-none'
                              : 'bg-[#F4F6F4] text-[#202B25] dark:bg-[#18231E] dark:text-[#F1F4F0] border border-[#E3EAE4] dark:border-[#354A3D] rounded-bl-none'
                          }`}
                        >
                          <p className="whitespace-pre-line">{msg.content}</p>
                          <span
                            className={`block text-[9px] mt-1 text-right ${
                              isMe
                                ? 'text-white/70 dark:text-[#18231E]/70'
                                : 'text-[#78847C] dark:text-[#B1BDB4]'
                            }`}
                          >
                            {new Date(msg.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Input Box */}
              {typingUserId && <p className="px-4 pb-1 text-[10px] text-[#78847C] dark:text-[#B1BDB4]">{members.find((member) => member.userId === typingUserId)?.name || 'A household member'} is typing…</p>}
              <form
                onSubmit={handleSendMessage}
                className="p-3 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center gap-2"
              >
                <input
                  type="text"
                  placeholder="Type a message..."
                  value={messageText}
                  onChange={(e) => handleMessageTextChange(e.target.value)}
                  className="flex-1 px-3.5 py-2 text-xs rounded-xl border border-[#E3EAE4] dark:border-[#354A3D] bg-[#F8FAF9] dark:bg-[#18231E] text-[#202B25] dark:text-[#F1F4F0] focus:outline-none focus:ring-1 focus:ring-[#234B3A]"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!messageText.trim() || isSending}
                  icon={<Send className="w-3.5 h-3.5" />}
                >
                  Send
                </Button>
              </form>
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[#78847C] dark:text-[#B1BDB4]">
              <MessageCircle className="w-10 h-10 mb-2 opacity-30" />
              <p className="text-xs font-semibold">Select or start a conversation</p>
            </div>
          )}
        </div>
      </div>

      {/* New Conversation Modal */}
      <Modal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        title="Start New Conversation"
      >
        <form onSubmit={handleCreateConversation} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0] mb-1">
              Conversation Title (optional for direct chats)
            </label>
            <Input
              type="text"
              placeholder="e.g. Weekend Trip Planning"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0] mb-1">
              Select Roommates / Participants
            </label>
            <div className="max-h-48 overflow-y-auto border border-[#E3EAE4] dark:border-[#354A3D] rounded-xl p-2 space-y-1">
              {members
                .filter((m) => m.status === 'ACTIVE' && m.userId && m.userId !== currentUser.id)
                .map((member) => {
                  const participantUserId = member.userId!;
                  const isChecked = selectedUserIds.includes(participantUserId);
                  return (
                    <label
                      key={member.id}
                      onClick={() => toggleUserSelection(participantUserId)}
                      className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-colors text-xs ${
                        isChecked
                          ? 'bg-[#234B3A]/10 dark:bg-[#8FAF9A]/20 text-[#234B3A] dark:text-[#8FAF9A]'
                          : 'hover:bg-black/5 dark:hover:bg-white/5 text-[#202B25] dark:text-[#F1F4F0]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="rounded border-[#E3EAE4] text-[#234B3A] focus:ring-[#234B3A]"
                        />
                        <span className="font-medium">{member.name}</span>
                      </div>
                      <span className="text-[10px] text-[#78847C] dark:text-[#B1BDB4]">
                        {member.role}
                      </span>
                    </label>
                  );
                })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E3EAE4] dark:border-[#354A3D]">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setIsNewModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isCreatingConv}
            >
              {isCreatingConv ? 'Creating...' : 'Start Chat'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
