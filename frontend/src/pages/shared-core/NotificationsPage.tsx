import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Filter,
  Sparkles,
  Receipt,
  Wrench,
  CheckSquare,
  Megaphone,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Tabs } from '../../components/ui/Tabs';
import { useData } from '../../contexts/DataContext';
import { canAccessWorkspacePath } from '../../services/workspaceNavigation';
import { getNotificationDestination } from '../../services/notificationNavigation';
import { useProviderNavigationAccess } from '../../hooks/useProviderNavigationAccess';

export const NotificationsPage: React.FC = () => {
  const { notifications, markNotificationRead, markAllNotificationsRead, activeWorkspace, workspaces, switchWorkspace, currentUser } = useData();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('ALL');
  const [navigationError, setNavigationError] = useState<string | null>(null);
  const providerNavigation = useProviderNavigationAccess(currentUser?.id);

  const openNotification = async (item: typeof notifications[number]) => {
    setNavigationError(null);
    const destination = getNotificationDestination(item.type ?? item.category, item.workspaceType, item.dedupeKey);
    if (!destination) {
      setNavigationError('This notification does not include a destination that is still available.');
      return;
    }
    const providerDestination = destination.startsWith('/app/provider');
    if (providerDestination && !providerNavigation.available) {
      setNavigationError('The provider workspace is no longer available to this account.');
      return;
    }
    const destinationWorkspace = item.workspaceId ? workspaces.find((workspace) => workspace.id === item.workspaceId) : activeWorkspace;
    if (!providerDestination && item.workspaceId && !destinationWorkspace) {
        setNavigationError('The notification’s workspace is no longer available to this account.');
        return;
    }
    if (!providerDestination && !canAccessWorkspacePath(destination, destinationWorkspace)) {
      setNavigationError('You no longer have access to the page related to this notification.');
      return;
    }
    if (!providerDestination && item.workspaceId && item.workspaceId !== activeWorkspace?.id) {
      try {
        await switchWorkspace(item.workspaceId);
      } catch {
        setNavigationError('Could not open the notification’s workspace. It may no longer be accessible.');
        return;
      }
    }
    await markNotificationRead(item.id);
    navigate(destination);
  };

  const filtered = notifications.filter((n) => {
    if (activeTab === 'ALL') return true;
    if (activeTab === 'UNREAD') return !n.read;
    return n.category === activeTab;
  });

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'COMMUNITY':
        return <Megaphone className="w-4 h-4 text-sky-600 dark:text-sky-400" />;
      case 'FINANCIAL':
        return <Receipt className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
      case 'TASK':
        return <CheckSquare className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      case 'MAINTENANCE':
        return <Wrench className="w-4 h-4 text-rose-600 dark:text-rose-400" />;
      case 'INTELLIGENCE':
        return <Sparkles className="w-4 h-4 text-[#D9A66F]" />;
      default:
        return <Bell className="w-4 h-4 text-[#234B3A] dark:text-[#8FAF9A]" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Notifications & Activity Stream
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Centralized alerts, updates, maintenance dispatches, and intelligence notices
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          icon={<CheckCheck className="w-4 h-4" />}
          onClick={markAllNotificationsRead}
        >
          Mark All as Read
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          activeTab={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'ALL', label: 'All Alerts', count: notifications.length },
            { id: 'UNREAD', label: 'Unread', count: notifications.filter((n) => !n.read).length },
            { id: 'COMMUNITY', label: 'Community' },
            { id: 'FINANCIAL', label: 'Financial' },
            { id: 'TASK', label: 'Tasks' },
            { id: 'MAINTENANCE', label: 'Maintenance' },
            { id: 'INTELLIGENCE', label: 'Intelligence' },
          ]}
        />
      </div>
      {navigationError && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">{navigationError}</p>}

      <Card padding="none" className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">
            No notifications in this category.
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className={`p-4 sm:p-5 flex items-start justify-between gap-4 transition-colors ${
                !item.read
                  ? 'bg-[#E7EFE8]/30 dark:bg-[#354A3D]/20'
                  : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.02]'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                  {getCategoryIcon(item.category)}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <button type="button" className="text-left text-sm font-bold text-[#202B25] dark:text-[#F1F4F0] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234B3A]" onClick={() => void openNotification(item)}>
                      {item.title}
                    </button>
                    {!item.read && (
                      <span className="w-2 h-2 rounded-full bg-[#234B3A] dark:bg-[#8FAF9A]" />
                    )}
                  </div>
                  <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] max-w-xl">
                    {item.message}
                  </p>
                  <div className="flex items-center gap-3 text-[11px] text-[#78847C] dark:text-[#B1BDB4] pt-1">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {item.timestamp}
                    </span>
                    <span>•</span>
                    <Badge variant="neutral" size="sm">{item.category}</Badge>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!item.read && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => markNotificationRead(item.id)}
                  >
                    Dismiss
                  </Button>
                )}
                {getNotificationDestination(item.type ?? item.category, item.workspaceType, item.dedupeKey) && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<ArrowRight className="w-3.5 h-3.5" />}
                    iconPosition="right"
                    onClick={() => void openNotification(item)}
                  >
                    View
                  </Button>
                )}
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
};
