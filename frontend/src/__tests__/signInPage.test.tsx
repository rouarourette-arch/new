import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '../contexts/AuthContext';
import { DataProvider } from '../contexts/DataContext';
import { SignInPage } from '../pages/shared-core/SignInPage';

function renderSignIn(path: string): string {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <DataProvider>
          <SignInPage />
        </DataProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('unified Nestora login page', () => {
  it('provides one email-and-password form for every account type', () => {
    const markup = renderSignIn('/auth/login');
    expect(markup).toContain('Sign in to Nestora');
    expect(markup).toContain('Email Address');
    expect(markup).toContain('Password');
    expect(markup).toContain('Forgot password?');
    expect(markup).not.toContain('Choose account type');
    expect(markup).not.toContain('Provider Login');
    expect(markup).not.toContain('Owner Login');
  });

  it('preserves an invitation redirect when navigating from login to registration', () => {
    const markup = renderSignIn('/auth/login?redirect=%2Finvitations%2Finvite-token');
    expect(markup).toContain('/auth/register?redirect=%2Finvitations%2Finvite-token');
  });

  it('shows the confirmed password reset and change messages on the unified login page', () => {
    const reset = renderToStaticMarkup(
      <MemoryRouter initialEntries={[{ pathname: '/auth/login', state: { passwordReset: true } }]}>
        <AuthProvider><DataProvider><SignInPage /></DataProvider></AuthProvider>
      </MemoryRouter>,
    );
    const changed = renderToStaticMarkup(
      <MemoryRouter initialEntries={[{ pathname: '/auth/login', state: { passwordChangeConfirmed: true } }]}>
        <AuthProvider><DataProvider><SignInPage /></DataProvider></AuthProvider>
      </MemoryRouter>,
    );
    expect(reset).toContain('Your password was reset. Sign in with your new password.');
    expect(changed).toContain('Your password was changed. Please sign in again.');
  });
});
