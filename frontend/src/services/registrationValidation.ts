import { authService } from './authService';

export interface RegistrationFields {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export function toAccountRegistrationPayload(
  fields: Pick<RegistrationFields, 'fullName' | 'email' | 'password'>,
  onboardingJourney?: 'OWNER' | 'LIVING_MEMBER' | 'BUILDINGS_MEMBER' | 'PROVIDER',
): { name: string; email: string; password: string; onboardingJourney?: 'OWNER' | 'LIVING_MEMBER' | 'BUILDINGS_MEMBER' | 'PROVIDER' } {
  return {
    name: fields.fullName.trim(),
    email: fields.email.trim().toLowerCase(),
    password: fields.password,
    ...(onboardingJourney ? { onboardingJourney } : {}),
  };
}

export type RegistrationFieldErrors = Partial<
  Record<keyof RegistrationFields, string>
>;

export class RegistrationSubmissionLock {
  private locked = false;

  acquire(): boolean {
    if (this.locked) return false;
    this.locked = true;
    return true;
  }

  release(): void {
    this.locked = false;
  }

  get isLocked(): boolean {
    return this.locked;
  }
}

export function validateRegistrationFields(
  fields: RegistrationFields,
): RegistrationFieldErrors {
  const errors: RegistrationFieldErrors = {};
  const fullName = fields.fullName.trim();
  const email = fields.email.trim();

  if (!fullName) errors.fullName = 'Enter your full name.';
  else if (fullName.length > 120) errors.fullName = 'Full name must be 120 characters or fewer.';

  if (!email) errors.email = 'Enter your email address.';
  else if (!authService.validateEmail(email)) errors.email = 'Enter a valid email address.';
  else if (email.length > 255) errors.email = 'Email address must be 255 characters or fewer.';

  const passwordValidation = authService.validatePassword(fields.password);
  if (!passwordValidation.valid) errors.password = passwordValidation.message;

  if (!fields.confirmPassword) errors.confirmPassword = 'Confirm your password.';
  else if (fields.confirmPassword !== fields.password) errors.confirmPassword = 'Passwords do not match.';

  return errors;
}
