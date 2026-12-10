import React, { useMemo, useState } from 'react';
import { Search, ShieldCheck, Star, UserRound, Wrench } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import type { ServiceProvider } from '../../types';

export const BuildingsProvidersPage: React.FC = () => {
  const { providers, activeWorkspace, workspaceDataErrors, isWorkspaceDataLoading, refreshBuildingData } = useData();
  const [searchTerm, setSearchTerm] = useState('');

  const canManage = ['OWNER', 'MANAGER', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER'].includes(activeWorkspace?.role?.toUpperCase() ?? '');
  if (!canManage) return <Card role="alert" className="text-sm text-rose-700">Service Providers management is available to building owners and managers.</Card>;

  const filtered = useMemo(() => providers.filter((provider) => [provider.name, provider.category, provider.contactPerson, provider.email, ...(provider.serviceCategories ?? [])]
    .some((value) => value?.toLowerCase().includes(searchTerm.toLowerCase()))), [providers, searchTerm]);

  return <div className="space-y-6">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div><h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">Service Providers</h1><p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">Approved, active providers linked to {activeWorkspace?.name ?? 'this building'}.</p></div>
      <Button variant="outline" size="sm" onClick={() => void refreshBuildingData()}>Refresh directory</Button>
    </header>

    {providers.some((provider) => provider.providerReviewsAvailable === false) && <Card role="status" className="text-sm text-amber-800 dark:text-amber-200">Provider and assignment data loaded. Ratings and review history are unavailable because the provider reviews migration is pending.</Card>}
    <div className="flex items-center gap-3"><div className="flex-1"><Input placeholder="Search providers, categories, or contacts…" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} leftIcon={<Search className="h-4 w-4" />} /></div></div>
    {workspaceDataErrors.some((error) => /serviceProviders/i.test(error)) && <Card role="alert" className="flex items-center justify-between gap-3 text-sm text-rose-700"><span>Provider directory could not be loaded.</span><Button variant="outline" size="sm" onClick={() => void refreshBuildingData()}>Retry</Button></Card>}
    {isWorkspaceDataLoading && <Card role="status" className="text-sm">Loading provider directory…</Card>}
    {!isWorkspaceDataLoading && !workspaceDataErrors.some((error) => /serviceProviders/i.test(error)) && filtered.length === 0 && <Card className="text-sm text-[#78847C]">{providers.length === 0 ? 'No accepted, active providers are approved for this building yet.' : 'No providers match your search.'}</Card>}
    <div className="grid gap-5 md:grid-cols-2">{filtered.map((provider) => <ProviderCard key={provider.id} provider={provider} />)}</div>
  </div>;
};

function ProviderCard({ provider }: { provider: ServiceProvider }) {
  return <Card className="space-y-4">
    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-[#202B25] dark:text-[#F1F4F0]">{provider.name}</h3><Badge variant={provider.isApprovedForBuilding ? 'success' : 'neutral'}>{provider.isApprovedForBuilding ? 'Approved' : 'Not approved'}</Badge></div><p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">{provider.contactPerson ?? 'Contact unavailable'} · {provider.email ?? 'Email unavailable'}</p><p className="mt-1 text-xs text-[#78847C]">{provider.phone ?? 'Phone unavailable'}</p></div><span className="rounded-xl bg-[#E7EFE8] p-2 text-[#234B3A] dark:bg-[#26372E] dark:text-[#8FAF9A]"><UserRound className="h-5 w-5" /></span></div>
    <div className="flex flex-wrap gap-2">{(provider.serviceCategories ?? []).map((category) => <Badge key={category} variant="neutral">{category.replace(/_/g, ' ')}</Badge>)}</div>
    <div className="flex flex-wrap gap-2 text-xs"><Badge variant={provider.accountActive ? 'success' : 'warning'}>{provider.accountActive ? 'Account active' : 'Account inactive'}</Badge><Badge variant={provider.profileActive ? 'success' : 'warning'}>{provider.profileActive ? 'Profile active' : 'Profile inactive'}</Badge></div>
    <div className="grid grid-cols-3 gap-2 border-y border-[#E3EAE4] py-3 text-center dark:border-[#354A3D]"><div><p className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">{provider.completedInterventionsCount ?? 0}</p><p className="text-[11px] text-[#78847C]">Completed</p></div><div><p className="flex items-center justify-center gap-1 text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">{provider.averageRating == null ? '—' : provider.averageRating.toFixed(1)}<Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" /></p><p className="text-[11px] text-[#78847C]">Average rating</p></div><div><p className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">{provider.reviewCount ?? 0}</p><p className="text-[11px] text-[#78847C]">Reviews</p></div></div>
    <details className="group"><summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-[#234B3A] dark:text-[#8FAF9A]"><Wrench className="h-4 w-4" />Completed work and review history</summary><div className="mt-3 space-y-3">{(provider.completedInterventions ?? []).length === 0 && <p className="text-xs text-[#78847C]">No confirmed completed work in this building.</p>}{provider.completedInterventions?.map((work) => <p key={work.id} className="text-xs text-[#526057] dark:text-[#C5CEC7]">{work.maintenanceRequest.title}{work.completedAt ? ` · ${new Date(work.completedAt).toLocaleDateString()}` : ''}</p>)}{(provider.reviews ?? []).map((review) => <div key={review.id} className="rounded-lg bg-[#F3F5F2] p-3 text-xs dark:bg-[#1D2A23]"><p className="flex items-center gap-1 font-semibold text-[#202B25] dark:text-[#F1F4F0]">{review.rating}/5 <Star className="h-3 w-3 fill-amber-400 text-amber-500" /> · {review.intervention.maintenanceRequest.title}</p>{review.review && <p className="mt-1 text-[#526057] dark:text-[#C5CEC7]">{review.review}</p>}<p className="mt-1 text-[#78847C]">{review.author.fullName} · {new Date(review.createdAt).toLocaleDateString()}</p></div>)}</div></details>
    <div className="flex items-center gap-2 text-xs text-[#78847C]"><ShieldCheck className="h-4 w-4" />Only active, approved providers can receive building work.</div>
  </Card>;
}
