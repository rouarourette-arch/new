/** UI visibility derived from the active workspace membership returned by NestJS. */
export function getWorkspaceMemberCapabilities(
  role: string | undefined,
  permissions: readonly string[] = [],
) {
  const isOwner = role === 'WORKSPACE_OWNER' || role === 'OWNER';
  const held = new Set(permissions);
  const canPatchMembership = held.has('members:update_status');
  return {
    isOwner,
    // The backend's effective permission set is authoritative for actions.
    // A role label alone must not grant UI capabilities.
    canInvite: held.has('members:invite'),
    canAssignRoles: canPatchMembership && held.has('roles:assign'),
    canUpdateStatus: canPatchMembership,
    canRemoveMembers: held.has('members:remove'),
  };
}
