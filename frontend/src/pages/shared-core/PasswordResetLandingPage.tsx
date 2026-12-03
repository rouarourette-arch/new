import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { authService } from '../../services/authService';
import { PasswordSubmissionLock } from '../../services/passwordFlow';

type ValidationState = 'loading' | 'valid' | 'invalid' | 'error';

export const PasswordResetLandingPage: React.FC = () => {
  const { token = '' } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { resetAccountPassword } = useAuth();
  const [validation, setValidation] = useState<ValidationState>('loading');
  const [showForm, setShowForm] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const submitLock = useRef(new PasswordSubmissionLock());

  useEffect(() => {
    let active = true;
    if (!token.trim()) {
      setValidation('invalid');
      return () => { active = false; };
    }
    setValidation('loading');
    void authService.validatePasswordResetToken(token).then(({ valid }) => {
      if (active) setValidation(valid ? 'valid' : 'invalid');
    }).catch(() => {
      if (active) setValidation('error');
    });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (!success) return undefined;
    const timer = window.setTimeout(() => navigate('/auth/login', { replace: true, state: { passwordReset: true } }), 1800);
    return () => window.clearTimeout(timer);
  }, [navigate, success]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting || !submitLock.current.acquire()) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const result = await resetAccountPassword(token, password, confirmPassword);
      if (!result.success) {
        setError(result.error || 'Password could not be changed. Try again.');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setSuccess(true);
    } catch {
      setError('Password could not be changed. Try again or request a new link.');
    } finally {
      submitLock.current.release();
      setIsSubmitting(false);
    }
  };

  if (validation === 'loading') {
    return <main className="min-h-screen flex items-center justify-center bg-[#F3F5F2] p-4 dark:bg-[#18231E]"><div role="status" className="flex flex-col items-center gap-3 text-[#202B25] dark:text-[#F1F4F0]"><Loader2 className="h-8 w-8 animate-spin text-[#234B3A] dark:text-[#8FAF9A]" /><p className="text-sm font-medium">Verifying password reset link…</p></div></main>;
  }

  return <main className="min-h-screen flex items-center justify-center bg-[#F3F5F2] p-4 dark:bg-[#18231E]">
    <Card className="w-full max-w-xl space-y-6 border border-[#E3EAE4] p-6 shadow-xl dark:border-[#354A3D] sm:p-8">
      <header className="space-y-2 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[#E7EFE8] text-[#234B3A] shadow-inner dark:bg-[#202E27] dark:text-[#8FAF9A]"><KeyRound className="h-8 w-8" aria-hidden="true" /></div>
        <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">Reset your password</h1>
        <p className="text-sm text-[#78847C] dark:text-[#B1BDB4]">Use your secure Nestora link to choose a new password.</p>
      </header>

      {validation === 'invalid' && <div role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0" /><div className="space-y-3 text-sm"><p>This password reset link is invalid, expired, or has already been used.</p><Link to="/auth/forgot-password"><Button variant="outline" size="sm">Request a new reset link</Button></Link></div></div>}
      {validation === 'error' && <div role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0" /><div className="space-y-3 text-sm"><p>We couldn’t verify this link. Check your connection and try again.</p><Button variant="outline" size="sm" onClick={() => { setValidation('loading'); void authService.validatePasswordResetToken(token).then(({ valid }) => setValidation(valid ? 'valid' : 'invalid')).catch(() => setValidation('error')); }} icon={<RefreshCw className="h-4 w-4" />}>Retry verification</Button></div></div>}
      {validation === 'valid' && !showForm && !success && <section className="space-y-4 rounded-2xl border border-[#E3EAE4] bg-[#F7F9F6] p-5 text-center dark:border-[#354A3D] dark:bg-[#1D2A23]"><div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E7EFE8] text-[#234B3A] dark:bg-[#202E27] dark:text-[#8FAF9A]"><ShieldCheck className="h-5 w-5" aria-hidden="true" /></div><h2 className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">Your link is ready</h2><p className="text-sm leading-6 text-[#78847C] dark:text-[#B1BDB4]">The link is valid. Continue when you’re ready to set a new password.</p><Button className="w-full justify-center" onClick={() => setShowForm(true)}>Change Password</Button></section>}
      {validation === 'valid' && showForm && !success && <form onSubmit={(event) => void submit(event)} className="space-y-4">
        {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span></div>}
        <div className="relative"><Input label="New Password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" className="pr-11" required aria-describedby="reset-password-policy" /><button type="button" className="absolute right-3 top-[31px] rounded-md p-1 text-[#78847C] hover:text-[#202B25] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234B3A] dark:text-[#B1BDB4] dark:hover:text-[#F1F4F0]" aria-label={showPassword ? 'Hide new password' : 'Show new password'} onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div>
        <p id="reset-password-policy" className="-mt-2 text-[11px] text-[#78847C] dark:text-[#B1BDB4]">At least 8 characters, with uppercase, lowercase, and a number; maximum 72 UTF-8 bytes.</p>
        <div className="relative"><Input label="Confirm New Password" type={showConfirmation ? 'text' : 'password'} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Enter the new password again" className="pr-11" required /><button type="button" className="absolute right-3 top-[31px] rounded-md p-1 text-[#78847C] hover:text-[#202B25] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234B3A] dark:text-[#B1BDB4] dark:hover:text-[#F1F4F0]" aria-label={showConfirmation ? 'Hide password confirmation' : 'Show password confirmation'} onClick={() => setShowConfirmation((shown) => !shown)}>{showConfirmation ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div>
        <Button type="submit" className="w-full justify-center" disabled={isSubmitting} isLoading={isSubmitting}>Save New Password</Button>
      </form>}
      {success && <div role="status" className="flex items-start gap-3 rounded-2xl border border-[#CFE0D1] bg-[#E7EFE8] p-4 text-[#234B3A] dark:border-[#466452] dark:bg-[#26372E] dark:text-[#B1C9B6]"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" /><div className="space-y-1 text-sm"><p className="font-semibold">Your password has been changed.</p><p>Taking you to Login…</p></div></div>}
      <div className="flex items-center justify-center gap-2 border-t border-[#E3EAE4] pt-4 text-xs text-[#78847C] dark:border-[#354A3D] dark:text-[#B1BDB4]"><Link to="/auth/login" className="inline-flex items-center gap-1.5 font-semibold hover:text-[#202B25] dark:hover:text-[#F1F4F0]"><ArrowLeft className="h-3.5 w-3.5" />Back to Sign In</Link></div>
    </Card>
  </main>;
};
