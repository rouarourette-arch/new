export const WELCOME_DESTINATIONS = {
  owner: '/auth/register/owner',
  livingMember: '/auth/register/living-member',
  buildingsMember: '/auth/register/buildings-member',
  provider: '/auth/register/provider',
  login: '/auth/login',
} as const;

interface WelcomeChoice {
  id: 'owner' | 'join' | 'provider' | 'login';
  title: string;
  destination: string | null;
}

export const WELCOME_CHOICES: readonly WelcomeChoice[] = [
  { id: 'owner', title: 'Create a Workspace', destination: WELCOME_DESTINATIONS.owner },
  { id: 'join', title: 'Join a Workspace', destination: null },
  { id: 'provider', title: 'Work as a Provider', destination: WELCOME_DESTINATIONS.provider },
  { id: 'login', title: 'I already have an account — Login', destination: WELCOME_DESTINATIONS.login },
] as const;

export const WELCOME_MEMBER_CHOICES = [
  { id: 'living', title: 'Living Member', destination: WELCOME_DESTINATIONS.livingMember },
  { id: 'buildings', title: 'Buildings Member', destination: WELCOME_DESTINATIONS.buildingsMember },
] as const;
