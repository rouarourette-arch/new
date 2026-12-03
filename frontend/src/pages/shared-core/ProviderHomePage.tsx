import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, BriefcaseBusiness, RefreshCw, Search, Settings2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { providerService, type ProviderAssignment, type ProviderProfile } from '../../services/providerService';

const statusVariant = (status: string) => status === 'APPROVED' ? 'success' : status === 'PENDING' ? 'warning' : status === 'REJECTED' ? 'danger' : 'neutral';

export const ProviderHomePage: React.FC = () => {
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [assignments, setAssignments] = useState<ProviderAssignment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [loadedProfile, loadedAssignments] = await Promise.all([
        providerService.getProfile(),
        providerService.getMyAssignments(),
      ]);
      setProfile(loadedProfile);
      setAssignments(loadedAssignments);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Provider information could not be loaded.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#234B3A] dark:text-[#8FAF9A]"><BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />Provider workspace</div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0] sm:text-3xl">Your provider journey</h1>
          <p className="max-w-2xl text-sm leading-6 text-[#78847C] dark:text-[#B1BDB4]">Manage your provider profile and assignment requests. Assignments do not create ordinary workspace membership.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/app/provider/setup"><Button variant="outline" icon={<Settings2 className="h-4 w-4" />}>Provider profile</Button></Link>
          <Link to="/app/provider/discovery"><Button icon={<Search className="h-4 w-4" />}>Find Building assignments</Button></Link>
        </div>
      </header>

      <Card className="border-[#D8E4D9] bg-[#E7EFE8]/60 dark:border-[#354A3D] dark:bg-[#1D2A23]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <span className="rounded-xl bg-white p-2 text-[#234B3A] dark:bg-[#26372E] dark:text-[#B1C9B6]"><BriefcaseBusiness className="h-5 w-5" aria-hidden="true" /></span>
          <div><h2 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">Supported work scope</h2><p className="mt-1 text-sm leading-6 text-[#526057] dark:text-[#C5CEC7]">Provider operations currently cover assigned interventions in Building workspaces. Requests and assignments do not grant access to Living or Building dashboards.</p></div>
        </div>
      </Card>

      {isLoading ? <Card><p role="status" className="py-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading provider profile and assignments…</p></Card> : error ? <Card className="space-y-3"><p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p><Button variant="outline" onClick={() => void load()} icon={<RefreshCw className="h-4 w-4" />}>Retry</Button></Card> : (
        <>
          {!profile ? <Card className="space-y-3"><h2 className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">Complete your Provider Profile</h2><p className="text-sm leading-6 text-[#78847C] dark:text-[#B1BDB4]">A provider profile is required before requesting an assignment.</p><Link to="/app/provider/setup"><Button>Create provider profile <ArrowRight className="h-4 w-4" /></Button></Link></Card> : <Card>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">{profile.displayName}</h2><Badge variant={profile.isActive ? 'success' : 'warning'}>{profile.isActive ? 'Active profile' : 'Inactive profile'}</Badge></div><p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">{profile.companyName || 'Individual provider'} · {profile.contactName} · {profile.phone}</p><div className="mt-3 flex flex-wrap gap-2">{profile.serviceCategories.map((category) => <Badge key={category} variant="neutral">{category.replace(/_/g, ' ')}</Badge>)}</div></div>
              <Link to="/app/provider/setup"><Button variant="outline" size="sm">Edit profile</Button></Link>
            </div>
          </Card>}

          <Card padding="none" className="overflow-hidden">
            <div className="flex flex-col gap-2 border-b border-[#E3EAE4] p-4 dark:border-[#354A3D] sm:flex-row sm:items-center sm:justify-between sm:p-5"><div><h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Assignment requests</h2><p className="mt-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">Statuses and details come from the provider assignment service.</p></div><Button variant="outline" size="sm" onClick={() => void load()} isLoading={isLoading} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button></div>
            {assignments.length === 0 ? <p className="p-6 text-sm text-[#78847C] dark:text-[#B1BDB4]">No provider assignment requests are recorded for this account.</p> : <ul className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">{assignments.map((assignment) => <li key={assignment.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{assignment.workspace?.name ?? 'Workspace details unavailable'}</h3><Badge variant={statusVariant(assignment.status)}>{assignment.status}</Badge>{assignment.workspace?.type && <Badge variant="neutral">{assignment.workspace.type}</Badge>}</div><p className="mt-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">{assignment.createdAt ? `Requested ${new Date(assignment.createdAt).toLocaleDateString()}` : 'Request date not provided'}</p></div><Link to={`/app/provider/assignments/${encodeURIComponent(assignment.id)}`}><Button size="sm" variant="outline">View request <ArrowRight className="h-3.5 w-3.5" /></Button></Link></li>)}</ul>}
          </Card>
        </>
      )}
    </div>
  );
};
