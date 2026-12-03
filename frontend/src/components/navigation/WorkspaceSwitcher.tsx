import React, { useEffect, useRef, useState } from 'react';
import { Building2, Check, ChevronDown, Home, Layers, Loader2, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../ui/Button';
import { useData } from '../../contexts/DataContext';

const dashboardPath = (type: 'LIVING' | 'BUILDING') => type === 'LIVING' ? '/app/living' : '/app/buildings';
const workspaceTypeLabel = (type: 'LIVING' | 'BUILDING') => type === 'LIVING' ? 'Living workspace' : 'Buildings workspace';

export const WorkspaceSwitcher: React.FC = () => {
  const {
    workspaces,
    activeWorkspace,
    switchWorkspace,
    isWorkspaceListLoading,
    refreshWorkspaces,
    workspaceDataErrors,
  } = useData();
  const [isOpen, setIsOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const workspaceLoadFailed = workspaceDataErrors.includes('Workspace memberships or active access could not be loaded.');

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = async (workspace: (typeof workspaces)[number]) => {
    if (workspace.id === activeWorkspace?.id) {
      setIsOpen(false);
      navigate(dashboardPath(workspace.type));
      return;
    }
    if (switchingId) return;
    setSwitchingId(workspace.id);
    setSwitchError(null);
    try {
      await switchWorkspace(workspace.id);
      setIsOpen(false);
      navigate(dashboardPath(workspace.type), { replace: true });
    } catch {
      setSwitchError(`Nestora could not confirm access to ${workspace.name}. The current workspace data was cleared. Retry or refresh your workspace access.`);
    } finally {
      setSwitchingId(null);
    }
  };

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setRefreshError(null);
    try {
      await refreshWorkspaces();
    } catch (error) {
      setRefreshError(error instanceof Error ? error.message : 'Workspace access could not be refreshed.');
    } finally {
      setIsRefreshing(false);
    }
  };

  if (isWorkspaceListLoading && workspaces.length === 0) {
    return <div role="status" className="flex items-center gap-2 rounded-xl border border-[#E3EAE4] bg-white p-3 text-xs text-[#78847C] dark:border-[#354A3D] dark:bg-[#26372E] dark:text-[#B1BDB4]"><Loader2 className="h-4 w-4 animate-spin" />Loading workspace access…</div>;
  }

  if (!activeWorkspace && workspaces.length === 0) {
    return <div className="space-y-3 rounded-xl border border-[#E3EAE4] bg-white p-3 dark:border-[#354A3D] dark:bg-[#26372E]">
      {workspaceLoadFailed || refreshError ? <p role="alert" className="text-xs text-red-700 dark:text-red-300">{refreshError || 'Workspace access could not be loaded.'}</p> : <p role="note" className="text-xs leading-5 text-[#78847C] dark:text-[#B1BDB4]">No active workspace memberships are available for this account.</p>}
      <Button type="button" variant="outline" size="sm" className="w-full justify-center" onClick={() => void handleRefresh()} disabled={isRefreshing || isWorkspaceListLoading} isLoading={isRefreshing} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh workspace access</Button>
      <Button type="button" variant="ghost" size="sm" className="w-full justify-start" onClick={() => navigate('/app/workspaces')} icon={<Layers className="h-3.5 w-3.5" />}>Workspace hub</Button>
    </div>;
  }

  return <div className="relative" ref={dropdownRef}>
    <button
      type="button"
      aria-expanded={isOpen}
      aria-controls="workspace-switcher-menu"
      onClick={() => setIsOpen((open) => !open)}
      className="group flex w-full items-center justify-between rounded-xl border border-[#E3EAE4] bg-white p-2.5 text-left transition-all hover:bg-[#F3F5F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234B3A] dark:border-[#354A3D] dark:bg-[#26372E] dark:hover:bg-[#304338]"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E7EFE8] text-[#234B3A] dark:bg-[#354A3D] dark:text-[#B1C9B6]">{activeWorkspace?.type === 'LIVING' ? <Home className="h-4 w-4" aria-hidden="true" /> : activeWorkspace?.type === 'BUILDING' ? <Building2 className="h-4 w-4" aria-hidden="true" /> : <Layers className="h-4 w-4" aria-hidden="true" />}</div>
        <div className="min-w-0 truncate">
          <p className="truncate text-xs font-bold text-[#202B25] group-hover:text-[#234B3A] dark:text-[#F1F4F0] dark:group-hover:text-[#8FAF9A]">{activeWorkspace?.name || 'Select a workspace'}</p>
          {activeWorkspace && <span className="block truncate text-[10px] font-medium text-[#78847C] dark:text-[#B1BDB4]">{workspaceTypeLabel(activeWorkspace.type)} · {activeWorkspace.role.replace(/_/g, ' ')}</span>}
        </div>
      </div>
      <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 text-[#78847C] transition-transform dark:text-[#B1BDB4] ${isOpen ? 'rotate-180' : ''}`} />
    </button>

    {isOpen && <div id="workspace-switcher-menu" className="absolute left-0 top-full z-50 mt-1.5 w-full rounded-xl border border-[#E3EAE4] bg-white p-1.5 shadow-xl dark:border-[#354A3D] dark:bg-[#26372E]">
      <div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">Your Workspaces</div>
      <div className="space-y-1">
        {workspaces.map((workspace) => {
          const isCurrent = workspace.id === activeWorkspace?.id;
          const Icon = workspace.type === 'LIVING' ? Home : Building2;
          return <button key={workspace.id} type="button" aria-current={isCurrent ? 'true' : undefined} disabled={Boolean(switchingId)} onClick={() => void handleSelect(workspace)} className={`flex w-full items-center justify-between rounded-lg p-2 text-left text-xs transition-colors disabled:cursor-wait disabled:opacity-60 ${isCurrent ? 'bg-[#E7EFE8] font-semibold text-[#234B3A] dark:bg-[#354A3D] dark:text-[#8FAF9A]' : 'text-[#202B25] hover:bg-black/5 dark:text-[#F1F4F0] dark:hover:bg-white/5'}`}>
            <span className="flex min-w-0 items-center gap-2.5"><Icon className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="min-w-0"><span className="block truncate font-medium">{workspace.name}</span><span className="block truncate text-[10px] text-[#78847C] dark:text-[#B1BDB4]">{workspaceTypeLabel(workspace.type)} · {workspace.role.replace(/_/g, ' ')}</span></span></span>
            {switchingId === workspace.id ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Switching workspace" /> : isCurrent ? <Check className="h-4 w-4 shrink-0" aria-label="Current workspace" /> : null}
          </button>;
        })}
      </div>
      {switchError && <div role="alert" className="mt-2 space-y-2 border-t border-[#E3EAE4] px-2 pt-2 text-xs text-red-700 dark:border-[#354A3D] dark:text-red-300"><p>{switchError}</p>{refreshError && <p>{refreshError}</p>}<Button type="button" variant="outline" size="sm" className="w-full justify-center" onClick={() => void handleRefresh()} disabled={isRefreshing || isWorkspaceListLoading} isLoading={isRefreshing}>Refresh workspace access</Button></div>}
      <div className="mt-1.5 border-t border-[#E3EAE4] pt-1.5 dark:border-[#354A3D]"><button type="button" onClick={() => { setIsOpen(false); navigate('/app/workspaces'); }} className="flex w-full items-center gap-2 rounded-lg p-2 text-xs font-medium text-[#234B3A] transition-colors hover:bg-black/5 dark:text-[#8FAF9A] dark:hover:bg-white/5"><Layers className="h-3.5 w-3.5" /><span>Workspaces</span></button></div>
    </div>}
  </div>;
};
