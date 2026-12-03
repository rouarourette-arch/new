import React from 'react';
import { PublicHomePage } from '../pages/shared-core/PublicHomePage';
import { WelcomePage } from '../pages/shared-core/WelcomePage';
import { PUBLIC_HOME_PATH } from './publicNavigation';

export const publicHomepageRoute = {
  path: PUBLIC_HOME_PATH,
  element: <PublicHomePage />,
};

export const welcomePageRoute = {
  path: '/welcome',
  element: <WelcomePage />,
};
