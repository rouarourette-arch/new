import { useCallback, useEffect, useState } from 'react';
import { providerService, type ProviderAssignment } from '../services/providerService';

export interface ProviderNavigationAccess {
  status: 'loading' | 'ready' | 'error';
  available: boolean;
  assignments: ProviderAssignment[];
  error: string | null;
  retry: () => void;
}

export function hasProviderNavigationContext(
  hasProfile: boolean,
  assignments: readonly ProviderAssignment[],
  providerJourneyPreference: boolean,
): boolean {
  return hasProfile || assignments.length > 0 || providerJourneyPreference;
}

function hasProviderJourneyPreference(): boolean {
  try { return sessionStorage.getItem('nestora_onboarding_intent') === 'provider'; }
  catch { return false; }
}

export function useProviderNavigationAccess(userId: string | undefined): ProviderNavigationAccess {
  const [status, setStatus] = useState<ProviderNavigationAccess['status']>('loading');
  const [available, setAvailable] = useState(hasProviderJourneyPreference);
  const [assignments, setAssignments] = useState<ProviderAssignment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const retry = useCallback(() => setReload((value) => value + 1), []);

  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      setAvailable(false);
      setAssignments([]);
      setError(null);
      setStatus('loading');
      return () => { cancelled = true; };
    }
    setAvailable(false);
    setAssignments([]);
    setStatus('loading');
    setError(null);
    const load = async () => {
      const [profileResult, assignmentResult] = await Promise.allSettled([
        providerService.getProfile(),
        providerService.getMyAssignments(),
      ]);
      if (cancelled) return;
      const loadedProfile = profileResult.status === 'fulfilled' ? profileResult.value : null;
      const loadedAssignments = assignmentResult.status === 'fulfilled' ? assignmentResult.value : [];
      setAssignments(loadedAssignments);
      setAvailable(hasProviderNavigationContext(loadedProfile !== null, loadedAssignments, hasProviderJourneyPreference()));
      if (profileResult.status === 'rejected' && assignmentResult.status === 'rejected') {
        setError('Provider access could not be verified.');
        setStatus('error');
      } else {
        setError(null);
        setStatus('ready');
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [userId, reload]);

  return { status, available, assignments, error, retry };
}
