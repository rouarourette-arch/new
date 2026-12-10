import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Star } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { providerService, type ProviderReceivedRating } from '../../services/providerService';

export function summarizeProviderRatings(ratings: readonly ProviderReceivedRating[]) {
  return {
    average: ratings.length ? ratings.reduce((total, rating) => total + rating.rating, 0) / ratings.length : null,
    breakdown: [5, 4, 3, 2, 1].map((score) => ({ score, count: ratings.filter((rating) => rating.rating === score).length })),
  };
}

export const ProviderRatingsPage: React.FC = () => {
  const [ratings, setRatings] = useState<ProviderReceivedRating[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try { setRatings(await providerService.getMyRatings()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Ratings and reviews could not be loaded.'); setRatings([]); }
    finally { setIsLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const summary = useMemo(() => summarizeProviderRatings(ratings), [ratings]);

  return <div className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><div className="flex items-center gap-2 text-sm font-semibold text-[#234B3A] dark:text-[#8FAF9A]"><Star className="h-4 w-4" />Provider profile</div><h1 className="mt-1 text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">Ratings &amp; Reviews</h1><p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">Customer feedback on your confirmed Building work.</p></div><Button variant="outline" size="sm" onClick={() => void load()} isLoading={isLoading} icon={<RefreshCw className="h-4 w-4" />}>Refresh</Button></header>
    {isLoading ? <Card role="status" className="py-8 text-center text-sm text-[#78847C]">Loading ratings and reviews…</Card> : error ? <Card className="space-y-3"><p role="alert" className="text-sm text-rose-700">{error}</p><Button variant="outline" onClick={() => void load()}>Retry</Button></Card> : <>
      <section aria-label="Rating summary" className="grid gap-4 md:grid-cols-[minmax(0,1fr)_2fr]">
        <Card className="flex flex-col justify-center"><p className="text-xs font-semibold uppercase tracking-wide text-[#78847C] dark:text-[#B1BDB4]">Average rating</p><p className="mt-2 flex items-center gap-2 text-3xl font-bold text-[#202B25] dark:text-[#F1F4F0]">{summary.average == null ? '—' : summary.average.toFixed(1)}<Star className="h-5 w-5 fill-amber-400 text-amber-500" /></p><p className="mt-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">{ratings.length} {ratings.length === 1 ? 'review' : 'reviews'}</p></Card>
        <Card aria-label="Rating breakdown" className="space-y-2">{summary.breakdown.map(({ score, count }) => <div key={score} className="grid grid-cols-[2.5rem_1fr_2rem] items-center gap-2 text-xs"><span className="flex items-center gap-1 text-[#526057] dark:text-[#C5CEC7]">{score}<Star className="h-3 w-3 fill-amber-400 text-amber-500" /></span><div className="h-2 overflow-hidden rounded-full bg-[#E7EFE8] dark:bg-[#354A3D]"><div className="h-full rounded-full bg-[#234B3A] dark:bg-[#8FAF9A]" style={{ width: `${ratings.length ? (count / ratings.length) * 100 : 0}%` }} /></div><span className="text-right text-[#78847C] dark:text-[#B1BDB4]">{count}</span></div>)}</Card>
      </section>
      {ratings.length === 0 ? <Card className="text-sm text-[#78847C] dark:text-[#B1BDB4]">No confirmed-work ratings yet.</Card> : <section aria-label="Customer reviews" className="space-y-3">{ratings.map((rating) => <Card key={rating.id}><div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between"><div><p className="flex items-center gap-1 font-semibold text-[#202B25] dark:text-[#F1F4F0]">{rating.rating}/5 <Star className="h-4 w-4 fill-amber-400 text-amber-500" /></p><p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">{rating.intervention.maintenanceRequest.title} · {rating.building.name}</p></div><time className="text-xs text-[#78847C] dark:text-[#B1BDB4]">{new Date(rating.createdAt).toLocaleDateString()}</time></div>{rating.review && <p className="mt-3 whitespace-pre-line text-sm leading-6 text-[#526057] dark:text-[#C5CEC7]">{rating.review}</p>}<p className="mt-3 text-xs text-[#78847C] dark:text-[#B1BDB4]">{rating.author.fullName}</p></Card>)}</section>}
    </>}
  </div>;
};
