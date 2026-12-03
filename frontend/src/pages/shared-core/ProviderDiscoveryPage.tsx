import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Building2, Check, ChevronLeft, ChevronRight, Home, RefreshCw, Search, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { providerService, type ProviderAssignment, type ProviderProfile, type ProviderWorkspace } from '../../services/providerService';
import { submitSelectedProviderRequests, toggleProviderWorkspaceSelection } from '../../services/providerDiscovery';

const PAGE_SIZE = 50;

export const ProviderDiscoveryPage: React.FC = () => {
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [workspaces, setWorkspaces] = useState<ProviderWorkspace[]>([]);
  const [selectedWorkspaces, setSelectedWorkspaces] = useState<Map<string, ProviderWorkspace>>(new Map());
  const [assignments, setAssignments] = useState<ProviderAssignment[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [requestMessage, setRequestMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (page = 1, query = search) => {
    setIsLoading(true);
    setError(null);
    try {
      const [loadedProfile, results, currentAssignments] = await Promise.all([
        providerService.getProfile(),
        // Omitting `type` lets providers discover eligible workspaces of both types.
        providerService.discoverWorkspaces({ ...(query ? { search: query } : {}), page, limit: PAGE_SIZE }),
        providerService.getMyAssignments(),
      ]);
      setProfile(loadedProfile);
      setWorkspaces(results.workspaces);
      setPagination(results.pagination);
      setAssignments(currentAssignments);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Eligible workspaces could not be loaded.');
    } finally {
      setIsLoading(false);
    }
  }, [search]);

  useEffect(() => { void load(1); }, [load]);

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const query = searchDraft.trim();
    if (query.length === 1) {
      setError('Search must contain at least 2 characters, or be left empty.');
      return;
    }
    setSearch(query);
    void load(1, query);
  };

  const latestStatus = (workspaceId: string) => assignments.find((item) => item.workspaceId === workspaceId)?.status;
  const isRequestActive = (workspaceId: string) => {
    const status = latestStatus(workspaceId);
    return status === 'PENDING' || status === 'APPROVED';
  };

  const toggleWorkspace = (workspace: ProviderWorkspace) => {
    if (isRequestActive(workspace.id)) return;
    setSelectedWorkspaces((current) => toggleProviderWorkspaceSelection(current, workspace));
  };

  const submitRequests = async () => {
    if (!profile?.isActive || isSubmitting || selectedWorkspaces.size === 0) return;
    if (requestMessage.trim().length > 1000) {
      setSubmissionError('The request message must be 1,000 characters or fewer.');
      return;
    }
    setIsSubmitting(true);
    setSubmissionError(null);
    setNotice(null);
    const selected = [...selectedWorkspaces.values()];
    const results = await submitSelectedProviderRequests(selectedWorkspaces, providerService.requestAssignment, requestMessage.trim() || undefined);
    const submitted = results.filter((result) => result.status === 'fulfilled').length;
    const failedNames = selected.filter((_, index) => results[index].status === 'rejected').map((workspace) => workspace.name);
    setSelectedWorkspaces((current) => {
      const next = new Map(current);
      selected.forEach((workspace, index) => { if (results[index].status === 'fulfilled') next.delete(workspace.id); });
      return next;
    });
    setNotice(submitted ? `${submitted} provider ${submitted === 1 ? 'request was' : 'requests were'} submitted. Each workspace will review its request independently.` : null);
    setSubmissionError(failedNames.length ? `Could not submit requests for: ${failedNames.join(', ')}. You can retry those workspaces.` : null);
    setIsSubmitting(false);
    await load(pagination.page, search);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link to="/app/provider" className="inline-flex items-center gap-2 text-sm font-semibold text-[#234B3A] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234B3A] dark:text-[#8FAF9A]"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Provider workspace</Link>
      <header className="space-y-2"><div className="flex items-center gap-2 text-sm font-semibold text-[#234B3A] dark:text-[#8FAF9A]"><Building2 className="h-4 w-4" aria-hidden="true" />Provider assignment discovery</div><h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0] sm:text-3xl">Find eligible workspaces</h1><p className="max-w-3xl text-sm leading-6 text-[#78847C] dark:text-[#B1BDB4]">Choose any number of active, discoverable Living and Buildings workspaces accepting provider requests. Each request is reviewed independently by that workspace.</p></header>

      {profile && <Card className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">Provider profile: {profile.displayName}</p><p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Service categories: {profile.serviceCategories.map((category) => category.replace(/_/g, ' ')).join(', ')}</p></div><Link to="/app/provider/setup"><Button size="sm" variant="outline">Edit profile</Button></Link></Card>}
      {!isLoading && !error && !profile && <Card className="space-y-3"><h2 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">Create your provider profile first</h2><p className="text-sm text-[#78847C] dark:text-[#B1BDB4]">The backend requires an active provider profile before requests can be submitted.</p><Link to="/app/provider/setup"><Button>Create provider profile</Button></Link></Card>}
      {notice && <p role="status" className="rounded-xl border border-[#CFE0D1] bg-[#E7EFE8] p-3 text-sm text-[#234B3A] dark:border-[#466452] dark:bg-[#26372E] dark:text-[#B1C9B6]">{notice}</p>}

      <Card className="space-y-4">
        <form onSubmit={submitSearch} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1"><Input label="Search workspace name" value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} maxLength={100} placeholder="Enter at least 2 characters" /></div>
          <Button type="submit" variant="outline" icon={<Search className="h-4 w-4" />}>Search</Button>
          <Button type="button" variant="ghost" onClick={() => { setSearchDraft(''); setSearch(''); void load(1, ''); }}>Clear</Button>
        </form>
      </Card>

      {isLoading ? <Card><p role="status" className="py-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading eligible workspaces…</p></Card> : error ? <Card className="space-y-3"><p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p><Button variant="outline" onClick={() => void load(pagination.page)} icon={<RefreshCw className="h-4 w-4" />}>Retry discovery</Button></Card> : workspaces.length === 0 ? <Card><p className="py-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">No eligible workspaces were returned for this search.</p></Card> : <>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{workspaces.map((workspace) => {
          const status = latestStatus(workspace.id);
          const selected = selectedWorkspaces.has(workspace.id);
          const locked = isRequestActive(workspace.id);
          const isBuilding = workspace.type === 'BUILDING';
          return <Card key={workspace.id} className={`flex h-full flex-col gap-4 ${selected ? 'ring-2 ring-[#234B3A] dark:ring-[#8FAF9A]' : ''}`}>
            <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">{workspace.name}</h2><Badge variant="neutral" className="mt-2">{workspace.type}</Badge></div>{isBuilding ? <Building2 className="h-5 w-5 shrink-0 text-[#234B3A] dark:text-[#8FAF9A]" aria-hidden="true" /> : <Home className="h-5 w-5 shrink-0 text-[#234B3A] dark:text-[#8FAF9A]" aria-hidden="true" />}</div>
            <p className="flex-1 text-sm leading-6 text-[#78847C] dark:text-[#B1BDB4]">{workspace.description || 'No public description was provided.'}</p>
            {status && <div aria-label={`Request status: ${status}`}><Badge variant={status === 'APPROVED' ? 'success' : status === 'REJECTED' ? 'danger' : status === 'PENDING' ? 'warning' : 'neutral'}>{status === 'PENDING' ? 'Request pending' : status === 'APPROVED' ? 'Request approved' : status === 'REJECTED' ? 'Request rejected' : status}</Badge></div>}
            <button type="button" aria-pressed={selected} disabled={!profile?.isActive || locked || isSubmitting} onClick={() => toggleWorkspace(workspace)} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234B3A] disabled:cursor-not-allowed disabled:opacity-60 ${selected ? 'border-[#234B3A] bg-[#234B3A] text-white dark:border-[#8FAF9A] dark:bg-[#8FAF9A] dark:text-[#17231C]' : 'border-[#D8E2D9] bg-white text-[#234B3A] hover:bg-[#F3F5F2] dark:border-[#354A3D] dark:bg-[#26372E] dark:text-[#B1C9B6]'}`}>
              {selected && <Check className="h-4 w-4" aria-hidden="true" />}{locked ? status === 'APPROVED' ? 'Already approved' : 'Request pending' : !profile?.isActive ? 'Active profile required' : selected ? 'Selected' : status === 'REJECTED' ? 'Select to request again' : 'Select workspace'}
            </button>
          </Card>;
        })}</div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Page {pagination.page} of {pagination.totalPages} · {pagination.total} eligible workspaces · {selectedWorkspaces.size} selected across pages</p><div className="flex gap-2"><Button variant="outline" size="sm" disabled={pagination.page <= 1 || isLoading} onClick={() => void load(pagination.page - 1)} icon={<ChevronLeft className="h-4 w-4" />}>Previous</Button><Button variant="outline" size="sm" disabled={pagination.page >= pagination.totalPages || isLoading} onClick={() => void load(pagination.page + 1)} icon={<ChevronRight className="h-4 w-4" />} iconPosition="right">Next</Button></div></div>
      </>}

      {submissionError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300">{submissionError}</p>}
      <Card className="space-y-4"><div><h2 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">Send provider requests</h2><p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">Each selected workspace receives a separate request. Approval for one workspace does not affect another.</p></div>
        <div><label htmlFor="provider-request-message" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">Request message (optional)</label><textarea id="provider-request-message" value={requestMessage} maxLength={1000} rows={3} onChange={(event) => setRequestMessage(event.target.value)} className="w-full rounded-xl border border-[#E3EAE4] bg-white px-3.5 py-2.5 text-sm text-[#202B25] outline-none focus:border-[#234B3A] focus:ring-2 focus:ring-[#234B3A]/15 dark:border-[#354A3D] dark:bg-[#26372E] dark:text-[#F1F4F0]" /></div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Requests do not create ordinary workspace memberships.</p><Button type="button" disabled={isSubmitting || !profile?.isActive || selectedWorkspaces.size === 0} isLoading={isSubmitting} onClick={() => void submitRequests()} icon={<Send className="h-4 w-4" />}>Send Requests ({selectedWorkspaces.size})</Button></div>
      </Card>
    </div>
  );
};
