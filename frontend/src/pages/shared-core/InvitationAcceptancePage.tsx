import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Building2,
  Home,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { workspaceService } from '../../services/workspaceService';
import { useData } from '../../contexts/DataContext';

export const InvitationAcceptancePage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, refreshWorkspaces, switchWorkspace } = useData();

  const [loading, setLoading] = useState(true);
  const [invitation, setInvitation] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setError('Invalid or missing invitation token.');
      setLoading(false);
      return;
    }

    workspaceService
      .getInvitationByToken(token)
      .then((inv) => {
        setInvitation(inv);
        if (inv.status === 'EXPIRED') {
          setError('This invitation has expired. Please request a new invitation from the workspace owner.');
        } else if (inv.status === 'REVOKED') {
          setError('This invitation has been revoked by the workspace administrator.');
        } else if (inv.status === 'ACCEPTED') {
          setActionSuccess('This invitation has already been accepted.');
        }
      })
      .catch((err) => {
        setError(err.message || 'Invitation not found or no longer valid.');
      })
      .finally(() => setLoading(false));
  }, [token]);

  const handleAccept = async () => {
    if (!token) return;
    setActionLoading(true);
    setError(null);

    try {
      const res = await workspaceService.acceptInvitation(token);
      setActionSuccess('Invitation accepted! Welcome to the workspace.');

      // Refresh workspaces to load new membership
      const list = await refreshWorkspaces();
      const targetWsId = invitation?.workspaceId || res?.workspaceId;

      if (targetWsId) {
        switchWorkspace(targetWsId);
        const isBuilding = invitation?.workspace?.building || invitation?.workspace?.type === 'BUILDING';
        setTimeout(() => {
          navigate(isBuilding ? '/buildings' : '/living', { replace: true });
        }, 1200);
      } else {
        setTimeout(() => {
          navigate('/', { replace: true });
        }, 1200);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to accept invitation. Please try again.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!token) return;
    setActionLoading(true);
    setError(null);

    try {
      await workspaceService.rejectInvitation(token);
      setActionSuccess('Invitation declined.');
      setTimeout(() => {
        navigate('/', { replace: true });
      }, 1500);
    } catch (err: any) {
      setError(err.message || 'Failed to decline invitation.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3F5F2] dark:bg-[#18231E] p-4">
        <div className="flex flex-col items-center gap-3 text-[#202B25] dark:text-[#F1F4F0]">
          <Loader2 className="w-8 h-8 animate-spin text-[#234B3A] dark:text-[#8FAF9A]" />
          <p className="text-sm font-medium">Verifying invitation credentials...</p>
        </div>
      </div>
    );
  }

  const isBuilding =
    invitation?.workspace?.building ||
    invitation?.workspace?.type === 'BUILDING';

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F3F5F2] dark:bg-[#18231E] p-4">
      <Card className="w-full max-w-lg p-6 sm:p-8 space-y-6 shadow-xl border border-[#E3EAE4] dark:border-[#354A3D]">
        {/* Header Icon */}
        <div className="text-center space-y-2">
          <div className="w-16 h-16 rounded-3xl bg-[#E7EFE8] dark:bg-[#202E27] text-[#234B3A] dark:text-[#8FAF9A] mx-auto flex items-center justify-center shadow-inner">
            {isBuilding ? (
              <Building2 className="w-8 h-8" />
            ) : (
              <Home className="w-8 h-8" />
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Workspace Invitation
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4]">
            You have been invited to join a collaborative space on Nestora
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="flex items-start gap-3 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-semibold">Invitation Alert</p>
              <p>{error}</p>
            </div>
          </div>
        )}

        {/* Success Alert */}
        {actionSuccess && (
          <div className="flex items-start gap-3 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-semibold">Status</p>
              <p>{actionSuccess}</p>
            </div>
          </div>
        )}

        {/* Workspace Summary Box */}
        {invitation && (
          <div className="rounded-2xl border border-[#E3EAE4] dark:border-[#354A3D] bg-[#F7F9F6] dark:bg-[#1D2A23] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] font-semibold">
                  Workspace
                </p>
                <h3 className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">
                  {invitation.workspace?.name || 'Nestora Space'}
                </h3>
              </div>
              <Badge variant={isBuilding ? 'primary' : 'success'} size="sm">
                {isBuilding ? 'Building Property' : 'Shared Home'}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E3EAE4] dark:border-[#354A3D] text-xs">
              <div>
                <span className="text-[#78847C] dark:text-[#B1BDB4]">Invited By:</span>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0] mt-0.5">
                  {invitation.inviter?.fullName || 'Workspace Administrator'}
                </p>
              </div>
              <div>
                <span className="text-[#78847C] dark:text-[#B1BDB4]">Assigned Role:</span>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0] mt-0.5">
                  {invitation.role?.name || (isBuilding ? 'RESIDENT' : 'ROOMMATE')}
                </p>
              </div>
              <div>
                <span className="text-[#78847C] dark:text-[#B1BDB4]">Invited Email:</span>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0] mt-0.5 truncate">
                  {invitation.email}
                </p>
              </div>
              <div>
                <span className="text-[#78847C] dark:text-[#B1BDB4]">Valid Until:</span>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0] mt-0.5">
                  {invitation.expiresAt
                    ? new Date(invitation.expiresAt).toLocaleDateString()
                    : '7 days'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-3 pt-2">
          {isAuthenticated ? (
            invitation?.status === 'PENDING' && !actionSuccess ? (
              <div className="flex flex-col sm:flex-row gap-3">
                <Button
                  variant="primary"
                  className="flex-1 justify-center py-2.5"
                  icon={actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  onClick={handleAccept}
                  disabled={actionLoading}
                >
                  Accept & Join Workspace
                </Button>
                <Button
                  variant="outline"
                  className="sm:w-32 justify-center py-2.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  onClick={handleReject}
                  disabled={actionLoading}
                >
                  Decline
                </Button>
              </div>
            ) : (
              <Button
                variant="primary"
                className="w-full justify-center py-2.5"
                icon={<ArrowRight className="w-4 h-4" />}
                onClick={() => navigate(isBuilding ? '/buildings' : '/living')}
              >
                Go to Workspace Dashboard
              </Button>
            )
          ) : (
            <div className="space-y-2">
              <Link to={`/auth/login?redirect=/invitations/${token}`} className="w-full block">
                <Button variant="primary" className="w-full justify-center py-2.5" icon={<ArrowRight className="w-4 h-4" />}>
                  Sign In to Accept
                </Button>
              </Link>
              <Link to={`/auth/register?redirect=/invitations/${token}`} className="w-full block">
                <Button variant="outline" className="w-full justify-center py-2.5">
                  Create New Account
                </Button>
              </Link>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};
