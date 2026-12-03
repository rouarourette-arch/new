import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { PasswordSubmissionLock } from '../../services/passwordFlow';

export const ChangePasswordPage: React.FC = () => {
  const { changePassword } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const submitLock = useRef(new PasswordSubmissionLock());

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isLoading || !submitLock.current.acquire()) return;
    setError('');
    setIsLoading(true);
    try {
      const result = await changePassword(currentPassword, newPassword, confirmPassword);
      if (!result.success) {
        setError(result.error || 'Password could not be changed.');
        return;
      }
      navigate('/auth/login', { replace: true, state: { passwordChangeConfirmed: true } });
    } catch {
      setError('Password could not be changed. Check your connection and try again.');
    } finally {
      submitLock.current.release();
      setIsLoading(false);
    }
  };

  const passwordField = (label: string, value: string, setValue: (value: string) => void, visible: boolean, setVisible: (value: boolean) => void, autoComplete: 'current-password' | 'new-password') => (
    <div className="relative"><Input label={label} type={visible ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={(event) => setValue(event.target.value)} className="pr-11" required /><button type="button" className="absolute right-3 top-[31px] rounded-md p-1 text-[#78847C] hover:text-[#202B25] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234B3A] dark:text-[#B1BDB4] dark:hover:text-[#F1F4F0]" aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`} onClick={() => setVisible(!visible)}>{visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div>
  );

  return <div className="space-y-6">
    <header className="text-center">
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E7EFE8] text-[#234B3A] dark:bg-[#202E27] dark:text-[#8FAF9A]"><KeyRound className="h-5 w-5" aria-hidden="true" /></div>
      <h1 className="text-xl font-bold text-[#202B25] dark:text-[#F1F4F0]">Change your password</h1>
      <p className="mt-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">Confirm your current password, then choose a new one.</p>
    </header>
    {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span></div>}
    <form onSubmit={handleSubmit} className="space-y-4">
      {passwordField('Current Password', currentPassword, setCurrentPassword, showCurrent, setShowCurrent, 'current-password')}
      {passwordField('New Password', newPassword, setNewPassword, showNew, setShowNew, 'new-password')}
      <p className="-mt-2 text-[11px] text-[#78847C] dark:text-[#B1BDB4]">At least 8 characters, with uppercase, lowercase, and a number; maximum 72 UTF-8 bytes.</p>
      {passwordField('Confirm New Password', confirmPassword, setConfirmPassword, showConfirm, setShowConfirm, 'new-password')}
      <Button type="submit" className="w-full" isLoading={isLoading} disabled={isLoading}>Change Password</Button>
    </form>
    <div role="note" className="flex items-start gap-2 rounded-xl border border-[#E3EAE4] bg-[#F7F9F6] p-3 text-xs text-[#526057] dark:border-[#354A3D] dark:bg-[#1D2A23] dark:text-[#C5CEC7]"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#234B3A] dark:text-[#8FAF9A]" /><span>For your security, changing your password signs out active sessions. You’ll need to sign in again.</span></div>
    <div className="border-t border-[#E3EAE4] pt-4 text-center dark:border-[#354A3D]"><Link to="/auth/forgot-password" className="text-xs font-semibold text-[#234B3A] hover:underline dark:text-[#8FAF9A]">Forgot your current password?</Link><br /><Link to="/app/profile" className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#78847C] hover:text-[#202B25] dark:text-[#B1BDB4] dark:hover:text-[#F1F4F0]"><ArrowLeft className="h-3.5 w-3.5" />Back to Profile</Link></div>
  </div>;
};
