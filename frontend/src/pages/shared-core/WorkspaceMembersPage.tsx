import React, { useCallback, useRef, useState } from 'react';
import {
  Users,
  UserPlus,
  Shield,
  Mail,
  Trash2,
  Crown,
  AlertCircle,
  RefreshCw,
  Copy,
  Send,
  Eye,
  UserCheck,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { workspaceService } from '../../services/workspaceService';
import { getWorkspaceMemberCapabilities } from '../../services/workspaceMemberAccess';
import { workspaceDiscoveryService, type WorkspaceJoinRequestRecord } from '../../services/workspaceDiscoveryService';
import { ProviderAssignmentReviewSection } from './ProviderAssignmentReviewSection';
import { WorkspaceMember } from '../../types';
import type { WorkspaceInvitationSummary, WorkspacePermission, WorkspaceRole } from '../../services/workspaceService';

export const WorkspaceMembersPage: React.FC = () => {
  const {
    members,
    activeWorkspace,
    currentUser,
    isWorkspaceDataLoading,
    workspaceDataErrors,
    workspaceResourceStates,
    inviteMember,
    updateMemberRole,
    updateMemberStatus,
    removeMember,
    transferOwnership,
    refreshWorkspaceMembers,
    refreshWorkspaces,
  } = useData();
  const { isOwner, canInvite: hasInvitePermission, canAssignRoles, canUpdateStatus, canRemoveMembers } =
    getWorkspaceMemberCapabilities(activeWorkspace?.role, activeWorkspace?.permissions ?? []);
  const isPlatformAdmin = currentUser?.isPlatformAdmin === true;
  const canInvite = hasInvitePermission || isPlatformAdmin;
  const canViewInvitations = isPlatformAdmin || Boolean(activeWorkspace?.permissions?.includes('members:view'));

  // Invitations state
  const [invitations, setInvitations] = useState<WorkspaceInvitationSummary[]>([]);
  const [invitationLoadError, setInvitationLoadError] = useState<string | null>(null);
  const [isLoadingInvitations, setIsLoadingInvitations] = useState(false);
  const [invitationActionId, setInvitationActionId] = useState<string | null>(null);
  const [invitationActionError, setInvitationActionError] = useState<string | null>(null);
  const [invitationActionMessage, setInvitationActionMessage] = useState<string | null>(null);
  const [invitationToRevoke, setInvitationToRevoke] = useState<WorkspaceInvitationSummary | null>(null);
  const [inviteLink, setInviteLink] = useState<{ url: string; email: string } | null>(null);
  const [inviteLinkCopied, setInviteLinkCopied] = useState(false);
  const [invitationRoles, setInvitationRoles] = useState<WorkspaceRole[]>([]);
  const [isLoadingInvitationRoles, setIsLoadingInvitationRoles] = useState(false);
  const [invitationRolesError, setInvitationRolesError] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [isInviting, setIsInviting] = useState(false);
  const [roles, setRoles] = useState<WorkspaceRole[]>([]);
  const [permissions, setPermissions] = useState<WorkspacePermission[]>([]);
  const [isLoadingRoles, setIsLoadingRoles] = useState(false);
  const [roleLoadError, setRoleLoadError] = useState<string | null>(null);
  const [roleActionError, setRoleActionError] = useState<string | null>(null);
  const [memberActionId, setMemberActionId] = useState<string | null>(null);
  const [joinRequests, setJoinRequests] = useState<WorkspaceJoinRequestRecord[]>([]);
  const [joinRequestLoadError, setJoinRequestLoadError] = useState<string | null>(null);
  const [joinRequestActionError, setJoinRequestActionError] = useState<string | null>(null);
  const [joinRequestMessage, setJoinRequestMessage] = useState<string | null>(null);
  const [joinRequestActionId, setJoinRequestActionId] = useState<string | null>(null);
  const [isLoadingJoinRequests, setIsLoadingJoinRequests] = useState(false);
  const invitationLoadSequence = useRef(0);

  const loadInvitations = React.useCallback(async () => {
    const sequence = ++invitationLoadSequence.current;
    const workspaceId = activeWorkspace?.id;
    if (!workspaceId || !canViewInvitations) {
      setInvitations([]);
      setInvitationLoadError(null);
      setIsLoadingInvitations(false);
      return;
    }
    setIsLoadingInvitations(true);
    setInvitationLoadError(null);
    try {
      const invs = await workspaceService.getInvitations(workspaceId);
      if (sequence !== invitationLoadSequence.current) return;
      setInvitations(invs);
    } catch {
      if (sequence !== invitationLoadSequence.current) return;
      setInvitations([]);
      setInvitationLoadError('Invitations could not be loaded. Please try again.');
    } finally {
      if (sequence === invitationLoadSequence.current) setIsLoadingInvitations(false);
    }
  }, [activeWorkspace?.id, canViewInvitations]);

  React.useEffect(() => {
    void loadInvitations();
    return () => { invitationLoadSequence.current += 1; };
  }, [loadInvitations]);

  const loadRoles = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setIsLoadingRoles(true);
    setRoleLoadError(null);
    const [roleResult, permissionResult] = await Promise.allSettled([
      workspaceService.getRoles(activeWorkspace.id),
      workspaceService.getPermissions(activeWorkspace.type),
    ]);
    if (roleResult.status === 'fulfilled') setRoles(roleResult.value);
    else {
      setRoles([]);
      setRoleLoadError(roleResult.reason instanceof Error ? roleResult.reason.message : 'Workspace roles could not be loaded.');
    }
    if (permissionResult.status === 'fulfilled') setPermissions(permissionResult.value);
    else setRoleLoadError((previous) => previous ?? (permissionResult.reason instanceof Error ? permissionResult.reason.message : 'Permissions could not be loaded.'));
    setIsLoadingRoles(false);
  }, [activeWorkspace?.id, activeWorkspace?.type]);

  React.useEffect(() => { void loadRoles(); }, [loadRoles]);

  const loadInvitationRoles = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setIsLoadingInvitationRoles(true);
    setInvitationRolesError(null);
    try {
      const available = await workspaceService.getInvitationRoles(activeWorkspace.id);
      setInvitationRoles(available);
      setInviteRole((previous) => available.some((role) => role.name === previous) ? previous : available[0]?.name ?? '');
    } catch (error) {
      setInvitationRoles([]);
      setInvitationRolesError(error instanceof Error ? error.message : 'Invitation roles could not be loaded.');
    } finally {
      setIsLoadingInvitationRoles(false);
    }
  }, [activeWorkspace?.id]);

  const openInviteModal = () => {
    setIsInviteOpen(true);
    void loadInvitationRoles();
  };

  const loadJoinRequests = React.useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setIsLoadingJoinRequests(true);
    setJoinRequestLoadError(null);
    try {
      const requests = await workspaceDiscoveryService.listWorkspaceJoinRequests(activeWorkspace.id);
      setJoinRequests(requests);
    } catch (error) {
      setJoinRequests([]);
      setJoinRequestLoadError(error instanceof Error
        ? error.message
        : 'Join requests could not be loaded.');
    } finally {
      setIsLoadingJoinRequests(false);
    }
  }, [activeWorkspace?.id]);

  React.useEffect(() => {
    void loadJoinRequests();
    setJoinRequestMessage(null);
    setJoinRequestActionError(null);
  }, [loadJoinRequests]);

  const handleReviewJoinRequest = async (request: WorkspaceJoinRequestRecord, decision: 'approve' | 'reject') => {
    if (!activeWorkspace?.id || joinRequestActionId) return;
    setJoinRequestActionId(request.id);
    setJoinRequestActionError(null);
    setJoinRequestMessage(null);
    try {
      const updated = decision === 'approve'
        ? await workspaceDiscoveryService.approveJoinRequest(activeWorkspace.id, request.id)
        : await workspaceDiscoveryService.rejectJoinRequest(activeWorkspace.id, request.id);
      setJoinRequestMessage(`Nestora marked ${request.requester.fullName}’s request ${updated.status.toLowerCase()}.`);
      await refreshWorkspaces();
      await refreshWorkspaceMembers();
      await loadJoinRequests();
    } catch (error) {
      setJoinRequestActionError(error instanceof Error ? error.message : `The request could not be ${decision === 'approve' ? 'approved' : 'rejected'}.`);
    } finally {
      setJoinRequestActionId(null);
    }
  };

  // Invite modal state
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('');

  // Remove member state
  const [memberToRemove, setMemberToRemove] = useState<WorkspaceMember | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [memberToChangeStatus, setMemberToChangeStatus] = useState<WorkspaceMember | null>(null);
  const [isChangingStatus, setIsChangingStatus] = useState(false);
  const [memberDetailsLoading, setMemberDetailsLoading] = useState(false);
  const [memberDetailsError, setMemberDetailsError] = useState<string | null>(null);
  const memberDetailsSequence = useRef(0);
  const [memberDetailsTarget, setMemberDetailsTarget] = useState<WorkspaceMember | null>(null);

  // Transfer ownership state
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [selectedNewOwnerId, setSelectedNewOwnerId] = useState('');
  const [isTransferring, setIsTransferring] = useState(false);

  // Profile modal state
  const [selectedMemberProfile, setSelectedMemberProfile] = useState<WorkspaceMember | null>(null);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteRole || isInviting) return;
    setIsInviting(true);
    setInviteError(null);
    try {
      const created = await inviteMember({ email: inviteEmail, role: inviteRole });
      setInviteLink({ url: `${window.location.origin}/invitations/${encodeURIComponent(created.token)}`, email: created.email });
      setInviteLinkCopied(false);
      setInvitationActionError(null);
      setInvitationActionMessage('Invitation created. Copy this one-time link now; it will not be available from the invitation list.');
      if (canViewInvitations) await loadInvitations();
      setIsInviteOpen(false);
      setInviteEmail('');
    } catch (error) {
      setInviteError(error instanceof Error ? error.message : 'Invitation could not be created.');
    } finally {
      setIsInviting(false);
    }
  };

  const handleResendInvitation = async (invitationId: string) => {
    if (!activeWorkspace?.id || invitationActionId) return;
    setInvitationActionId(invitationId);
    setInvitationActionError(null);
    setInvitationActionMessage(null);
    try {
      const response = await workspaceService.resendInvitation(activeWorkspace.id, invitationId);
      setInviteLink({
        url: `${window.location.origin}/invitations/${encodeURIComponent(response.invitation.token)}`,
        email: response.invitation.email,
      });
      setInviteLinkCopied(false);
      setInvitationActionMessage('Invitation link refreshed. The previous token is no longer valid. Copy the new one-time link.');
      await loadInvitations();
    } catch (error) {
      setInvitationActionError(error instanceof Error ? error.message : 'Failed to resend invitation.');
      if ((error as { statusCode?: number })?.statusCode === 409) await loadInvitations();
    } finally {
      setInvitationActionId(null);
    }
  };

  const handleRevokeInvitation = async () => {
    if (!activeWorkspace?.id || !invitationToRevoke || invitationActionId) return;
    const invitationId = invitationToRevoke.id;
    setInvitationActionId(invitationId);
    setInvitationActionError(null);
    setInvitationActionMessage(null);
    try {
      await workspaceService.revokeInvitation(activeWorkspace.id, invitationId);
      setInvitationActionMessage('Invitation revoked. Its link can no longer be used.');
      setInvitationToRevoke(null);
      await loadInvitations();
    } catch (error) {
      setInvitationActionError(error instanceof Error ? error.message : 'Failed to revoke invitation.');
      if ((error as { statusCode?: number })?.statusCode === 409) await loadInvitations();
    } finally {
      setInvitationActionId(null);
    }
  };

  const handleCopyInvitationLink = async () => {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink.url);
      setInviteLinkCopied(true);
    } catch {
      setInviteError('The invitation link could not be copied. Select and copy the link directly.');
    }
  };

  const handleRoleChange = async (member: WorkspaceMember, roleId: string) => {
    if (!activeWorkspace?.id || memberActionId || !roleId) return;
    setMemberActionId(member.id);
    setRoleActionError(null);
    try {
      await updateMemberRole(member.id, roleId);
    } catch (error) {
      setRoleActionError(error instanceof Error ? error.message : 'Member role could not be updated.');
    } finally {
      setMemberActionId(null);
    }
  };

  const handleStatusChange = async () => {
    if (!memberToChangeStatus || memberActionId) return;
    const member = memberToChangeStatus;
    const status = member.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    setMemberActionId(member.id);
    setIsChangingStatus(true);
    setRoleActionError(null);
    try {
      await updateMemberStatus(member.id, status);
      setMemberToChangeStatus(null);
    } catch (error) {
      setRoleActionError(error instanceof Error ? error.message : `Membership could not be ${status.toLowerCase()}.`);
    } finally {
      setMemberActionId(null);
      setIsChangingStatus(false);
    }
  };

  const handleRemove = async () => {
    if (!memberToRemove) return;
    setIsRemoving(true);
    setMemberActionId(memberToRemove.id);
    setRoleActionError(null);
    try {
      await removeMember(memberToRemove?.id);
      setMemberToRemove(null);
    } catch (error) {
      setRoleActionError(error instanceof Error ? error.message : 'Member could not be removed.');
    } finally {
      setMemberActionId(null);
      setIsRemoving(false);
    }
  };

  const openMemberDetails = async (member: WorkspaceMember) => {
    if (!activeWorkspace?.id) return;
    const sequence = ++memberDetailsSequence.current;
    setMemberDetailsTarget(member);
    setSelectedMemberProfile(null);
    setMemberDetailsError(null);
    setMemberDetailsLoading(true);
    try {
      const details = await workspaceService.getMember(activeWorkspace.id, member.id);
      if (memberDetailsSequence.current === sequence) setSelectedMemberProfile(details);
    } catch (error) {
      if (memberDetailsSequence.current === sequence) setMemberDetailsError(error instanceof Error ? error.message : 'Member details could not be loaded.');
    } finally {
      if (memberDetailsSequence.current === sequence) setMemberDetailsLoading(false);
    }
  };

  const copyNewInvitationLink = () => { void handleCopyInvitationLink(); };
  const retryMemberDetails = () => {
    if (memberDetailsTarget) void openMemberDetails(memberDetailsTarget);
  };

  const handleTransferOwnership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNewOwnerId) return;
    setIsTransferring(true);
    try {
      await transferOwnership(activeWorkspace?.id, selectedNewOwnerId);
      setIsTransferOpen(false);
      setSelectedNewOwnerId('');
    } finally {
      setIsTransferring(false);
    }
  };

  const getRoleBadgeVariant = (role: string) => {
    switch (role) {
      case 'PLATFORM_ADMIN':
        return 'danger';
      case 'WORKSPACE_OWNER':
        return 'accent';
      case 'WORKSPACE_MANAGER':
        return 'primary';
      case 'RESIDENT':
        return 'info';
      case 'ROOMMATE':
        return 'success';
      case 'PROVIDER':
        return 'warning';
      default:
        return 'neutral';
    }
  };

  const eligibleNewOwners = members.filter(
    (member) => member.status === 'ACTIVE' && member.role !== 'WORKSPACE_OWNER' && member.userId !== currentUser?.id
  );
  const memberResourceState = activeWorkspace
    ? workspaceResourceStates.members?.workspaceId === activeWorkspace.id ? workspaceResourceStates.members : undefined
    : undefined;
  const memberLoadError = memberResourceState?.status === 'error'
    ? memberResourceState.message ?? 'Workspace members could not be loaded.'
    : workspaceDataErrors.find((message) => message.startsWith('members')) ?? null;
  const permissionDescriptionByCode = new Map(permissions.map((permission) => [permission.code, permission.description]));
  const isMemberListLoading = memberResourceState?.status === 'loading' || (!memberResourceState && isWorkspaceDataLoading);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Workspace Members & Access Control
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Manage member rosters, invitations, and role-based permissions in {activeWorkspace?.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isOwner && (
            <Button
              variant="outline"
              icon={<Crown className="w-4 h-4 text-amber-500" />}
              onClick={() => setIsTransferOpen(true)}
            >
              Transfer Ownership
            </Button>
          )}
          {canInvite && (
            <Button
              variant="primary"
              icon={<UserPlus className="w-4 h-4" />}
              onClick={openInviteModal}
            >
              Invite Member
            </Button>
          )}
        </div>
      </div>

      {roleActionError && !memberToChangeStatus && !memberToRemove && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300">{roleActionError}</p>}

      {/* Members Table Card */}
      <Card padding="none" className="overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
            <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
              Workspace Members ({members?.length ?? 0})
            </h2>
          </div>
          <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
            {activeWorkspace?.name} Directory
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F3F5F2]/70 dark:bg-[#1D2A23] text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
              <tr>
                <th className="py-3 px-4">Member</th>
                <th className="py-3 px-4">Assigned Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Joined</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {isMemberListLoading ? <tr><td colSpan={5} className="p-8 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]" role="status">Loading workspace members…</td></tr> : null}
              {memberLoadError && <tr><td colSpan={5} className="p-8 text-center" role="alert"><p className="text-sm text-red-700 dark:text-red-300">{memberLoadError}</p><Button className="mt-3" variant="outline" size="sm" onClick={() => void refreshWorkspaceMembers()} icon={<RefreshCw className="h-4 w-4" />}>Retry members</Button></td></tr>}
              {!memberLoadError && memberResourceState?.status === 'empty' && <tr><td colSpan={5} className="p-8 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">No membership records are available for this workspace.</td></tr>}
              {!isMemberListLoading && !memberLoadError && members?.map((member) => {
                const isMemberOwner = member?.role === 'WORKSPACE_OWNER';
                const roleOptions = roles;
                const canChangeRole = canAssignRoles && member.status === 'ACTIVE' && !isMemberOwner && member.userId !== currentUser?.id && roleOptions.length > 0;
                const canChangeMemberStatus = canUpdateStatus && member.status !== 'LEFT' && !isMemberOwner;
                const canRemoveMember = canRemoveMembers && member.status !== 'LEFT' && !isMemberOwner && member.userId !== currentUser?.id;
                return (
                  <tr key={member?.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        {member?.avatarUrl ? <img src={member.avatarUrl} alt={member.name} className="w-9 h-9 rounded-full object-cover border border-[#E3EAE4] dark:border-[#354A3D]" /> : <div aria-label="Profile image unavailable" className="w-9 h-9 rounded-full border border-[#E3EAE4] dark:border-[#354A3D] bg-[#F3F5F2] dark:bg-[#1D2A23]" />}
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                              {member?.name || 'Name not provided'}
                            </p>
                            {isMemberOwner && (
                              <span title="Workspace Owner">
                                <Crown className="w-3.5 h-3.5 text-amber-500" />
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                            {member?.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant={getRoleBadgeVariant(member.role)} size="sm">
                        {member.role.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant={member.status === 'ACTIVE' ? 'success' : member.status === 'SUSPENDED' ? 'warning' : member.status === 'LEFT' ? 'neutral' : 'info'} size="sm">{member.status}</Badge>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                      {member.joinedDate ?? 'Not provided'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="p-1.5 text-[#78847C] hover:text-[#234B3A] dark:hover:text-[#8FAF9A]"
                          title="View Member Profile"
                          onClick={() => void openMemberDetails(member)}
                        >
                          <Eye className="w-4 h-4" />
                        </Button>

                        {isMemberOwner ? (
                          <Badge variant="warning" size="sm" className="inline-flex items-center gap-1 font-semibold">
                            <Crown className="w-3.5 h-3.5 text-amber-500" />
                            Owner
                          </Badge>
                        ) : member?.userId === currentUser?.id ? (
                          <span className="text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] px-2 py-1 bg-black/5 dark:bg-white/5 rounded-md">
                            {member?.role?.replace('_', ' ')} (You)
                          </span>
                        ) : canChangeRole ? (
                          <select
                            value={member.roleId ?? ''}
                            aria-label={`Role for ${member.name || member.email}`}
                            disabled={memberActionId === member.id}
                            onChange={(e) => void handleRoleChange(member, e.target.value)}
                            className="text-xs rounded-lg bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] py-1 px-2 outline-none font-medium"
                          >
                            <option value="" disabled>{member.role.replace(/_/g, ' ')}</option>
                            {roleOptions.map((role) => <option key={role.id} value={role.id}>{role.name.replace(/_/g, ' ')}</option>)}
                          </select>
                        ) : (
                          <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                            {member.role.replace(/_/g, ' ')}
                          </span>
                        )}

                        {canChangeMemberStatus && (
                          <Button variant="outline" size="sm" disabled={memberActionId === member.id} onClick={() => setMemberToChangeStatus(member)}>
                            {member.status === 'SUSPENDED' ? 'Restore' : 'Suspend'}
                          </Button>
                        )}

                        {canRemoveMember && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            title="Remove Member"
                            onClick={() => setMemberToRemove(member)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Join Request review uses the backend permission guard. */}
      <Card className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-[#234B3A] dark:text-[#8FAF9A]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Workspace Join Requests</h2>
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Review access requests for {activeWorkspace?.name}</p>
            </div>
          </div>
          <Button variant="outline" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => void loadJoinRequests()} isLoading={isLoadingJoinRequests}>Refresh requests</Button>
        </div>
        {joinRequestLoadError ? (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            <p>Join requests are unavailable. The backend controls access to this review list.</p>
            <p className="mt-1 text-xs">{joinRequestLoadError}</p>
          </div>
        ) : isLoadingJoinRequests ? (
          <p role="status" className="py-4 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading join requests…</p>
        ) : joinRequests.length === 0 ? (
          <p className="rounded-xl border border-[#E3EAE4] bg-[#F3F5F2]/60 p-4 text-sm text-[#78847C] dark:border-[#354A3D] dark:bg-[#1D2A23] dark:text-[#B1BDB4]">There are no pending join requests for this workspace.</p>
        ) : (
          <div className="divide-y divide-[#E3EAE4] overflow-hidden rounded-xl border border-[#E3EAE4] dark:divide-[#354A3D] dark:border-[#354A3D]">
            {joinRequests.map((request) => (
              <div key={request.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">{request.requester.fullName}</p>
                  <p className="mt-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">Requested {new Date(request.createdAt).toLocaleDateString()} · {request.workspace.type === 'LIVING' ? 'Living' : 'Buildings'}</p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button size="sm" disabled={Boolean(joinRequestActionId) || Boolean(joinRequestLoadError)} isLoading={joinRequestActionId === request.id} onClick={() => void handleReviewJoinRequest(request, 'approve')}>Approve</Button>
                  <Button variant="outline" size="sm" disabled={Boolean(joinRequestActionId) || Boolean(joinRequestLoadError)} onClick={() => void handleReviewJoinRequest(request, 'reject')}>Reject</Button>
                </div>
              </div>
            ))}
          </div>
        )}
        {joinRequestActionError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300">{joinRequestActionError}</p>}
        {joinRequestMessage && <p role="status" className="rounded-xl border border-[#E3EAE4] bg-[#F3F5F2] p-3 text-sm text-[#234B3A] dark:border-[#354A3D] dark:bg-[#1D2A23] dark:text-[#B1C9B6]">{joinRequestMessage}</p>}
      </Card>

      <ProviderAssignmentReviewSection />

      {/* Pending Workspace Invitations Card */}
      {canInvite && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mail className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
              <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                Workspace Invitations ({invitations.filter((invitation) => invitation.status === 'PENDING').length} pending)
              </h2>
            </div>
            <Button
              variant="outline"
              size="sm"
              icon={<RefreshCw className="w-3.5 h-3.5" />}
              onClick={loadInvitations}
              disabled={isLoadingInvitations}
            >
              Refresh
            </Button>
          </div>

          {!canViewInvitations && <p role="note" className="text-xs text-[#78847C] dark:text-[#B1BDB4]">You can create invitations, but this account does not have permission to view the invitation list.</p>}
          {invitationLoadError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300">{invitationLoadError}</p>}
          {inviteLink && <div className="space-y-2 rounded-xl border border-[#E3EAE4] bg-[#F3F5F2]/60 p-4 dark:border-[#354A3D] dark:bg-[#1D2A23]">
            <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">One-time invitation link for {inviteLink.email}</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input aria-label="One-time invitation link" readOnly value={inviteLink.url} className="min-w-0 flex-1 rounded-lg border border-[#E3EAE4] bg-white px-3 py-2 text-xs text-[#202B25] dark:border-[#354A3D] dark:bg-[#162019] dark:text-[#F1F4F0]" onFocus={(event) => event.currentTarget.select()} />
              <Button variant="outline" size="sm" icon={<Copy className="h-3.5 w-3.5" />} onClick={copyNewInvitationLink}>{inviteLinkCopied ? 'Copied' : 'Copy link'}</Button>
              <Button variant="ghost" size="sm" onClick={() => setInviteLink(null)}>Dismiss</Button>
            </div>
            {inviteError && <p role="alert" className="text-xs text-red-700 dark:text-red-300">{inviteError}</p>}
          </div>}

          {invitationActionError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300">{invitationActionError}</p>}
          {invitationActionMessage && <p role="status" className="rounded-xl border border-[#CFE0D1] bg-[#E7EFE8] p-3 text-sm text-[#234B3A] dark:border-[#466452] dark:bg-[#26372E] dark:text-[#B1C9B6]">{invitationActionMessage}</p>}

          {canViewInvitations && !invitationLoadError && !isLoadingInvitations && invitations.length === 0 && <p className="rounded-xl border border-[#E3EAE4] p-4 text-sm text-[#78847C] dark:border-[#354A3D] dark:text-[#B1BDB4]">No invitations have been created for this workspace.</p>}

          {canViewInvitations && invitationLoadError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300"><p>{invitationLoadError}</p><Button variant="outline" size="sm" className="mt-2" onClick={() => void loadInvitations()}>Retry invitations</Button></div>}

          {canViewInvitations && isLoadingInvitations ? <p role="status" className="py-4 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading invitations…</p> : canViewInvitations && !invitationLoadError && invitations.length > 0 && <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E3EAE4] dark:border-[#354A3D] text-[#78847C] dark:text-[#B1BDB4] text-xs font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4">Invitee Email</th>
                  <th className="py-3 px-4">Role Offered</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Expires At</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {invitationActionId && !invitations.length && <tr><td colSpan={5} className="p-5 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Updating invitation…</td></tr>}
                {invitations.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#F3F5F2]/50 dark:hover:bg-[#1D2A23]/50 transition-colors">
                    <td className="py-3 px-4 font-medium text-[#202B25] dark:text-[#F1F4F0]">
                      <div className="flex items-center gap-2">
                        <Mail className="w-4 h-4 text-[#78847C] dark:text-[#B1BDB4]" />
                        <span>{inv.email}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="neutral" size="sm">
                        {inv.roleName.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      <Badge
                        variant={
                          inv.status === 'ACCEPTED'
                            ? 'success'
                            : inv.status === 'PENDING'
                            ? 'warning'
                            : inv.status === 'REJECTED'
                              ? 'danger'
                              : 'neutral'
                        }
                        size="sm"
                      >
                      {inv.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                      {inv.expiresAt ? new Date(inv.expiresAt).toLocaleDateString() : 'Not provided'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {inv.status === 'PENDING' && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              className="text-xs"
                              icon={<Send className="w-3.5 h-3.5" />}
                              disabled={Boolean(invitationActionId)}
                              isLoading={invitationActionId === inv.id}
                              onClick={() => void handleResendInvitation(inv.id)}
                            >
                              Resend
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                              disabled={Boolean(invitationActionId)}
                              onClick={() => { setInvitationActionError(null); setInvitationToRevoke(inv); }}
                            >
                              Revoke
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
        </Card>
      )}

      {/* Backend-provided assignable role catalog and permission codes */}
      <Card className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-[#234B3A] dark:text-[#8FAF9A]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Available Workspace Roles</h2>
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Role definitions and permissions supplied by Nestora.</p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadRoles()} isLoading={isLoadingRoles} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh roles</Button>
        </div>
        {roleLoadError && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">{roleLoadError}</div>}
        {isLoadingRoles ? <p role="status" className="py-4 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading role catalog…</p> : !roleLoadError && roles.length === 0 ? <p className="rounded-xl border border-[#E3EAE4] bg-[#F3F5F2]/60 p-4 text-sm text-[#78847C] dark:border-[#354A3D] dark:bg-[#1D2A23] dark:text-[#B1BDB4]">No roles are available for assignment in this workspace.</p> : !roleLoadError && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {roles.map((role) => <div key={role.id} className="space-y-3 rounded-xl border border-[#E3EAE4] p-4 dark:border-[#354A3D]">
            <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{role.name.replace(/_/g, ' ')}</h3><Badge variant={role.isCustom ? 'accent' : 'neutral'} size="sm">{role.isCustom ? 'Custom' : 'System'}</Badge></div>
            {role.description && <p className="text-xs leading-5 text-[#78847C] dark:text-[#B1BDB4]">{role.description}</p>}
            {role.permissions.length > 0 ? <ul className="space-y-2 border-t border-[#E3EAE4] pt-3 dark:border-[#354A3D]">{role.permissions.map((permission) => <li key={permission.code} className="text-xs"><code className="break-all rounded bg-[#F3F5F2] px-1.5 py-0.5 text-[#234B3A] dark:bg-[#1D2A23] dark:text-[#B1C9B6]">{permission.code}</code>{permission.description || permissionDescriptionByCode.get(permission.code) ? <p className="mt-1 text-[#78847C] dark:text-[#B1BDB4]">{permission.description || permissionDescriptionByCode.get(permission.code)}</p> : null}</li>)}</ul> : <p className="border-t border-[#E3EAE4] pt-3 text-xs text-[#78847C] dark:border-[#354A3D] dark:text-[#B1BDB4]">No permissions are assigned to this role.</p>}
          </div>)}
        </div>}
      </Card>

      {/* Invite Member Modal */}
      <Modal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        title="Invite New Member"
        description={`Send a digital invitation to join ${activeWorkspace?.name}`}
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <Input
            label="Email Address"
            type="email"
            placeholder="samantha@example.com"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            required
          />
          <Select
            label="Initial Role"
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value)}
            disabled={isLoadingInvitationRoles || Boolean(invitationRolesError) || invitationRoles.length === 0}
          >
            {isLoadingInvitationRoles ? <option value="">Loading eligible roles…</option> : invitationRoles.map((role) => <option key={role.id} value={role.name}>{role.name.replace(/_/g, ' ')}</option>)}
          </Select>
          {invitationRolesError && <div role="alert" className="space-y-2 text-sm text-red-700 dark:text-red-300"><p>{invitationRolesError}</p><Button variant="outline" size="sm" type="button" onClick={() => void loadInvitationRoles()}>Retry role choices</Button></div>}
          {inviteError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{inviteError}</p>}

          <div className="flex justify-end gap-3 pt-4">
            <Button variant="ghost" type="button" onClick={() => setIsInviteOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isInviting || isLoadingInvitationRoles || Boolean(invitationRolesError) || invitationRoles.length === 0} isLoading={isInviting}>
              Send Invitation
            </Button>
          </div>
        </form>
      </Modal>

      {/* Membership status confirmation */}
      <Modal
        isOpen={Boolean(memberToChangeStatus)}
        onClose={() => !isChangingStatus && setMemberToChangeStatus(null)}
        title={memberToChangeStatus?.status === 'SUSPENDED' ? 'Restore workspace access' : 'Suspend workspace access'}
        description="The server will validate this membership change and its permissions."
      >
        {memberToChangeStatus && <div className="space-y-4">
          <p className="text-sm text-[#526057] dark:text-[#C5CEC7]">{memberToChangeStatus.status === 'SUSPENDED' ? 'Restore' : 'Suspend'} access for <strong>{memberToChangeStatus.name || memberToChangeStatus.email}</strong> in {activeWorkspace?.name}?</p>
          {roleActionError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{roleActionError}</p>}
          <div className="flex justify-end gap-3"><Button variant="ghost" disabled={isChangingStatus} onClick={() => setMemberToChangeStatus(null)}>Cancel</Button><Button variant={memberToChangeStatus.status === 'SUSPENDED' ? 'primary' : 'danger'} isLoading={isChangingStatus} disabled={isChangingStatus} onClick={() => void handleStatusChange()}>{memberToChangeStatus.status === 'SUSPENDED' ? 'Restore access' : 'Suspend access'}</Button></div>
        </div>}
      </Modal>

      <Modal
        isOpen={Boolean(invitationToRevoke)}
        onClose={() => !invitationActionId && setInvitationToRevoke(null)}
        title="Revoke workspace invitation"
        description="Revoking this pending invitation invalidates its link."
      >
        {invitationToRevoke && <div className="space-y-4">
          <p className="text-sm text-[#526057] dark:text-[#C5CEC7]">Revoke the invitation sent to <strong>{invitationToRevoke.email}</strong>?</p>
          {invitationActionError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{invitationActionError}</p>}
          <div className="flex justify-end gap-2"><Button variant="ghost" disabled={Boolean(invitationActionId)} onClick={() => setInvitationToRevoke(null)}>Keep invitation</Button><Button variant="danger" disabled={Boolean(invitationActionId)} isLoading={invitationActionId === invitationToRevoke.id} onClick={() => void handleRevokeInvitation()}>Revoke invitation</Button></div>
        </div>}
      </Modal>

      {/* Remove Member Confirmation Modal */}
      <Modal
        isOpen={!!memberToRemove}
        onClose={() => setMemberToRemove(null)}
        title="Remove Member from Workspace"
        description="Revoke workspace access and associated permissions"
      >
        {memberToRemove && (
          <div className="space-y-4">
            {roleActionError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{roleActionError}</p>}
            <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-300 text-xs space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span>Confirm Removal: {memberToRemove.name}</span>
              </div>
              <p>
                This action will immediately revoke <strong>{memberToRemove.email}</strong>'s access to{' '}
                <strong>{activeWorkspace?.name}</strong>. Their historical contributions and past activity logs will be preserved.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => setMemberToRemove(null)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={handleRemove} disabled={isRemoving}>
                {isRemoving ? 'Removing...' : 'Confirm Remove'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Transfer Ownership Modal */}
      <Modal
        isOpen={isTransferOpen}
        onClose={() => setIsTransferOpen(false)}
        title="Transfer Workspace Ownership"
        description="Transfer root workspace ownership to another active member"
      >
        <form onSubmit={handleTransferOwnership} className="space-y-4">
          <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300 text-xs space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Important: Permanent Ownership Handover</span>
            </div>
            <p>
              Transferring ownership will grant full legal and administrative control of <strong>{activeWorkspace?.name}</strong> to the selected member. Your role will change to Workspace Manager.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#78847C] dark:text-[#B1BDB4] mb-1">
              Select New Owner
            </label>
            <select
              value={selectedNewOwnerId}
              onChange={(e) => setSelectedNewOwnerId(e.target.value)}
              className="w-full text-xs rounded-xl bg-white dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] p-2.5 outline-none font-medium"
              required
            >
              <option value="">-- Choose a member --</option>
              {eligibleNewOwners.map((m) => (
                <option key={m.id} value={m.userId || m.id}>
                  {m.name} ({m.email}) - {m.role}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button variant="ghost" type="button" onClick={() => setIsTransferOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              disabled={!selectedNewOwnerId || isTransferring}
            >
              {isTransferring ? 'Transferring...' : 'Transfer Ownership'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Member Profile Details Modal */}
      <Modal
        isOpen={!!selectedMemberProfile || memberDetailsLoading || Boolean(memberDetailsError)}
        onClose={() => { memberDetailsSequence.current += 1; setMemberDetailsLoading(false); setSelectedMemberProfile(null); setMemberDetailsError(null); setMemberDetailsTarget(null); }}
        title="Member Profile Details"
        description="Membership information returned by the workspace service"
      >
        {memberDetailsLoading && <p role="status" className="py-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading member details…</p>}
        {memberDetailsError && <div role="alert" className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300"><p>{memberDetailsError}</p><Button variant="outline" size="sm" onClick={retryMemberDetails}>Retry</Button></div>}
        {selectedMemberProfile && (
          <div className="space-y-4">
            <div className="flex items-center gap-4 p-4 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D]">
              {selectedMemberProfile.avatarUrl ? <img src={selectedMemberProfile.avatarUrl} alt={selectedMemberProfile.name} className="w-16 h-16 rounded-full object-cover border-2 border-[#234B3A]" /> : <div aria-label="Profile image unavailable" className="w-16 h-16 rounded-full border-2 border-[#234B3A] bg-white dark:bg-[#26372E]" />}
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-lg text-[#202B25] dark:text-[#F1F4F0]">
                    {selectedMemberProfile.name}
                  </h3>
                  <Badge variant={getRoleBadgeVariant(selectedMemberProfile.role)} size="sm">
                    {selectedMemberProfile.role.replace('_', ' ')}
                  </Badge>
                </div>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                  {selectedMemberProfile.email}
                </p>
                <span className="inline-block text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  Status: {selectedMemberProfile.status}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="p-3 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] space-y-1">
                <span className="text-[#78847C] dark:text-[#B1BDB4] block">Phone Number</span>
                <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{selectedMemberProfile.phone || 'Not provided'}</span>
              </div>
              <div className="p-3 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] space-y-1">
                <span className="text-[#78847C] dark:text-[#B1BDB4] block">Joined Date</span>
                <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{selectedMemberProfile.joinedDate || 'Not provided'}</span>
              </div>
              <div className="p-3 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] space-y-1">
                <span className="text-[#78847C] dark:text-[#B1BDB4] block">Workspace Scope</span>
                <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                  {activeWorkspace?.name} ({activeWorkspace?.type})
                </span>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-[#E3EAE4] p-3 dark:border-[#354A3D]">
              <span className="block text-xs text-[#78847C] dark:text-[#B1BDB4]">Effective membership permissions</span>
              {selectedMemberProfile.permissions?.length ? <ul className="flex flex-wrap gap-2">{selectedMemberProfile.permissions.map((permission) => <li key={permission}><code className="rounded bg-[#F3F5F2] px-2 py-1 text-[11px] text-[#234B3A] dark:bg-[#1D2A23] dark:text-[#B1C9B6]">{permission}</code></li>)}</ul> : <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">No permission details were returned.</p>}
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="outline" onClick={() => setSelectedMemberProfile(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
