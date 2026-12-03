import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Building2, CheckCircle2, Home, RefreshCw, Search, XCircle } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useData } from '../../contexts/DataContext';
import { useAuth } from '../../contexts/AuthContext';
import { ApiError } from '../../services/apiClient';
import { getWorkspaceDashboardPath } from '../../services/workspaceCreationFlow';
import { refreshAndSelectWorkspace } from '../../services/workspaceActivationFlow';
import {
  workspaceDiscoveryService,
  getJoinRequestAction,
  type DiscoverySort,
  type DiscoverableWorkspaceType,
  type JoinRequestRecord,
  type PublicWorkspaceDetails,
  type PublicWorkspaceSummary,
} from '../../services/workspaceDiscoveryService';

interface WorkspaceDiscoveryPageProps {
  type: DiscoverableWorkspaceType;
}

const PAGE_SIZE = 12;

function statusVariant(status: JoinRequestRecord['status']): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'APPROVED') return 'success';
  if (status === 'PENDING') return 'warning';
  if (status === 'REJECTED') return 'danger';
  return 'neutral';
}

function readableStatus(status: JoinRequestRecord['status']): string {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export const WorkspaceDiscoveryPage: React.FC<WorkspaceDiscoveryPageProps> = ({ type }) => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { workspaces, refreshWorkspaces, switchWorkspace } = useData();
  const expectedJourney = type === 'LIVING' ? 'LIVING_MEMBER' : 'BUILDINGS_MEMBER';
  const isJourneyAllowed = currentUser?.onboardingJourney === expectedJourney;
  const title = type === 'LIVING' ? 'Find a shared home' : 'Find a building community';
  const description = type === 'LIVING'
    ? 'Explore Living workspaces that have chosen to be discoverable.'
    : 'Explore Buildings workspaces that have chosen to be discoverable.';
  const Icon = type === 'LIVING' ? Home : Building2;
  const initialSort = searchParams.get('sort');
  const initialPage = Number(searchParams.get('page'));

  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [sort, setSort] = useState<DiscoverySort>(initialSort === 'NAME_ASC' || initialSort === 'NAME_DESC' ? initialSort : 'NEWEST');
  const [page, setPage] = useState(Number.isInteger(initialPage) && initialPage >= 1 && initialPage <= 10000 ? initialPage : 1);
  const [items, setItems] = useState<PublicWorkspaceSummary[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const discoverySequence = useRef(0);

  const [joinRequests, setJoinRequests] = useState<JoinRequestRecord[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(true);
  const [requestsError, setRequestsError] = useState('');
  const [requestsRetry, setRequestsRetry] = useState(0);
  const [selectedWorkspace, setSelectedWorkspace] = useState<PublicWorkspaceSummary | null>(null);
  const [publicDetails, setPublicDetails] = useState<PublicWorkspaceDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState('');
  const [actionState, setActionState] = useState<'submit' | 'cancel' | 'access' | 'open' | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const detailsSequence = useRef(0);

  useEffect(() => {
    if (isJourneyAllowed) return;
    const destination = currentUser?.onboardingJourney === 'LIVING_MEMBER'
      ? '/app/living/discovery'
      : currentUser?.onboardingJourney === 'BUILDINGS_MEMBER'
        ? '/app/buildings/discovery'
        : '/welcome';
    navigate(destination, { replace: true });
  }, [currentUser?.onboardingJourney, isJourneyAllowed, navigate]);

  useEffect(() => {
    if (!isJourneyAllowed) return;
    const sequence = ++discoverySequence.current;
    const timer = window.setTimeout(() => {
      setIsLoading(true);
      setLoadError('');
      void workspaceDiscoveryService.discover({
        type,
        ...(search.trim() ? { search: search.trim() } : {}),
        page,
        limit: PAGE_SIZE,
        sort,
      }).then((result) => {
        if (discoverySequence.current !== sequence) return;
        setItems(result.workspaces);
        setPagination(result.pagination);
      }).catch((error: unknown) => {
        if (discoverySequence.current !== sequence) return;
        setLoadError(error instanceof Error ? error.message : 'Workspaces could not be loaded.');
      }).finally(() => {
        if (discoverySequence.current === sequence) setIsLoading(false);
      });
    }, search.trim() ? 250 : 0);

    return () => {
      window.clearTimeout(timer);
      if (discoverySequence.current === sequence) discoverySequence.current += 1;
    };
  }, [type, search, page, sort, retryCount, isJourneyAllowed]);

  const loadOwnRequests = useCallback(async (): Promise<boolean> => {
    setRequestsLoading(true);
    setRequestsError('');
    try {
      const requests = await workspaceDiscoveryService.listMyJoinRequests();
      setJoinRequests(requests);
      return true;
    } catch (error) {
      setRequestsError(error instanceof Error ? error.message : 'Your join request status could not be loaded.');
      return false;
    } finally {
      setRequestsLoading(false);
    }
  }, []);

  useEffect(() => { if (isJourneyAllowed) void loadOwnRequests(); }, [loadOwnRequests, requestsRetry, isJourneyAllowed]);

  const requestByWorkspace = useMemo(() => {
    const byWorkspace = new Map<string, JoinRequestRecord>();
    for (const request of joinRequests) {
      if (!byWorkspace.has(request.workspace.id)) byWorkspace.set(request.workspace.id, request);
    }
    return byWorkspace;
  }, [joinRequests]);

  const activeMembership = selectedWorkspace
    ? workspaces.find((workspace) => workspace.id === selectedWorkspace.id) ?? null
    : null;
  const selectedRequest = selectedWorkspace ? requestByWorkspace.get(selectedWorkspace.id) ?? null : null;
  const displayedDetails = publicDetails ?? selectedWorkspace;
  const requestAction = displayedDetails ? getJoinRequestAction({
    allowJoinRequests: displayedDetails.allowJoinRequests,
    hasActiveMembership: Boolean(activeMembership),
    requestStatus: selectedRequest?.status ?? null,
  }) : null;

  const openDetails = (workspace: PublicWorkspaceSummary) => {
    const sequence = ++detailsSequence.current;
    setSelectedWorkspace(workspace);
    setPublicDetails(null);
    setDetailsError('');
    setActionError('');
    setActionMessage('');
    setDetailsLoading(true);
    void workspaceDiscoveryService.getPublicDetails(workspace.id).then((details) => {
      if (detailsSequence.current === sequence) setPublicDetails(details);
    }).catch((error: unknown) => {
      if (detailsSequence.current === sequence) setDetailsError(error instanceof Error ? error.message : 'Workspace details could not be loaded.');
    }).finally(() => {
      if (detailsSequence.current === sequence) setDetailsLoading(false);
    });
  };

  const closeDetails = () => {
    detailsSequence.current += 1;
    setSelectedWorkspace(null);
    setPublicDetails(null);
    setActionError('');
    setActionMessage('');
  };

  const updateRequest = (updated: JoinRequestRecord) => {
    setJoinRequests((previous) => [updated, ...previous.filter((request) => request.id !== updated.id)]);
  };

  const handleRequestAccess = async () => {
    if (!displayedDetails || actionState || requestsLoading || requestsError) return;
    setActionState('submit');
    setActionError('');
    setActionMessage('');
    try {
      const request = await workspaceDiscoveryService.submitJoinRequest(displayedDetails.id);
      updateRequest(request);
      setActionMessage(`Your request status is ${readableStatus(request.status)}.`);
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 409) {
        const refreshed = await loadOwnRequests();
        if (refreshed) {
          setActionMessage('The backend reports an existing or conflicting request. Your request status has been refreshed.');
        } else {
          setActionError(error.message);
        }
      } else {
        setActionError(error instanceof Error ? error.message : 'Your request could not be submitted.');
      }
    } finally {
      setActionState(null);
    }
  };

  const handleCancelRequest = async () => {
    if (!selectedRequest || selectedRequest.status !== 'PENDING' || actionState) return;
    setActionState('cancel');
    setActionError('');
    setActionMessage('');
    try {
      const request = await workspaceDiscoveryService.cancelJoinRequest(selectedRequest.id);
      updateRequest(request);
      setActionMessage(`Your request status is ${readableStatus(request.status)}.`);
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 409) {
        const refreshed = await loadOwnRequests();
        if (refreshed) setActionMessage('This request is no longer pending. Its status has been refreshed.');
        else setActionError(error.message);
      } else {
        setActionError(error instanceof Error ? error.message : 'Your request could not be cancelled.');
      }
    } finally {
      setActionState(null);
    }
  };

  const activateWorkspace = async (workspaceId: string) => {
    const membership = await refreshAndSelectWorkspace(workspaceId, undefined, {
      refresh: refreshWorkspaces,
      select: switchWorkspace,
    });
    navigate(getWorkspaceDashboardPath(membership), { replace: true });
  };

  const handleOpenWorkspace = async () => {
    if (!activeMembership || actionState) return;
    setActionState('open');
    setActionError('');
    try {
      await activateWorkspace(activeMembership.id);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Workspace access could not be refreshed.');
    } finally {
      setActionState(null);
    }
  };

  const handleRefreshApprovedAccess = async () => {
    if (!selectedRequest || selectedRequest.status !== 'APPROVED' || actionState) return;
    setActionState('access');
    setActionError('');
    setActionMessage('');
    try {
      await activateWorkspace(selectedRequest.workspace.id);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Approved workspace access could not be loaded.');
    } finally {
      setActionState(null);
    }
  };

  const changePage = (nextPage: number) => {
    setPage(nextPage);
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set('page', String(nextPage));
      if (search.trim()) next.set('search', search.trim()); else next.delete('search');
      next.set('sort', sort);
      return next;
    });
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to="/app" className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-[#234B3A] hover:underline focus:outline-none focus:ring-2 focus:ring-[#234B3A]/30 dark:text-[#8FAF9A]">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to app
          </Link>
          <p className="text-xs font-bold uppercase tracking-[.15em] text-[#78847C] dark:text-[#B1BDB4]">Nestora {type === 'LIVING' ? 'Living' : 'Buildings'}</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0] sm:text-3xl">{title}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#78847C] dark:text-[#B1BDB4]">{description}</p>
        </div>
      </header>

      <Card className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-end">
          <Input label="Search workspaces" placeholder={type === 'LIVING' ? 'Search shared homes' : 'Search building communities'} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} leftIcon={<Search className="h-4 w-4" aria-hidden="true" />} />
          <Select label="Sort by" value={sort} onChange={(event) => { setSort(event.target.value as DiscoverySort); setPage(1); }} options={[
            { value: 'NEWEST', label: 'Newest' },
            { value: 'NAME_ASC', label: 'Name A–Z' },
            { value: 'NAME_DESC', label: 'Name Z–A' },
          ]} />
        </div>
        <div className="flex flex-col gap-2 border-t border-[#E3EAE4] pt-3 dark:border-[#354A3D] sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Only workspaces made discoverable by their administrators appear here.</p>
          <Button variant="ghost" size="sm" isLoading={requestsLoading} onClick={() => setRequestsRetry((count) => count + 1)} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh request status</Button>
        </div>
      </Card>

      {requestsError && <div role="alert" className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between">
        <span>Your request statuses could not be loaded. You can browse, but request actions are paused until status is refreshed.</span>
        <Button variant="outline" size="sm" onClick={() => setRequestsRetry((count) => count + 1)} isLoading={requestsLoading} icon={<RefreshCw className="h-4 w-4" />}>Retry statuses</Button>
      </div>}

      {loadError && <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-800 dark:bg-red-950/30">
        <AlertCircle className="mx-auto h-6 w-6 text-red-600 dark:text-red-300" aria-hidden="true" />
        <p className="mt-2 font-semibold text-red-800 dark:text-red-200">Workspaces could not be loaded</p>
        <p className="mt-1 text-sm text-red-700 dark:text-red-300">{loadError}</p>
        <Button className="mt-4" variant="outline" onClick={() => setRetryCount((count) => count + 1)} icon={<RefreshCw className="h-4 w-4" />}>Retry</Button>
      </div>}

      {isLoading ? <div role="status" className="rounded-2xl border border-[#E3EAE4] bg-white p-8 text-center text-sm text-[#78847C] shadow-sm dark:border-[#354A3D] dark:bg-[#26372E] dark:text-[#B1BDB4]">Loading discoverable workspaces…</div> : !loadError && items.length === 0 ? (
        <Card className="py-12 text-center">
          <Icon className="mx-auto h-9 w-9 text-[#8FAF9A]" aria-hidden="true" />
          <h2 className="mt-4 text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">No discoverable workspaces found</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#78847C] dark:text-[#B1BDB4]">{search.trim() ? 'Try another search term.' : 'There are no workspaces available in this discovery journey right now.'}</p>
        </Card>
      ) : !loadError && <>
        <div aria-live="polite" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((workspace) => {
            const membership = workspaces.find((item) => item.id === workspace.id);
            const request = requestByWorkspace.get(workspace.id);
            const WorkspaceIcon = workspace.type === 'LIVING' ? Home : Building2;
            return <Card key={workspace.id} className="flex h-full flex-col gap-4 transition hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E7EFE8] text-[#234B3A] dark:bg-[#354A3D] dark:text-[#8FAF9A]"><WorkspaceIcon className="h-5 w-5" aria-hidden="true" /></span>
                  <div className="min-w-0">
                    <h2 className="break-words text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">{workspace.name}</h2>
                    <p className="mt-1 text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4]">Nestora {workspace.type === 'LIVING' ? 'Living' : 'Buildings'}</p>
                  </div>
                </div>
                {membership ? <Badge variant="success" size="sm">Active member</Badge> : request ? <Badge variant={statusVariant(request.status)} size="sm">{readableStatus(request.status)}</Badge> : null}
              </div>
              <p className="min-h-12 flex-1 text-sm leading-6 text-[#78847C] dark:text-[#B1BDB4]">{workspace.description || 'No public description provided.'}</p>
              <div className="flex items-center justify-between gap-3 border-t border-[#E3EAE4] pt-3 dark:border-[#354A3D]">
                <span className={`text-xs font-semibold ${workspace.allowJoinRequests ? 'text-[#234B3A] dark:text-[#8FAF9A]' : 'text-[#78847C] dark:text-[#B1BDB4]'}`}>{workspace.allowJoinRequests ? 'Requests open' : 'Requests closed'}</span>
                <Button variant="outline" size="sm" onClick={() => openDetails(workspace)}>View details</Button>
              </div>
            </Card>;
          })}
        </div>
        {pagination.totalPages > 1 && <nav aria-label="Workspace search results pages" className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-[#E3EAE4] bg-white p-4 shadow-sm dark:border-[#354A3D] dark:bg-[#26372E] sm:flex-row">
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4]">Page {pagination.page} of {pagination.totalPages} · {pagination.total} workspaces</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1 || isLoading} onClick={() => changePage(Math.max(1, page - 1))} icon={<ArrowLeft className="h-4 w-4" />}>Previous</Button>
            <Button variant="outline" size="sm" disabled={page >= pagination.totalPages || isLoading} onClick={() => changePage(Math.min(pagination.totalPages, page + 1))} icon={<ArrowRight className="h-4 w-4" />} iconPosition="right">Next</Button>
          </div>
        </nav>}
      </>}

      <Modal isOpen={Boolean(selectedWorkspace)} onClose={closeDetails} title={displayedDetails?.name ?? 'Workspace details'} description="Public workspace information" size="md">
        {detailsLoading && <p role="status" className="py-8 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading public workspace details…</p>}
        {detailsError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300"><p>{detailsError}</p><Button variant="outline" size="sm" className="mt-3" onClick={() => selectedWorkspace && openDetails(selectedWorkspace)} icon={<RefreshCw className="h-4 w-4" />}>Retry details</Button></div>}
        {!detailsLoading && !detailsError && displayedDetails && <div className="space-y-5">
          <div className="flex items-center gap-3 rounded-xl bg-[#F3F5F2] p-4 dark:bg-[#1D2A23]"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E7EFE8] text-[#234B3A] dark:bg-[#354A3D] dark:text-[#8FAF9A]">{displayedDetails.type === 'LIVING' ? <Home className="h-5 w-5" aria-hidden="true" /> : <Building2 className="h-5 w-5" aria-hidden="true" />}</span><div><p className="font-bold text-[#202B25] dark:text-[#F1F4F0]">Nestora {displayedDetails.type === 'LIVING' ? 'Living' : 'Buildings'}</p><p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Public workspace details</p></div></div>
          <div><h3 className="text-xs font-bold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">About</h3><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#202B25] dark:text-[#F1F4F0]">{displayedDetails.description || 'No public description provided.'}</p></div>
          <div className="flex items-start gap-2 rounded-xl border border-[#E3EAE4] p-3 text-sm dark:border-[#354A3D]">{displayedDetails.allowJoinRequests ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#234B3A] dark:text-[#8FAF9A]" aria-hidden="true" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#78847C] dark:text-[#B1BDB4]" aria-hidden="true" />}<span className="text-[#202B25] dark:text-[#F1F4F0]">{displayedDetails.allowJoinRequests ? 'This workspace is accepting join requests.' : 'This workspace is not accepting join requests.'}</span></div>

          {activeMembership && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">Your active membership is available for this workspace.</div>}
          {!activeMembership && selectedRequest && <div className="space-y-3 rounded-xl border border-[#E3EAE4] p-4 dark:border-[#354A3D]">
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">Your request</span><Badge variant={statusVariant(selectedRequest.status)}>{readableStatus(selectedRequest.status)}</Badge></div>
            <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Submitted {formatDate(selectedRequest.createdAt)}</p>
            {selectedRequest.status === 'REJECTED' && selectedRequest.rejectionReason && <p className="text-sm text-[#78847C] dark:text-[#B1BDB4]">Response: {selectedRequest.rejectionReason}</p>}
            {requestAction === 'CANCEL_REQUEST' && <Button variant="outline" size="sm" disabled={Boolean(actionState)} isLoading={actionState === 'cancel'} onClick={handleCancelRequest}>Cancel request</Button>}
            {requestAction === 'REFRESH_ACCESS' && <Button size="sm" disabled={Boolean(actionState)} isLoading={actionState === 'access'} onClick={handleRefreshApprovedAccess} icon={<RefreshCw className="h-4 w-4" />}>Refresh workspace access</Button>}
          </div>}

          {actionError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300">{actionError}</p>}
          {actionMessage && <p role="status" className="rounded-xl border border-[#E3EAE4] bg-[#F3F5F2] p-3 text-sm text-[#234B3A] dark:border-[#354A3D] dark:bg-[#1D2A23] dark:text-[#B1C9B6]">{actionMessage}</p>}

          <div className="flex flex-col-reverse gap-2 border-t border-[#E3EAE4] pt-4 dark:border-[#354A3D] sm:flex-row sm:justify-end">
            <Button variant="outline" disabled={Boolean(actionState)} onClick={closeDetails}>Close</Button>
            {requestAction === 'OPEN_WORKSPACE' && <Button disabled={Boolean(actionState)} isLoading={actionState === 'open'} onClick={handleOpenWorkspace} icon={<ArrowRight className="h-4 w-4" />} iconPosition="right">Open workspace</Button>}
            {requestAction === 'SUBMIT_REQUEST' && <Button disabled={Boolean(actionState) || requestsLoading || Boolean(requestsError)} isLoading={actionState === 'submit'} onClick={handleRequestAccess}>{requestsLoading ? 'Checking request status…' : selectedRequest ? 'Request to join again' : 'Request to join'}</Button>}
            {requestAction === 'REQUESTS_CLOSED' && <span className="self-center text-sm font-semibold text-[#78847C] dark:text-[#B1BDB4]">Join requests closed</span>}
          </div>
          {requestsError && !activeMembership && <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Refresh your request statuses above before submitting another request.</p>}
        </div>}
      </Modal>
    </div>
  );
};
