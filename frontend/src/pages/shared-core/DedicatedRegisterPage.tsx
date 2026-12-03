import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Home,
  Lock,
  Mail,
  ShieldCheck,
  User,
  Wrench,
} from 'lucide-react';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { authService } from '../../services/authService';
import { RegistrationSubmissionLock, toAccountRegistrationPayload, validateRegistrationFields, type RegistrationFieldErrors } from '../../services/registrationValidation';

export const registrationJourneys = {
  owner: {
    title: 'Create your workspace',
    subtitle: 'Start a home or building community on Nestora.',
    intro: 'Create your account first. You can then set up a Living or Buildings workspace in the next step.',
    icon: Home,
    nextPath: '/app/workspaces/create',
    onboardingJourney: 'OWNER',
  },
  'living-member': {
    title: 'Join a shared home',
    subtitle: 'Create your account to find a Nestora Living space.',
    intro: 'Create your account to continue to Living discovery. Workspace membership is handled separately.',
    icon: Home,
    nextPath: '/app/living/discovery',
    onboardingJourney: 'LIVING_MEMBER',
  },
  'buildings-member': {
    title: 'Join a building community',
    subtitle: 'Create your account to find a Nestora Buildings space.',
    intro: 'Create your account to continue to Buildings discovery. Workspace membership is handled separately.',
    icon: Building2,
    nextPath: '/app/buildings/discovery',
    onboardingJourney: 'BUILDINGS_MEMBER',
  },
  provider: {
    title: 'Work with Nestora communities',
    subtitle: 'Create your provider account.',
    intro: 'Create your account to continue to provider setup. Provider profiles and assignments are handled separately.',
    icon: Wrench,
    nextPath: '/app/provider/setup',
    onboardingJourney: 'PROVIDER',
  },
} as const;

type ExperienceKey = keyof typeof registrationJourneys;

export const DedicatedRegisterPage: React.FC = () => {
  const { experience = '' } = useParams<{ experience: string }>();
  const page = registrationJourneys[experience as ExperienceKey];
  const { register } = useAuth();
  const navigate = useNavigate();
  const submitLock = useRef(new RegistrationSubmissionLock());
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<RegistrationFieldErrors>({});
  const [serverError, setServerError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);

  useEffect(() => {
    if (!page) return;
    try {
      // This preference guides the post-registration route only. It grants no access.
      sessionStorage.setItem('nestora_onboarding_intent', experience);
    } catch {
      // Session storage is an optional navigation preference.
    }
  }, [experience, page]);

  if (!page) {
    return (
      <div className="text-center">
        <h1 className="text-xl font-bold">Registration page not found</h1>
        <Link to="/welcome" className="mt-4 inline-block text-sm font-bold text-[#234B3A] hover:underline">Return to Welcome</Link>
      </div>
    );
  }

  const Icon = page.icon;

  const clearFieldError = (field: keyof RegistrationFieldErrors) => {
    setErrors((current) => ({ ...current, [field]: undefined }));
    setServerError('');
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!submitLock.current.acquire()) return;

    const nextErrors = validateRegistrationFields({ fullName, email, password, confirmPassword });
    setErrors(nextErrors);
    setServerError('');
    if (Object.keys(nextErrors).length > 0) {
      submitLock.current.release();
      return;
    }

    setIsLoading(true);
    try {
      // Confirm Password is checked client-side and omitted from the request.
      const response = await register(toAccountRegistrationPayload({ fullName, email, password }, page.onboardingJourney));

      if (!response.success) {
        setServerError(response.error || 'Registration failed. Please try again.');
        return;
      }

      navigate(page.nextPath, { replace: true });
    } catch (error: unknown) {
      setServerError(error instanceof Error ? error.message : 'Registration failed. Please try again.');
    } finally {
      submitLock.current.release();
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="text-center">
        <span className="mx-auto inline-flex rounded-2xl bg-[#E7EFE8] p-3 text-[#234B3A]"><Icon aria-hidden="true" className="h-6 w-6" /></span>
        <h1 className="mt-3 text-xl font-bold text-[#202B25] dark:text-[#F1F4F0]">{page.title}</h1>
        <p className="mt-1 text-xs leading-5 text-[#78847C] dark:text-[#B1BDB4]">{page.subtitle}</p>
      </header>

      <div className="rounded-xl border border-[#234B3A]/15 bg-[#E7EFE8]/70 p-4 text-sm leading-6 text-[#40584A] dark:border-[#8FAF9A]/25 dark:bg-[#202E27] dark:text-[#B1BDB4]">{page.intro}</div>

      {serverError && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          label="Full Name"
          autoComplete="name"
          value={fullName}
          onChange={(event) => { setFullName(event.target.value); clearFieldError('fullName'); }}
          placeholder="Your full name"
          leftIcon={<User aria-hidden="true" className="h-4 w-4" />}
          error={errors.fullName}
          maxLength={120}
          required
        />
        <Input
          label="Email Address"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => { setEmail(event.target.value); clearFieldError('email'); }}
          placeholder="you@example.com"
          leftIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
          error={errors.email}
          maxLength={255}
          required
        />
        <div className="relative">
          <Input
            label="Password"
            type={showPasswords ? 'text' : 'password'}
            autoComplete="new-password"
            value={password}
            onChange={(event) => { setPassword(event.target.value); clearFieldError('password'); }}
            placeholder="Create a password"
            leftIcon={<Lock aria-hidden="true" className="h-4 w-4" />}
            helperText="8–72 characters in UTF-8, with uppercase, lowercase, and a number."
            error={errors.password}
            className="pr-12"
            required
          />
          <button
            type="button"
            onClick={() => setShowPasswords((visible) => !visible)}
            aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
            aria-pressed={showPasswords}
            className="absolute right-3 top-[29px] rounded-md p-1 text-[#78847C] hover:bg-[#E7EFE8] hover:text-[#234B3A] focus:outline-none focus:ring-2 focus:ring-[#234B3A]/30 dark:text-[#B1BDB4]"
          >
            {showPasswords ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
          </button>
        </div>
        <Input
          label="Confirm Password"
          type={showPasswords ? 'text' : 'password'}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => { setConfirmPassword(event.target.value); clearFieldError('confirmPassword'); }}
          placeholder="Enter your password again"
          leftIcon={<Lock aria-hidden="true" className="h-4 w-4" />}
          error={errors.confirmPassword}
          required
        />

        <Button
          type="submit"
          className="w-full"
          isLoading={isLoading}
          icon={<ArrowRight aria-hidden="true" className="h-4 w-4" />}
          iconPosition="right"
        >
          Create account
        </Button>
      </form>

      <div className="flex items-start gap-2 rounded-xl border border-[#234B3A]/10 bg-[#E7EFE8]/40 p-3 text-[11px] leading-5 text-[#78847C] dark:border-[#8FAF9A]/20 dark:bg-[#354A3D]/30 dark:text-[#B1BDB4]">
        <ShieldCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#234B3A] dark:text-[#8FAF9A]" />
        <span>This creates your account only. Workspace ownership, membership, and provider setup are handled in their separate journeys.</span>
      </div>

      <div className="border-t border-[#E3EAE4] pt-4 text-center text-xs text-[#78847C] dark:border-[#354A3D] dark:text-[#B1BDB4]">
        Already have an account? <Link to="/auth/login" className="font-bold text-[#234B3A] hover:underline dark:text-[#8FAF9A]">Login</Link>
      </div>
    </div>
  );
};
