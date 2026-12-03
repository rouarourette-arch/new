import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  User,
  Mail,
  Lock,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Sparkles,
} from 'lucide-react';

import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { resolveLoginRedirect } from '../../app/onboardingRouting';
import { workspaceService } from '../../services/workspaceService';
import { getInvitationTokenFromRedirect } from '../../services/invitationFlow';

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const redirectParam = searchParams.get('redirect');
  const safeRedirect = resolveLoginRedirect(redirectParam);
  const invitationToken = getInvitationTokenFromRedirect(safeRedirect);
  const isInvited = Boolean(invitationToken);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [isLoadingInvitation, setIsLoadingInvitation] = useState(Boolean(invitationToken));
  const [invitationError, setInvitationError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!invitationToken) return;
    setIsLoadingInvitation(true);
    setInvitationError('');
    void workspaceService.getInvitationByToken(invitationToken).then((invitation) => {
      if (cancelled) return;
      if (invitation.status !== 'PENDING') {
        setInvitationError(`This invitation is ${invitation.status.toLowerCase()} and cannot be used to create an account.`);
        return;
      }
      setEmail(invitation.email);
    }).catch((reason: unknown) => {
      if (!cancelled) setInvitationError(reason instanceof Error ? reason.message : 'Invitation details could not be verified.');
    }).finally(() => {
      if (!cancelled) setIsLoadingInvitation(false);
    });
    return () => { cancelled = true; };
  }, [invitationToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isLoading) return;

    setError('');

    if (isInvited && (isLoadingInvitation || invitationError || !email)) {
      setError(invitationError || 'Verify the invitation before creating your account.');
      return;
    }

    if (!name.trim()) {
      setError('Please enter your full name.');
      return;
    }

    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsLoading(true);

    try {
      const payload: Parameters<typeof register>[0] = {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        confirmPassword,
      };

      const response = await register(payload);

      if (!response.success) {
        setError(response.error || 'Registration failed.');
        return;
      }

      if (safeRedirect) {
        navigate(safeRedirect, { replace: true });
        return;
      }

      navigate('/welcome', { replace: true });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred during registration.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-xl font-bold text-[#202B25] dark:text-[#F1F4F0]">
          Create your Nestora profile
        </h2>
        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-1">
          {isInvited
            ? 'Set up your account to join your invited workspace'
            : 'Set up your shared co-living household or join a building association'}
        </p>
      </div>

      {isInvited && (
        <div className="p-3.5 rounded-xl bg-[#E7EFE8] dark:bg-[#202E27] border border-[#234B3A]/20 dark:border-[#8FAF9A]/30 text-xs text-[#234B3A] dark:text-[#8FAF9A] flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            You are creating an account to accept an invitation. Once registered, you will be redirected to finalize joining the workspace.
          </span>
        </div>
      )}

      {invitationError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-300">{invitationError} <Link to={`/invitations/${encodeURIComponent(invitationToken ?? '')}`} className="font-semibold underline">Return to invitation</Link></div>}

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-600 dark:text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Full Name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Jordan Matthews"
          leftIcon={<User className="w-4 h-4" />}
          required
        />

        <Input
          label="Email Address"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          readOnly={isInvited}
          disabled={isInvited && isLoadingInvitation}
          helperText={isInvited ? 'This email is set by the workspace invitation.' : undefined}
          placeholder="jordan@example.com"
          leftIcon={<Mail className="w-4 h-4" />}
          required
        />

        <Input
          label="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="At least 8 chars, 1 uppercase, 1 digit"
          leftIcon={<Lock className="w-4 h-4" />}
          required
        />

        <Input
          label="Confirm Password"
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Enter your password again"
          leftIcon={<Lock className="w-4 h-4" />}
          required
        />


        <Button
          type="submit"
          variant="primary"
          className="w-full mt-2"
          isLoading={isLoading}
          disabled={isLoadingInvitation || Boolean(invitationError)}
          icon={<ArrowRight className="w-4 h-4" />}
          iconPosition="right"
        >
          {isInvited ? 'Create Account & Continue' : 'Create Account'}
        </Button>
      </form>

      <div className="pt-4 border-t border-[#E3EAE4] dark:border-[#354A3D] text-center">
        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
          Already have an account?{' '}
          <Link
            to={
              safeRedirect
                ? `/auth/login?redirect=${encodeURIComponent(safeRedirect)}`
                : '/auth/login'
            }
            className="font-bold text-[#234B3A] dark:text-[#8FAF9A] hover:underline"
          >
            Sign In
          </Link>
        </p>
      </div>

      <div className="p-3 bg-[#E7EFE8]/50 dark:bg-[#354A3D]/30 rounded-xl border border-[#234B3A]/10 dark:border-[#8FAF9A]/20 text-[11px] text-[#78847C] dark:text-[#B1BDB4] flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-[#234B3A] dark:text-[#8FAF9A] shrink-0" />
        <span>
          Your account is securely managed by the Nestora backend.
        </span>
      </div>
    </div>
  );
};
