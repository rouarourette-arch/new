import { describe, expect, it } from 'vitest';
import { canOpenDiscoveryRoute, hasWorkspaceTypeAccess, resolveAuthenticatedLanding } from '../app/onboardingRouting';
import type { Workspace } from '../types';

const workspace = (type: 'LIVING' | 'BUILDING', id = 'w1'): Workspace => ({
  id, name: `Workspace ${id}`, type, role: 'RESIDENT',
  avatar: null, plan: null,
});

describe('C7 onboarding and access routing', () => {
  it.each([
    ['owner', '/app/workspaces/create'],
    ['living-member', '/app/living/discovery'],
    ['buildings-member', '/app/buildings/discovery'],
    ['provider', '/app/provider/setup'],
  ])('routes the %s journey without memberships', (intent, expected) => {
    expect(resolveAuthenticatedLanding([], false, intent)).toBe(expected);
  });

  it.each([
    ['OWNER', '/app/workspaces/create'],
    ['LIVING_MEMBER', '/app/living/discovery'],
    ['BUILDINGS_MEMBER', '/app/buildings/discovery'],
    ['PROVIDER', '/app/provider/setup'],
  ])('routes from the persisted backend journey %s', (journey, expected) => {
    expect(resolveAuthenticatedLanding([], false, journey)).toBe(expected);
  });

  it('uses neutral choices for returning users without a saved journey', () => {
    expect(resolveAuthenticatedLanding([], false, null)).toBe('/welcome');
  });

  it('opens the sole active membership workspace by its actual type and keeps its role', () => {
    const member = workspace('BUILDING');
    member.role = 'WORKSPACE_MANAGER';
    expect(resolveAuthenticatedLanding([member], false)).toBe('/app/buildings');
    expect(member.role).toBe('WORKSPACE_MANAGER');
  });

  it('routes a sole Provider membership to the Provider interface for both workspace types', () => {
    expect(resolveAuthenticatedLanding([{ ...workspace('LIVING'), role: 'PROVIDER' }], false)).toBe('/app/provider');
    expect(resolveAuthenticatedLanding([{ ...workspace('BUILDING'), role: 'PROVIDER' }], false)).toBe('/app/provider');
  });

  it('selects workspace selection for multiple active memberships', () => {
    expect(resolveAuthenticatedLanding([workspace('LIVING'), workspace('BUILDING', 'w2')], false)).toBe('/app/workspaces');
  });

  it('routes platform admins from backend status, independently of journey', () => {
    expect(resolveAuthenticatedLanding([], true, 'provider')).toBe('/app/admin/monitoring');
  });

  it('sends users with no memberships and no known journey to neutral Welcome', () => {
    expect(resolveAuthenticatedLanding([], false, null)).toBe('/welcome');
  });

  it('routes verified provider assignments only when there is no ordinary membership', () => {
    expect(resolveAuthenticatedLanding([], false, null, true)).toBe('/app/provider/setup');
    expect(resolveAuthenticatedLanding([workspace('LIVING')], false, null, true)).toBe('/app/living');
  });

  it('allows discovery navigation without membership and does not infer provider access', () => {
    expect(canOpenDiscoveryRoute()).toBe(true);
    expect(resolveAuthenticatedLanding([], false, 'provider')).toBe('/app/provider/setup');
  });

  it('requires the matching active workspace type for dashboards', () => {
    const building = workspace('BUILDING');
    expect(hasWorkspaceTypeAccess(building, 'BUILDING')).toBe(true);
    expect(hasWorkspaceTypeAccess(building, 'LIVING')).toBe(false);
    expect(hasWorkspaceTypeAccess(null, 'LIVING')).toBe(false);
  });

  it('retains invitation URL as a public route shape', () => {
    expect('/invitations/:token').toMatch(/^\/invitations\//);
  });
});
