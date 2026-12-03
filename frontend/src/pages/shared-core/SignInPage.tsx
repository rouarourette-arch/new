import React, { useRef, useState } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import {
  Mail,
  Lock,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  AlertTriangle,
  Eye,
  EyeOff,
} from 'lucide-react';

import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { authService } from '../../services/authService';
import { resolveAuthenticatedLanding, resolveLoginRedirect } from '../../app/onboardingRouting';
import { providerService } from '../../services/providerService';

export const SignInPage: React.FC = () => {
  const { login, sessionExpiredReason, clearSessionExpiredReason, sessionRestoreError, retrySessionRestore } = useAuth();
  const { refreshWorkspaces } = useData();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const redirectParam = searchParams.get('redirect');
  const fromState = (location.state as { from?: { pathname?: string } })?.from?.pathname;
  const passwordResetConfirmed = (location.state as { passwordReset?: boolean } | null)?.passwordReset === true;
  const passwordChangeConfirmed = (location.state as { passwordChangeConfirmed?: boolean } | null)?.passwordChangeConfirmed === true;
  const targetDestination = resolveLoginRedirect(redirectParam, fromState);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isRetryingSession, setIsRetryingSession] = useState(false);
  const submitLock = useRef(false);

  const handleInputChange = () => {
    if (sessionExpiredReason) {
      clearSessionExpiredReason();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (submitLock.current || isLoading) return;

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setEmailError('Enter your email address.');
      setPasswordError('');
      setError('');
      return;
    }
    if (!authService.validateEmail(normalizedEmail) || normalizedEmail.length > 255) {
      setEmailError(normalizedEmail.length > 255 ? 'Email address must be 255 characters or fewer.' : 'Enter a valid email address.');
      setPasswordError('');
      setError('');
      return;
    }
    setEmailError('');
    const passwordBytes = new TextEncoder().encode(password).length;
    if (!password) {
      setPasswordError('Enter your password.');
      setError('');
      return;
    }
    if (password.length < 8 || password.length > 72 || passwordBytes > 72) {
      setPasswordError('Password must be at least 8 characters and no more than 72 UTF-8 bytes.');
      setError('');
      return;
    }
    setPasswordError('');

    setError('');
    submitLock.current = true;
    setIsLoading(true);

    try {
      const response = await login(normalizedEmail, password);

      if (!response.success) {
        setError(response.error || 'Invalid credentials.');
        return;
      }

      // Invitation acceptance must stay on its existing token route.
      if (targetDestination?.startsWith('/invitations/')) {
        navigate(targetDestination, { replace: true });
        return;
      }

      if (!response.user) {
        setError('The backend did not return a verified account. Please try again.');
        return;
      }

      try {
        const workspaces = await refreshWorkspaces();
        let hasProviderAssignments = false;
        if (workspaces.length === 0 && response.user.isPlatformAdmin !== true) {
          try {
            hasProviderAssignments = (await providerService.getMyAssignments()).length > 0;
          } catch {
            // Assignment lookup failure is not evidence of provider access.
            // Fall back to the saved navigation preference or neutral choices.
          }
        }
        let intent = response.user.onboardingJourney || '';
        if (!intent) {
          try { intent = sessionStorage.getItem('nestora_onboarding_intent') || ''; } catch { /* legacy navigation preference */ }
        }
        navigate(
          resolveAuthenticatedLanding(
            workspaces,
            response.user.isPlatformAdmin === true,
            intent,
            hasProviderAssignments,
          ),
          { replace: true },
        );
      } catch {
        // Membership data was not verified; do not guess a workspace route.
        navigate('/welcome', { replace: true });
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred during sign-in.',
      );
    } finally {
      submitLock.current = false;
      setIsLoading(false);
    }
  };

  const handleRetrySessionRestore = async () => {
    if (isRetryingSession) return;
    setIsRetryingSession(true);
    try {
      await retrySessionRestore();
    } finally {
      setIsRetryingSession(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-xl font-bold text-[#202B25] dark:text-[#F1F4F0]">
          Sign in to Nestora
        </h2>
        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-1">
          One account for your shared home or building community.
        </p>
      </div>

      {sessionExpiredReason && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{sessionExpiredReason}</span>
        </div>
      )}

      {sessionRestoreError && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <p>{sessionRestoreError} Your saved session was not cleared.</p>
          <Button type="button" variant="outline" size="sm" className="mt-3" isLoading={isRetryingSession} onClick={handleRetrySessionRestore}>Retry session check</Button>
        </div>
      )}

      {passwordResetConfirmed && <div role="status" className="rounded-xl border border-[#CFE0D1] bg-[#E7EFE8] p-3 text-sm text-[#234B3A] dark:border-[#466452] dark:bg-[#26372E] dark:text-[#B1C9B6]">Your password was reset. Sign in with your new password.</div>}
      {passwordChangeConfirmed && <div role="status" className="rounded-xl border border-[#CFE0D1] bg-[#E7EFE8] p-3 text-sm text-[#234B3A] dark:border-[#466452] dark:bg-[#26372E] dark:text-[#B1C9B6]">Your password was changed. Please sign in again.</div>}

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-600 dark:text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Email Address"
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setEmailError('');
            setError('');
            handleInputChange();
          }}
          placeholder="name@example.com"
          leftIcon={<Mail className="w-4 h-4" />}
          error={emailError}
          maxLength={255}
          required
        />

        <div className="relative">
          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError('');
              setPasswordError('');
              handleInputChange();
            }}
            placeholder="••••••••"
            leftIcon={<Lock className="w-4 h-4" />}
            className="pr-12"
            maxLength={72}
            error={passwordError}
            required
          />
          <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} className="absolute right-3 top-[29px] rounded-md p-1 text-[#78847C] hover:bg-[#E7EFE8] hover:text-[#234B3A] focus:outline-none focus:ring-2 focus:ring-[#234B3A]/30 dark:text-[#B1BDB4]">
            {showPassword ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
          </button>

          <div className="flex justify-end mt-1.5">
            <Link
              to="/auth/forgot-password"
              className="text-xs font-semibold text-[#234B3A] dark:text-[#8FAF9A] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
        </div>

        <Button
          type="submit"
          variant="primary"
          className="w-full mt-2"
          isLoading={isLoading}
          icon={<ArrowRight className="w-4 h-4" />}
          iconPosition="right"
        >
          Enter Workspace
        </Button>
      </form>

      <div className="pt-4 border-t border-[#E3EAE4] dark:border-[#354A3D] text-center">
        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
          Don't have an account?{' '}
          <Link
            to={
              targetDestination
                ? `/auth/register?redirect=${encodeURIComponent(targetDestination)}`
                : '/auth/register'
            }
            className="font-bold text-[#234B3A] dark:text-[#8FAF9A] hover:underline"
          >
            Register / Onboard
          </Link>
        </p>
      </div>

      <div className="p-3 bg-[#E7EFE8]/50 dark:bg-[#354A3D]/30 rounded-xl border border-[#234B3A]/10 dark:border-[#8FAF9A]/20 text-[11px] text-[#78847C] dark:text-[#B1BDB4] flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-[#234B3A] dark:text-[#8FAF9A] shrink-0" />
        <span>
          Enter your registered email and password to access your workspace.
        </span>
      </div>
    </div>
  );
};
