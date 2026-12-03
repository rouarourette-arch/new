import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, Mail } from 'lucide-react';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { authService } from '../../services/authService';
import { PasswordSubmissionLock } from '../../services/passwordFlow';

const genericResetMessage = 'If an account matches that email, password reset instructions may arrive shortly. This message is the same whether or not an account exists.';

export const PasswordResetPage: React.FC = () => {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [developmentResetUrl, setDevelopmentResetUrl] = useState<string | null>(null);
  const submitLock = useRef(new PasswordSubmissionLock());

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isLoading || !submitLock.current.acquire()) return;
    setError('');
    setIsLoading(true);
    try {
      const result = await resetPassword(email);
      if (!result.success) setError(result.error || 'Password recovery could not be requested.');
      else {
        setIsSubmitted(true);
        if (import.meta.env.DEV) setDevelopmentResetUrl(await authService.getDevelopmentPasswordResetLink(email));
      }
    } catch {
      setError('Password recovery could not be requested. Check your connection and try again.');
    } finally {
      submitLock.current.release();
      setIsLoading(false);
    }
  };

  if (isSubmitted) return <div className="space-y-6 text-center">
    <div><h1 className="text-xl font-bold text-[#202B25] dark:text-[#F1F4F0]">Check your email</h1><p className="mt-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">Password recovery request received.</p></div>
    <div role="status" className="space-y-3 rounded-2xl border border-[#234B3A]/15 bg-[#E7EFE8] p-5 text-sm text-[#234B3A] dark:border-[#8FAF9A]/30 dark:bg-[#354A3D]/50 dark:text-[#B1C9B6]"><CheckCircle2 className="mx-auto h-8 w-8" /><p>{genericResetMessage}</p></div>
    {import.meta.env.DEV && developmentResetUrl && <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-left text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"><p className="font-semibold">Local development reset link</p><p className="mt-1 text-xs">This link is available only in development and expires after one hour.</p><a href={developmentResetUrl} className="mt-2 inline-block break-all font-semibold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234B3A]">Open password reset link</a></div>}
    <Link to="/auth/login"><Button variant="outline" className="w-full">Back to Sign In</Button></Link>
  </div>;

  return <div className="space-y-6">
    <div className="text-center"><div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E7EFE8] text-[#234B3A] dark:bg-[#202E27] dark:text-[#8FAF9A]"><KeyRound className="h-5 w-5" aria-hidden="true" /></div><h1 className="text-xl font-bold text-[#202B25] dark:text-[#F1F4F0]">Reset your password</h1><p className="mt-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">Enter your email to request password recovery instructions.</p></div>
    {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span></div>}
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4"><Input label="Email Address" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" leftIcon={<Mail className="h-4 w-4" />} maxLength={255} required /><Button type="submit" className="w-full" isLoading={isLoading} disabled={isLoading}>Send Recovery Link</Button></form>
    <div className="border-t border-[#E3EAE4] pt-4 text-center dark:border-[#354A3D]"><Link to="/auth/login" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#78847C] hover:text-[#202B25] dark:text-[#B1BDB4] dark:hover:text-[#F1F4F0]"><ArrowLeft className="h-3.5 w-3.5" />Back to Sign In</Link></div>
  </div>;
};
