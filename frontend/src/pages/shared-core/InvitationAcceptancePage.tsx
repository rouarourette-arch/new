import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Building2, CheckCircle2, Home, Loader2, LogOut, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { workspaceService, type BackendInvitationResponse } from '../../services/workspaceService';
import { invitationEmailMatches } from '../../services/invitationFlow';
import { refreshAndSelectWorkspace } from '../../services/workspaceActivationFlow';

type WorkspaceDestination = { id: string; type: 'BUILDING' | 'LIVING' };

export const InvitationAcceptancePage: React.FC = () => {
  const { token = '' } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, isInitializing, currentUser, logout } = useAuth();
  const { refreshWorkspaces, switchWorkspace } = useData();
  const [invitation, setInvitation] = useState<BackendInvitationResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [isActing, setIsActing] = useState(false);
  const [isContinuing, setIsContinuing] = useState(false);
  const [completionContext, setCompletionContext] = useState<WorkspaceDestination | null>(null);
  const [continuationError, setContinuationError] = useState<string | null>(null);
  const actionLock = useRef(false);

  const loadInvitation = useCallback(async () => {
    setIsLoading(true);
    setPreviewError(null);
    setActionError(null);
    try {
      if (!token) throw new Error('Invitation link is missing its token.');
      const result = await workspaceService.getInvitationByToken(token);
      setInvitation(result);
      if (result.status === 'ACCEPTED') {
        setActionSuccess('This invitation has already been accepted.');
        setCompletionContext({ id: result.workspace.id, type: result.workspace.workspaceType });
      } else if (result.status === 'REJECTED') {
        setActionSuccess('This invitation has already been declined.');
      } else if (result.status === 'REVOKED') {
        setActionSuccess('This invitation has been revoked and can no longer be used.');
      } else if (result.status === 'EXPIRED') {
        setActionSuccess('This invitation has expired. Please request a new invitation from the workspace administrator.');
      } else {
        setActionSuccess(null);
        setCompletionContext(null);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invitation details could not be loaded.';
      setPreviewError(message.toLowerCase().includes('expired')
        ? 'This invitation has expired. Please request a new invitation from the workspace administrator.'
        : message.toLowerCase().includes('not found')
          ? 'This invitation link is invalid or is no longer available.'
          : message);
      setInvitation(null);
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => { void loadInvitation(); }, [loadInvitation]);

  const isEmailMatching = invitationEmailMatches(currentUser?.email, invitation?.email);
  const isBuilding = invitation?.workspace.workspaceType === 'BUILDING';
  const isPending = invitation?.status === 'PENDING';
  const canAccept = Boolean(isAuthenticated && isEmailMatching && isPending && !previewError && !actionSuccess);
  const canContinue = Boolean(isAuthenticated && isEmailMatching && completionContext);

  const continueToWorkspace = async (destination = completionContext) => {
    if (!destination || isContinuing) return;
    setIsContinuing(true);
    setContinuationError(null);
    try {
      const workspace = await refreshAndSelectWorkspace(destination.id, destination.type, {
        refresh: refreshWorkspaces,
        select: switchWorkspace,
      });
      navigate(workspace.type === 'BUILDING' ? '/app/buildings' : '/app/living', { replace: true });
    } catch (error) {
      setContinuationError(error instanceof Error ? error.message : 'Workspace access could not be refreshed. Try again.');
    } finally {
      setIsContinuing(false);
    }
  };

  const handleAccept = async () => {
    if (!token || !canAccept || actionLock.current) return;
    actionLock.current = true;
    setIsActing(true);
    setActionError(null);
    setContinuationError(null);
    try {
      const response = await workspaceService.acceptInvitation(token);
      const destination = { id: response.workspaceId, type: response.workspaceType } as const;
      setInvitation((current) => current ? { ...current, status: 'ACCEPTED' } : current);
      setCompletionContext(destination);
      setActionSuccess('Invitation accepted. Your workspace membership is active.');
      await continueToWorkspace(destination);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Invitation could not be accepted.');
      if ((error as { statusCode?: number })?.statusCode === 409 || (error as { statusCode?: number })?.statusCode === 400) {
        await loadInvitation();
      }
    } finally {
      actionLock.current = false;
      setIsActing(false);
    }
  };

  const handleReject = async () => {
    if (!token || !isPending || actionLock.current) return;
    actionLock.current = true;
    setIsActing(true);
    setActionError(null);
    try {
      await workspaceService.rejectInvitation(token);
      setInvitation((current) => current ? { ...current, status: 'REJECTED' } : current);
      setActionSuccess('Invitation declined.');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Invitation could not be declined.');
      if ((error as { statusCode?: number })?.statusCode === 409 || (error as { statusCode?: number })?.statusCode === 400) await loadInvitation();
    } finally {
      actionLock.current = false;
      setIsActing(false);
    }
  };

  const handleSwitchAccount = async () => {
    if (isActing) return;
    setIsActing(true);
    try {
      await logout();
      navigate(`/auth/login?redirect=${encodeURIComponent(`/invitations/${encodeURIComponent(token)}`)}`, { replace: true });
    } finally {
      setIsActing(false);
    }
  };

  if (isLoading || isInitializing) {
    return <div className="min-h-screen flex items-center justify-center bg-[#F3F5F2] p-4 dark:bg-[#18231E]"><div role="status" className="flex flex-col items-center gap-3 text-[#202B25] dark:text-[#F1F4F0]"><Loader2 className="h-8 w-8 animate-spin text-[#234B3A] dark:text-[#8FAF9A]" /><p className="text-sm font-medium">Verifying invitation…</p></div></div>;
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#F3F5F2] p-4 dark:bg-[#18231E]">
      <Card className="w-full max-w-xl space-y-6 border border-[#E3EAE4] p-6 shadow-xl dark:border-[#354A3D] sm:p-8">
        <header className="space-y-2 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[#E7EFE8] text-[#234B3A] shadow-inner dark:bg-[#202E27] dark:text-[#8FAF9A]">{isBuilding ? <Building2 className="h-8 w-8" aria-hidden="true" /> : <Home className="h-8 w-8" aria-hidden="true" />}</div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">Workspace Invitation</h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4]">Review the invitation details supplied by Nestora.</p>
        </header>

        {previewError && <div role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0" /><div className="space-y-3 text-sm"><p>{previewError}</p><Button variant="outline" size="sm" onClick={() => void loadInvitation()} icon={<RefreshCw className="h-4 w-4" />}>Retry preview</Button></div></div>}
        {actionError && <div role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0" /><p className="text-sm">{actionError}</p></div>}
        {actionSuccess && <div role="status" className="flex items-start gap-3 rounded-2xl border border-[#CFE0D1] bg-[#E7EFE8] p-4 text-[#234B3A] dark:border-[#466452] dark:bg-[#26372E] dark:text-[#B1C9B6]"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" /><p className="text-sm">{actionSuccess}</p></div>}

        {isAuthenticated && invitation && isPending && !isEmailMatching && <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200"><Mail className="mt-0.5 h-5 w-5 shrink-0" /><div className="space-y-3 text-sm"><p>This invitation is for <strong>{invitation.email}</strong>. The signed-in account is <strong>{currentUser?.email}</strong>. Sign in with the invited email to continue.</p><Button variant="outline" size="sm" disabled={isActing} onClick={() => void handleSwitchAccount()} icon={<LogOut className="h-4 w-4" />}>Sign out and switch account</Button></div></div>}

        {invitation && <section aria-label="Invitation details" className="space-y-4 rounded-2xl border border-[#E3EAE4] bg-[#F7F9F6] p-5 dark:border-[#354A3D] dark:bg-[#1D2A23]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">Workspace</p><h2 className="mt-1 text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">{invitation.workspace.name}</h2></div><Badge variant={isBuilding ? 'primary' : 'success'}>{isBuilding ? 'Buildings' : 'Living'}</Badge></div>
          <dl className="grid gap-4 border-t border-[#E3EAE4] pt-4 text-sm dark:border-[#354A3D] sm:grid-cols-2">
            <div><dt className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Invited by</dt><dd className="mt-1 font-semibold text-[#202B25] dark:text-[#F1F4F0]">{invitation.invitedBy?.fullName || 'Not provided'}</dd></div>
            <div><dt className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Invited role</dt><dd className="mt-1 font-semibold text-[#202B25] dark:text-[#F1F4F0]">{invitation.role.name.replace(/_/g, ' ')}</dd></div>
            <div><dt className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Invited email</dt><dd className="mt-1 break-all font-semibold text-[#202B25] dark:text-[#F1F4F0]">{invitation.email}</dd></div>
            <div><dt className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Valid until</dt><dd className="mt-1 font-semibold text-[#202B25] dark:text-[#F1F4F0]">{Number.isNaN(Date.parse(invitation.expiresAt)) ? 'Not provided' : new Date(invitation.expiresAt).toLocaleDateString()}</dd></div>
          </dl>
        </section>}

        <div className="space-y-3">
          {canAccept && <div className="flex flex-col gap-3 sm:flex-row"><Button className="flex-1 justify-center" disabled={isActing} isLoading={isActing} onClick={() => void handleAccept()} icon={<ShieldCheck className="h-4 w-4" />}>Accept and join</Button><Button className="sm:w-32" variant="outline" disabled={isActing} onClick={() => void handleReject()}>Decline</Button></div>}
          {isPending && !canAccept && !isLoading && !previewError && <Button className="w-full justify-center" variant="outline" disabled={isActing} isLoading={isActing} onClick={() => void handleReject()}>Decline invitation</Button>}
          {invitation?.status === 'PENDING' && !isAuthenticated && <div className="space-y-2"><Link to={`/auth/login?redirect=${encodeURIComponent(`/invitations/${encodeURIComponent(token)}`)}`} className="block"><Button className="w-full justify-center" icon={<ArrowRight className="h-4 w-4" />}>Sign in to accept</Button></Link><Link to={`/auth/register?redirect=${encodeURIComponent(`/invitations/${encodeURIComponent(token)}`)}&email=${encodeURIComponent(invitation.email)}`} className="block"><Button className="w-full justify-center" variant="outline">Create account with invited email</Button></Link></div>}
          {canContinue && <div className="space-y-2"><Button className="w-full justify-center" disabled={isContinuing} isLoading={isContinuing} onClick={() => void continueToWorkspace()} icon={<ArrowRight className="h-4 w-4" />}>Continue to workspace</Button>{continuationError && <div role="alert" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"><p>{continuationError}</p><Button variant="outline" size="sm" disabled={isContinuing} onClick={() => void continueToWorkspace()}>Retry workspace access</Button></div>}</div>}
          {invitation?.status === 'PENDING' && isAuthenticated && isEmailMatching && !canAccept && <p role="status" className="text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Invitation actions are unavailable while the preview is in an error state.</p>}
        </div>

        <div className="flex items-center justify-center gap-2 border-t border-[#E3EAE4] pt-4 text-xs text-[#78847C] dark:border-[#354A3D] dark:text-[#B1BDB4]"><ShieldCheck className="h-4 w-4 text-[#234B3A] dark:text-[#8FAF9A]" /><span>Nestora verifies invitation validity and account email before creating membership.</span></div>
      </Card>
    </main>
  );
};
