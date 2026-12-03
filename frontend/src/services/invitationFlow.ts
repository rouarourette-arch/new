import { resolveLoginRedirect } from '../app/onboardingRouting';

export function getInvitationTokenFromRedirect(redirect: string | null | undefined): string | null {
  const safeRedirect = resolveLoginRedirect(redirect);
  const match = safeRedirect?.match(/^\/invitations\/([^/]+)$/);
  if (!match?.[1]) return null;
  try {
    const token = decodeURIComponent(match[1]);
    return token.trim() ? token : null;
  } catch {
    return null;
  }
}

export function invitationEmailMatches(accountEmail: string | null | undefined, invitedEmail: string | null | undefined): boolean {
  return Boolean(accountEmail && invitedEmail)
    && accountEmail!.trim().toLowerCase() === invitedEmail!.trim().toLowerCase();
}
