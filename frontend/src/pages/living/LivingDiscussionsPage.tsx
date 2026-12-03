import React, { useState, useEffect, useCallback } from 'react';
import {
  MessageSquare,
  Plus,
  Pin,
  Search,
  Filter,
  Trash2,
  Edit2,
  Send,
  User,
  Calendar,
  AlertCircle,
  RefreshCw,
  Tag,
  CornerDownRight,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { livingService } from '../../services/livingService';
import { DiscussionTopic, DiscussionComment } from '../../types';

const CATEGORIES = [
  'All',
  'GENERAL',
  'RULES',
  'EXPENSES',
  'SOCIAL',
  'MAINTENANCE',
  'IDEAS',
];

export const LivingDiscussionsPage: React.FC = () => {
  const { activeWorkspace, currentUser } = useData();

  const [discussions, setDiscussions] = useState<DiscussionTopic[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create Discussion Modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState('GENERAL');
  const [newIsPinned, setNewIsPinned] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Edit Discussion Modal
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editCategory, setEditCategory] = useState('GENERAL');
  const [editIsPinned, setEditIsPinned] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const isManager =
    currentUser?.role === 'WORKSPACE_OWNER' ||
    currentUser?.role === 'WORKSPACE_MANAGER' ||
    currentUser?.isPlatformAdmin === true;

  // Active Selected Discussion (Detail View)
  const [activeDiscussion, setActiveDiscussion] = useState<DiscussionTopic | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);

  const fetchDiscussions = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setIsLoading(true);
    setError(null);
    try {
      const cat = selectedCategory !== 'All' ? selectedCategory : undefined;
      const data = await livingService.getDiscussions(activeWorkspace.id, cat);
      setDiscussions(data);
    } catch (err: any) {
      console.error('Failed to load discussions:', err);
      setError(err?.response?.data?.message || 'Failed to load discussions');
    } finally {
      setIsLoading(false);
    }
  }, [activeWorkspace?.id, selectedCategory]);

  useEffect(() => {
    fetchDiscussions();
  }, [fetchDiscussions]);

  const loadDiscussionDetail = async (id: string) => {
    if (!activeWorkspace?.id) return;
    setIsDetailLoading(true);
    try {
      const topic = await livingService.getDiscussion(activeWorkspace.id, id);
      setActiveDiscussion(topic);
    } catch (err) {
      console.error('Failed to load discussion detail:', err);
    } finally {
      setIsDetailLoading(false);
    }
  };

  const handleCreateDiscussion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim() || !activeWorkspace?.id) return;

    setIsSubmitting(true);
    try {
      await livingService.createDiscussion(activeWorkspace.id, {
        title: newTitle.trim(),
        content: newContent.trim(),
        category: newCategory,
        isPinned: newIsPinned,
      });
      setIsCreateModalOpen(false);
      setNewTitle('');
      setNewContent('');
      setNewCategory('GENERAL');
      setNewIsPinned(false);
      await fetchDiscussions();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to create discussion topic');
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEditDiscussion = (topic: DiscussionTopic) => {
    setEditTitle(topic.title);
    setEditContent(topic.content);
    setEditCategory(topic.category || 'GENERAL');
    setEditIsPinned(!!topic.isPinned);
    setIsEditModalOpen(true);
  };

  const handleUpdateDiscussion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle.trim() || !editContent.trim() || !activeDiscussion || !activeWorkspace?.id) return;

    setIsSavingEdit(true);
    try {
      const updated = await livingService.updateDiscussion(activeWorkspace.id, activeDiscussion.id, {
        title: editTitle.trim(),
        content: editContent.trim(),
        category: editCategory,
        isPinned: editIsPinned,
      });
      setActiveDiscussion((prev) => (prev ? { ...prev, ...updated } : null));
      setDiscussions((prev) =>
        prev.map((d) => (d.id === activeDiscussion.id ? { ...d, ...updated } : d))
      );
      setIsEditModalOpen(false);
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to update discussion topic');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteDiscussion = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!window.confirm('Are you sure you want to delete this discussion topic?')) return;
    if (!activeWorkspace?.id) return;

    try {
      await livingService.deleteDiscussion(activeWorkspace.id, id);
      if (activeDiscussion?.id === id) {
        setActiveDiscussion(null);
      }
      await fetchDiscussions();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to delete discussion');
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || !activeDiscussion || !activeWorkspace?.id) return;

    setIsSubmittingComment(true);
    try {
      const comment = await livingService.addDiscussionComment(
        activeWorkspace.id,
        activeDiscussion.id,
        { content: commentText.trim() }
      );
      setCommentText('');
      // Update comments in activeDiscussion
      setActiveDiscussion((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          comments: [...(prev.comments || []), comment],
          commentsCount: (prev.commentsCount || 0) + 1,
        };
      });
      // Also update in list
      setDiscussions((prev) =>
        prev.map((d) =>
          d.id === activeDiscussion.id
            ? { ...d, commentsCount: (d.commentsCount || 0) + 1 }
            : d
        )
      );
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to post comment');
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!window.confirm('Delete this comment?')) return;
    if (!activeDiscussion || !activeWorkspace?.id) return;

    try {
      await livingService.deleteDiscussionComment(
        activeWorkspace.id,
        activeDiscussion.id,
        commentId
      );
      setActiveDiscussion((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          comments: (prev.comments || []).filter((c) => c.id !== commentId),
          commentsCount: Math.max(0, (prev.commentsCount || 1) - 1),
        };
      });
      setDiscussions((prev) =>
        prev.map((d) =>
          d.id === activeDiscussion.id
            ? { ...d, commentsCount: Math.max(0, (d.commentsCount || 1) - 1) }
            : d
        )
      );
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to delete comment');
    }
  };

  const filteredDiscussions = discussions.filter((d) => {
    const matchesSearch =
      d.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.content.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  const getCategoryBadgeVariant = (cat: string): 'danger' | 'warning' | 'success' | 'neutral' | 'primary' => {
    switch (cat.toUpperCase()) {
      case 'RULES':
        return 'danger';
      case 'EXPENSES':
        return 'warning';
      case 'SOCIAL':
        return 'success';
      case 'MAINTENANCE':
        return 'neutral';
      case 'IDEAS':
        return 'primary';
      default:
        return 'neutral';
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0] flex items-center gap-2">
            <MessageSquare className="w-6 h-6 text-[#234B3A] dark:text-[#8FAF9A]" />
            Household Discussions & Forum
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Share ideas, organize household decisions, discuss agreements, and comment in threads.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            icon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={() => fetchDiscussions()}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => setIsCreateModalOpen(true)}
          >
            New Topic
          </Button>
        </div>
      </div>

      {/* Categories & Search Filter Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-white dark:bg-[#1D2A23] p-3 rounded-xl border border-[#E3EAE4] dark:border-[#354A3D]">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          <Filter className="w-4 h-4 text-[#78847C] dark:text-[#B1BDB4] ml-1 mr-1 shrink-0" />
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                selectedCategory === cat
                  ? 'bg-[#234B3A] text-white dark:bg-[#8FAF9A] dark:text-[#18231E]'
                  : 'text-[#78847C] dark:text-[#B1BDB4] hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              {cat === 'All' ? 'All Topics' : cat}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#78847C] dark:text-[#B1BDB4]" />
          <input
            type="text"
            placeholder="Search discussions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] bg-white dark:bg-[#18231E] text-[#202B25] dark:text-[#F1F4F0] focus:outline-none focus:ring-1 focus:ring-[#234B3A]"
          />
        </div>
      </div>

      {/* Main Content Area: Split View if topic is selected */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Topics List */}
        <div className={activeDiscussion ? 'lg:col-span-5 space-y-3' : 'lg:col-span-12 space-y-3'}>
          {error && (
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 flex items-center gap-3 text-red-700 dark:text-red-400 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isLoading ? (
            <div className="p-12 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">
              Loading discussion topics...
            </div>
          ) : filteredDiscussions.length === 0 ? (
            <div className="p-12 text-center rounded-xl border border-dashed border-[#E3EAE4] dark:border-[#354A3D] bg-white/50 dark:bg-[#1D2A23]/50">
              <MessageSquare className="w-10 h-10 text-[#78847C] dark:text-[#B1BDB4] mx-auto mb-2 opacity-50" />
              <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">No topics found</p>
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-1">
                Start a new discussion or try changing your filters.
              </p>
            </div>
          ) : (
            filteredDiscussions.map((topic) => {
              const isSelected = activeDiscussion?.id === topic.id;
              const authorName = topic.author
                ? `${topic.author.firstName} ${topic.author.lastName}`
                : 'Roommate';

              return (
                <div
                  key={topic.id}
                  onClick={() => loadDiscussionDetail(topic.id)}
                  className={`p-4 rounded-xl border cursor-pointer transition-all ${
                    isSelected
                      ? 'border-[#234B3A] dark:border-[#8FAF9A] bg-[#234B3A]/5 dark:bg-[#8FAF9A]/10 shadow-sm'
                      : 'border-[#E3EAE4] dark:border-[#354A3D] bg-white dark:bg-[#1D2A23] hover:border-[#234B3A]/50 dark:hover:border-[#8FAF9A]/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      {topic.isPinned && (
                        <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-950/50 px-2 py-0.5 rounded-full">
                          <Pin className="w-3 h-3 fill-amber-600 dark:fill-amber-400" />
                          Pinned
                        </span>
                      )}
                      <Badge variant={getCategoryBadgeVariant(topic.category)}>
                        {topic.category}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="flex items-center gap-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                        <MessageSquare className="w-3.5 h-3.5" />
                        {topic.commentsCount ?? (topic.comments ? topic.comments.length : 0)}
                      </span>
                      <button
                        onClick={(e) => handleDeleteDiscussion(topic.id, e)}
                        title="Delete topic"
                        className="p-1 rounded text-[#78847C] hover:text-red-600 dark:text-[#B1BDB4] dark:hover:text-red-400 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0] mt-2">
                    {topic.title}
                  </h3>

                  <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-1 line-clamp-2 leading-relaxed">
                    {topic.content}
                  </p>

                  <div className="flex items-center justify-between text-[11px] text-[#78847C] dark:text-[#B1BDB4] mt-3 pt-2 border-t border-[#E3EAE4]/60 dark:border-[#354A3D]/60">
                    <span className="flex items-center gap-1">
                      <User className="w-3 h-3 text-[#234B3A] dark:text-[#8FAF9A]" />
                      {authorName}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(topic.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Column: Active Discussion Detail & Comment Thread */}
        {activeDiscussion && (
          <div className="lg:col-span-7 bg-white dark:bg-[#1D2A23] rounded-xl border border-[#E3EAE4] dark:border-[#354A3D] p-5 flex flex-col h-[750px] shadow-sm">
            {/* Header */}
            <div className="border-b border-[#E3EAE4] dark:border-[#354A3D] pb-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {activeDiscussion.isPinned && (
                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-950/50 px-2 py-0.5 rounded-full">
                      <Pin className="w-3 h-3 fill-amber-600 dark:fill-amber-400" />
                      Pinned
                    </span>
                  )}
                  <Badge variant={getCategoryBadgeVariant(activeDiscussion.category)}>
                    {activeDiscussion.category}
                  </Badge>
                </div>
                <div className="flex items-center gap-1.5">
                  {(currentUser?.id === activeDiscussion.authorId || isManager) && (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Edit2 className="w-3.5 h-3.5" />}
                      onClick={() => openEditDiscussion(activeDiscussion)}
                    >
                      Edit
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setActiveDiscussion(null)}
                  >
                    Close
                  </Button>
                </div>
              </div>

              <h2 className="text-xl font-extrabold text-[#202B25] dark:text-[#F1F4F0] mt-2">
                {activeDiscussion.title}
              </h2>

              <div className="flex items-center gap-3 text-xs text-[#78847C] dark:text-[#B1BDB4] mt-1.5">
                <span className="font-medium text-[#202B25] dark:text-[#F1F4F0]">
                  {activeDiscussion.author
                    ? `${activeDiscussion.author.firstName} ${activeDiscussion.author.lastName}`
                    : 'Roommate'}
                </span>
                <span>•</span>
                <span>{new Date(activeDiscussion.createdAt).toLocaleString()}</span>
              </div>

              <div className="mt-4 p-4 rounded-xl bg-[#F8FAF9] dark:bg-[#18231E] border border-[#E3EAE4] dark:border-[#354A3D] text-sm text-[#202B25] dark:text-[#F1F4F0] leading-relaxed whitespace-pre-line">
                {activeDiscussion.content}
              </div>
            </div>

            {/* Comment Thread List */}
            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" />
                Discussion Thread ({activeDiscussion.comments?.length || 0})
              </h4>

              {isDetailLoading ? (
                <div className="p-8 text-center text-xs text-[#78847C] dark:text-[#B1BDB4]">
                  Loading discussion comments...
                </div>
              ) : !activeDiscussion.comments || activeDiscussion.comments.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#78847C] dark:text-[#B1BDB4] bg-[#F8FAF9]/50 dark:bg-[#18231E]/30 rounded-xl border border-dashed border-[#E3EAE4] dark:border-[#354A3D]">
                  No comments yet. Be the first to share your thoughts!
                </div>
              ) : (
                activeDiscussion.comments.map((comment) => {
                  const author = comment.author
                    ? `${comment.author.firstName} ${comment.author.lastName}`
                    : 'Roommate';

                  return (
                    <div
                      key={comment.id}
                      className="p-3 rounded-xl bg-[#F8FAF9] dark:bg-[#18231E] border border-[#E3EAE4] dark:border-[#354A3D] space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                          {author}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                            {new Date(comment.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          <button
                            onClick={() => handleDeleteComment(comment.id)}
                            className="text-[#78847C] hover:text-red-600 dark:text-[#B1BDB4] dark:hover:text-red-400 transition-colors"
                            title="Delete comment"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-[#202B25] dark:text-[#F1F4F0] leading-relaxed whitespace-pre-line">
                        {comment.content}
                      </p>
                    </div>
                  );
                })
              )}
            </div>

            {/* Comment Form Input */}
            <form onSubmit={handleAddComment} className="border-t border-[#E3EAE4] dark:border-[#354A3D] pt-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Write a comment or response..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs rounded-xl border border-[#E3EAE4] dark:border-[#354A3D] bg-[#F8FAF9] dark:bg-[#18231E] text-[#202B25] dark:text-[#F1F4F0] focus:outline-none focus:ring-1 focus:ring-[#234B3A]"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!commentText.trim() || isSubmittingComment}
                  icon={<Send className="w-3.5 h-3.5" />}
                >
                  Post
                </Button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* New Topic Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create New Discussion Topic"
      >
        <form onSubmit={handleCreateDiscussion} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0] mb-1">
              Title *
            </label>
            <Input
              type="text"
              required
              placeholder="e.g. Quiet hours policy proposal"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0] mb-1">
                Category
              </label>
              <Select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
              >
                <option value="GENERAL">General</option>
                <option value="RULES">Rules & Policies</option>
                <option value="EXPENSES">Expenses & Utilities</option>
                <option value="SOCIAL">Social & Events</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="IDEAS">Suggestions & Ideas</option>
              </Select>
            </div>

            <div className="flex items-center pt-5">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newIsPinned}
                  onChange={(e) => setNewIsPinned(e.target.checked)}
                  className="rounded border-[#E3EAE4] text-[#234B3A] focus:ring-[#234B3A]"
                />
                Pin to top of list
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0] mb-1">
              Content / Details *
            </label>
            <textarea
              required
              rows={5}
              placeholder="Explain the topic, suggestion, or proposal in detail..."
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#E3EAE4] dark:border-[#354A3D] bg-white dark:bg-[#18231E] text-[#202B25] dark:text-[#F1F4F0] focus:outline-none focus:ring-1 focus:ring-[#234B3A]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E3EAE4] dark:border-[#354A3D]">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setIsCreateModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting || !newTitle.trim() || !newContent.trim()}
            >
              {isSubmitting ? 'Publishing...' : 'Publish Topic'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Topic Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title="Edit Discussion Topic"
      >
        <form onSubmit={handleUpdateDiscussion} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0] mb-1">
              Title *
            </label>
            <Input
              type="text"
              required
              placeholder="e.g. Quiet hours policy proposal"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0] mb-1">
                Category
              </label>
              <Select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
              >
                <option value="GENERAL">General</option>
                <option value="RULES">Rules & Policies</option>
                <option value="EXPENSES">Expenses & Utilities</option>
                <option value="SOCIAL">Social & Events</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="IDEAS">Suggestions & Ideas</option>
              </Select>
            </div>

            <div className="flex items-center pt-5">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editIsPinned}
                  onChange={(e) => setEditIsPinned(e.target.checked)}
                  className="rounded border-[#E3EAE4] text-[#234B3A] focus:ring-[#234B3A]"
                />
                Pin to top of list
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0] mb-1">
              Content / Details *
            </label>
            <textarea
              required
              rows={5}
              placeholder="Explain the topic, suggestion, or proposal in detail..."
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#E3EAE4] dark:border-[#354A3D] bg-white dark:bg-[#18231E] text-[#202B25] dark:text-[#F1F4F0] focus:outline-none focus:ring-1 focus:ring-[#234B3A]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E3EAE4] dark:border-[#354A3D]">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setIsEditModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSavingEdit || !editTitle.trim() || !editContent.trim()}
            >
              {isSavingEdit ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
