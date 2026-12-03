import React, { isValidElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PUBLIC_HOME_PATH, PUBLIC_LOGIN_PATH, PUBLIC_ONBOARDING_PATH } from '../app/publicNavigation';
import { publicHomepageRoute } from '../app/publicRoutes';
import { PublicHomePage } from '../pages/shared-core/PublicHomePage';

function renderHomepage(): string {
  return renderToStaticMarkup(
    <MemoryRouter>
      <PublicHomePage />
    </MemoryRouter>,
  );
}

describe('Nestora public homepage', () => {
  it('is mounted directly on the public root route', () => {
    expect(publicHomepageRoute.path).toBe(PUBLIC_HOME_PATH);
    expect(publicHomepageRoute.path).toBe('/');
    expect(isValidElement(publicHomepageRoute.element)).toBe(true);
    expect((publicHomepageRoute.element as ReactElement).type).toBe(PublicHomePage);
  });

  it('renders login and onboarding links to the existing routes', () => {
    const markup = renderHomepage();
    expect(markup).toContain(`href="${PUBLIC_LOGIN_PATH}"`);
    expect(markup).toContain(`href="${PUBLIC_ONBOARDING_PATH}"`);
    expect(markup).not.toContain('href="/auth/register"');
  });

  it('renders semantic navigation and all primary sections', () => {
    const markup = renderHomepage();
    expect(markup).toContain('<main');
    expect(markup).toContain('aria-label="Main navigation"');
    expect(markup).toContain('id="hero-title"');
    expect(markup).toContain('id="living"');
    expect(markup).toContain('id="buildings"');
    expect(markup).toContain('id="features"');
    expect(markup).toContain('id="how-it-works"');
    expect(markup).toContain('One platform.');
    expect(markup).toContain('Better shared');
  });
});
