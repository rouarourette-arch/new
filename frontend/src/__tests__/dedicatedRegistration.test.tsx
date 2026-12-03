import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../contexts/AuthContext';
import { DedicatedRegisterPage, registrationJourneys } from '../pages/shared-core/DedicatedRegisterPage';
import { RegisterPage } from '../pages/shared-core/RegisterPage';
import { authService } from '../services/authService';
import { apiClient, ApiError } from '../services/apiClient';
import { RegistrationSubmissionLock, toAccountRegistrationPayload, validateRegistrationFields } from '../services/registrationValidation';

afterEach(() => {
  vi.restoreAllMocks();
  apiClient.clearSession();
});

function renderRegistrationJourney(experience: string): string {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[`/auth/register/${experience}`]}>
      <AuthProvider>
        <Routes>
          <Route path="/auth/register/:experience" element={<DedicatedRegisterPage />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

function renderInvitationRegistration(): string {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={['/auth/register?redirect=%2Finvitations%2Finvite-token&email=member%40example.com']}>
      <AuthProvider>
        <RegisterPage />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('dedicated account registration journeys', () => {
  it.each([
    ['owner', 'Create your workspace', '/app/workspaces/create'],
    ['living-member', 'Join a shared home', '/app/living/discovery'],
    ['buildings-member', 'Join a building community', '/app/buildings/discovery'],
    ['provider', 'Work with Nestora communities', '/app/provider/setup'],
  ])('renders the %s form and records only its navigation destination', (experience, heading, destination) => {
    const markup = renderRegistrationJourney(experience);
    expect(markup).toContain(heading);
    expect(markup).toContain('Full Name');
    expect(markup).toContain('Email Address');
    expect(markup).toContain('Confirm Password');
    expect(registrationJourneys[experience as keyof typeof registrationJourneys].nextPath).toBe(destination);
    expect(registrationJourneys[experience as keyof typeof registrationJourneys].onboardingJourney).toBe({
      owner: 'OWNER',
      'living-member': 'LIVING_MEMBER',
      'buildings-member': 'BUILDINGS_MEMBER',
      provider: 'PROVIDER',
    }[experience]);
    expect(markup).toContain('This creates your account only.');
  });

  it('uses backend-matching registration field validation', () => {
    expect(validateRegistrationFields({ fullName: ' ', email: 'bad', password: 'weak', confirmPassword: '' })).toMatchObject({
      fullName: 'Enter your full name.',
      email: 'Enter a valid email address.',
      password: expect.any(String),
      confirmPassword: 'Confirm your password.',
    });
    expect(validateRegistrationFields({ fullName: 'a'.repeat(121), email: 'a'.repeat(250) + '@x.com', password: 'ValidPass123', confirmPassword: 'Different123' })).toMatchObject({
      fullName: expect.stringContaining('120'),
      email: expect.stringContaining('255'),
      confirmPassword: 'Passwords do not match.',
    });
    expect(validateRegistrationFields({ fullName: 'Member Name', email: 'member@example.com', password: 'ValidPass123', confirmPassword: 'ValidPass123' })).toEqual({});
  });

  it('requires eight password characters while respecting the backend byte limit', () => {
    expect(authService.validatePassword('Ab1éxyz').valid).toBe(false);
    expect(authService.validatePassword('Ab1éxyzz').valid).toBe(true);
    expect(authService.validatePassword(`${'A'.repeat(70)}a1`).valid).toBe(true);
    expect(authService.validatePassword(`${'A'.repeat(71)}a1`).valid).toBe(false);
  });

  it('sends only the verified account payload and accepts the backend session response', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      user: { id: 'account-id', fullName: 'Member Name', email: 'member@example.com' },
      accessToken: 'session-token',
    });

    const result = await authService.register({
      name: ' Member Name ',
      email: ' MEMBER@EXAMPLE.COM ',
      password: 'ValidPass123',
      onboardingJourney: 'LIVING_MEMBER',
    });

    expect(post).toHaveBeenCalledWith('/auth/register', {
      fullName: 'Member Name',
      email: 'member@example.com',
      password: 'ValidPass123',
      onboardingJourney: 'LIVING_MEMBER',
    });
    expect(result).toMatchObject({ success: true, user: { id: 'account-id' } });
    expect(apiClient.getToken()).toBe('session-token');
  });

  it('keeps confirm password in the form only, and assigns no role or workspace fields', () => {
    expect(toAccountRegistrationPayload({
      fullName: ' Member Name ',
      email: ' MEMBER@EXAMPLE.COM ',
      password: 'ValidPass123',
    }, 'LIVING_MEMBER')).toEqual({
      name: 'Member Name',
      email: 'member@example.com',
      password: 'ValidPass123',
      onboardingJourney: 'LIVING_MEMBER',
    });
  });

  it('returns duplicate-email and network/server errors without a success result', async () => {
    vi.spyOn(apiClient, 'post')
      .mockRejectedValueOnce(new ApiError('An account with this email already exists', 409))
      .mockRejectedValueOnce(new ApiError('Registration service unavailable', 503));

    const duplicate = await authService.register({ name: 'Member', email: 'member@example.com', password: 'ValidPass123' });
    const serverFailure = await authService.register({ name: 'Member', email: 'member@example.com', password: 'ValidPass123' });
    expect(duplicate).toEqual({ success: false, error: 'An account with this email already exists' });
    expect(serverFailure).toEqual({ success: false, error: 'Registration service unavailable' });
  });

  it('blocks a second submission while registration is pending and unlocks afterwards', () => {
    const lock = new RegistrationSubmissionLock();
    expect(lock.acquire()).toBe(true);
    expect(lock.isLocked).toBe(true);
    expect(lock.acquire()).toBe(false);
    lock.release();
    expect(lock.isLocked).toBe(false);
    expect(lock.acquire()).toBe(true);
  });

  it('preserves invitation context and waits for the backend preview before setting the invited email', () => {
    const markup = renderInvitationRegistration();
    expect(markup).toContain('Set up your account to join your invited workspace');
    expect(markup).toContain('Create Account &amp; Continue');
    expect(markup).not.toContain('value="member@example.com"');
    expect(markup).toContain('disabled="" placeholder="jordan@example.com"');
    expect(markup).toContain('/auth/login?redirect=%2Finvitations%2Finvite-token');
  });
});
