import React, { isValidElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { WELCOME_CHOICES, WELCOME_DESTINATIONS, WELCOME_MEMBER_CHOICES } from '../app/welcomeNavigation';
import { publicHomepageRoute, welcomePageRoute } from '../app/publicRoutes';
import { WelcomePage } from '../pages/shared-core/WelcomePage';

function renderWelcomePage(): string {
  return renderToStaticMarkup(
    <MemoryRouter>
      <WelcomePage />
    </MemoryRouter>,
  );
}

describe('Nestora Welcome Page', () => {
  it('is configured as a public route beside the public homepage', () => {
    expect(welcomePageRoute.path).toBe('/welcome');
    expect(isValidElement(welcomePageRoute.element)).toBe(true);
    expect((welcomePageRoute.element as ReactElement).type).toBe(WelcomePage);
    expect(publicHomepageRoute.path).toBe('/');
  });

  it('shows all four journey choices and links direct journeys to existing routes', () => {
    const markup = renderWelcomePage();
    for (const choice of WELCOME_CHOICES) expect(markup).toContain(choice.title);
    expect(markup).toContain(`href="${WELCOME_DESTINATIONS.owner}"`);
    expect(markup).toContain(`href="${WELCOME_DESTINATIONS.provider}"`);
    expect(markup).toContain(`href="${WELCOME_DESTINATIONS.login}"`);
    expect(markup).toContain('aria-expanded="false"');
  });

  it('offers Living and Buildings member journeys as the Join choices', () => {
    const markup = renderWelcomePage();
    expect(markup).toContain('Choose Living or Buildings');
    expect(WELCOME_MEMBER_CHOICES.map((choice) => choice.title)).toEqual([
      'Living Member',
      'Buildings Member',
    ]);
    expect(WELCOME_MEMBER_CHOICES.map((choice) => choice.destination)).toEqual([
      WELCOME_DESTINATIONS.livingMember,
      WELCOME_DESTINATIONS.buildingsMember,
    ]);
    expect(markup).toContain('aria-controls="member-journey-options"');
  });

  it('keeps invitation use directed to the existing invitation link flow', () => {
    expect(renderWelcomePage()).toContain('Continue using the invitation link you received.');
  });
});
