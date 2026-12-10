import { resolveBuildingDocumentsAccess } from './buildingDocumentsAccess';

describe('building document workspace role access', () => {
  it.each([
    ['OWNER', 'OWNER'],
    ['WORKSPACE_OWNER', 'OWNER'],
    ['MANAGER', 'MANAGER'],
    ['WORKSPACE_MANAGER', 'MANAGER'],
    ['RESIDENT', 'RESIDENT'],
    ['PROVIDER', 'PROVIDER'],
  ])('normalizes %s to %s and applies repository permissions', (rawRole, expectedRole) => {
    const result = resolveBuildingDocumentsAccess(rawRole, ['documents:manage', 'documents:view_restricted']);
    expect(result.role).toBe(expectedRole);
    expect(result.canRead).toBe(expectedRole !== 'PROVIDER');
    expect(result.canManage).toBe(['OWNER', 'MANAGER'].includes(expectedRole));
    expect(result.canManageRestricted).toBe(['OWNER', 'MANAGER'].includes(expectedRole));
  });

  it('keeps residents read only even if stale data grants document management permissions', () => {
    expect(resolveBuildingDocumentsAccess('RESIDENT', ['documents:manage', 'documents:view_restricted']))
      .toEqual({ role: 'RESIDENT', canRead: true, canManage: false, canManageRestricted: false });
  });

  it('requires the existing management permission for a manager and restricted-view permission for private categories', () => {
    expect(resolveBuildingDocumentsAccess('WORKSPACE_MANAGER', ['documents:manage']))
      .toEqual({ role: 'MANAGER', canRead: true, canManage: true, canManageRestricted: false });
    expect(resolveBuildingDocumentsAccess('MANAGER', ['documents:view_restricted']))
      .toEqual({ role: 'MANAGER', canRead: true, canManage: false, canManageRestricted: true });
  });
});
