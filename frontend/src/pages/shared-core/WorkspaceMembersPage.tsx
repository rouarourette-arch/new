import React, { useState } from 'react';
import {
  Users,
  UserPlus,
  Shield,
  Mail,
  Phone,
  CheckCircle2,
  Clock,
  MoreVertical,
  Check,
  ShieldAlert,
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
import { UserRole, WorkspaceMember } from '../../types';

export const WorkspaceMembersPage: React.FC = () => {
  const {
    members,
    activeWorkspace,
    currentUser,
    inviteMember,
    updateMemberRole,
    removeMember,
    transferOwnership,
  } = useData();

  // Invitations state
  const [invitations, setInvitations] = useState<any[]>([]);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const loadInvitations = React.useCallback(async () => {
    if (!activeWorkspace?.id) return;
    try {
      const invs = await workspaceService.getInvitations(activeWorkspace.id);
      setInvitations(invs);
    } catch {
      // safe fallback
    }
  }, [activeWorkspace?.id]);

  React.useEffect(() => {
    loadInvitations();
  }, [loadInvitations]);

  // Invite modal state
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>(
    activeWorkspace.type === 'BUILDING' ? 'RESIDENT' : 'ROOMMATE'
  );
  const [inviteUnit, setInviteUnit] = useState('Unit 101');

  // Remove member state
  const [memberToRemove, setMemberToRemove] = useState<WorkspaceMember | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  // Transfer ownership state
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [selectedNewOwnerId, setSelectedNewOwnerId] = useState('');
  const [isTransferring, setIsTransferring] = useState(false);

  // Profile modal state
  const [selectedMemberProfile, setSelectedMemberProfile] = useState<WorkspaceMember | null>(null);

  const isOwner = currentUser.role === 'WORKSPACE_OWNER' || currentUser.role === 'PLATFORM_ADMIN';
  const isManager = isOwner || currentUser.role === 'WORKSPACE_MANAGER';

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName || !inviteEmail) return;
    await inviteMember({
      userId: `usr_${Date.now()}`,
      name: inviteName,
      email: inviteEmail,
      avatarUrl: `https://images.unsplash.com/photo-${1534528741775 + Math.floor(Math.random() * 1000)}?w=150&auto=format&fit=crop&q=80`,
      role: inviteRole,
      unitOrRoom: inviteUnit,
    });
    loadInvitations();
    setIsInviteOpen(false);
    setInviteName('');
    setInviteEmail('');
  };

  const handleResendInvitation = async (invitationId: string) => {
    try {
      await workspaceService.resendInvitation(activeWorkspace.id, invitationId);
      loadInvitations();
    } catch (err: any) {
      alert(err.message || 'Failed to resend invitation');
    }
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    if (!window.confirm('Are you sure you want to revoke this invitation?')) return;
    try {
      await workspaceService.revokeInvitation(activeWorkspace.id, invitationId);
      loadInvitations();
    } catch (err: any) {
      alert(err.message || 'Failed to revoke invitation');
    }
  };

  const handleCopyInvitationLink = (token: string) => {
    const url = `${window.location.origin}/invitations/${token}`;
    navigator.clipboard.writeText(url);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2500);
  };

  const handleRemove = async () => {
    if (!memberToRemove) return;
    setIsRemoving(true);
    try {
      await removeMember(memberToRemove.id);
      setMemberToRemove(null);
    } finally {
      setIsRemoving(false);
    }
  };

  const handleTransferOwnership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNewOwnerId) return;
    setIsTransferring(true);
    try {
      await transferOwnership(activeWorkspace.id, selectedNewOwnerId);
      setIsTransferOpen(false);
      setSelectedNewOwnerId('');
    } finally {
      setIsTransferring(false);
    }
  };

  const getRoleBadgeVariant = (role: UserRole) => {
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
    (m) => m.role !== 'WORKSPACE_OWNER' && (m.userId !== currentUser.id || currentUser.role === 'PLATFORM_ADMIN')
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Workspace Members & Access Control
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Manage member rosters, invitations, and role-based permissions in {activeWorkspace.name}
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
          {isManager && (
            <Button
              variant="primary"
              icon={<UserPlus className="w-4 h-4" />}
              onClick={() => setIsInviteOpen(true)}
            >
              Invite Member
            </Button>
          )}
        </div>
      </div>

      {/* Members Table Card */}
      <Card padding="none" className="overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
            <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
              Active Members ({members.length})
            </h2>
          </div>
          <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
            {activeWorkspace.name} Directory
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F3F5F2]/70 dark:bg-[#1D2A23] text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
              <tr>
                <th className="py-3 px-4">Member</th>
                <th className="py-3 px-4">Unit / Space</th>
                <th className="py-3 px-4">Assigned Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Joined</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {members.map((member) => {
                const isMemberOwner = member.role === 'WORKSPACE_OWNER';
                return (
                  <tr key={member.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={member.avatarUrl || 'https://images.unsplash.com/photo-1534528741775?w=150&auto=format&fit=crop&q=80'}
                          alt={member.name}
                          className="w-9 h-9 rounded-full object-cover border border-[#E3EAE4] dark:border-[#354A3D]"
                        />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                              {member.name}
                            </p>
                            {isMemberOwner && (
                              <span title="Workspace Owner">
                                <Crown className="w-3.5 h-3.5 text-amber-500" />
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                            {member.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[#202B25] dark:text-[#F1F4F0] font-medium text-xs">
                      {member.unitOrRoom || 'Unassigned'}
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant={getRoleBadgeVariant(member.role)} size="sm">
                        {member.role.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4">
                      {member.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Active</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 font-medium">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Invited</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                      {member.joinedDate}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="p-1.5 text-[#78847C] hover:text-[#234B3A] dark:hover:text-[#8FAF9A]"
                          title="View Member Profile"
                          onClick={() => setSelectedMemberProfile(member)}
                        >
                          <Eye className="w-4 h-4" />
                        </Button>

                        {isMemberOwner ? (
                          <Badge variant="warning" size="sm" className="inline-flex items-center gap-1 font-semibold">
                            <Crown className="w-3.5 h-3.5 text-amber-500" />
                            Owner
                          </Badge>
                        ) : member.userId === currentUser.id ? (
                          <span className="text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] px-2 py-1 bg-black/5 dark:bg-white/5 rounded-md">
                            {member.role.replace('_', ' ')} (You)
                          </span>
                        ) : isManager ? (
                          <select
                            value={member.role}
                            onChange={(e) => updateMemberRole(member.id, e.target.value as UserRole)}
                            className="text-xs rounded-lg bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] py-1 px-2 outline-none font-medium"
                          >
                            <option value="WORKSPACE_MANAGER">Manager</option>
                            {activeWorkspace.type === 'BUILDING' ? (
                              <>
                                <option value="RESIDENT">Resident</option>
                                <option value="PROVIDER">Provider</option>
                              </>
                            ) : (
                              <option value="ROOMMATE">Roommate</option>
                            )}
                          </select>
                        ) : (
                          <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                            {member.role.replace('_', ' ')}
                          </span>
                        )}

                        {isManager && !isMemberOwner && member.userId !== currentUser.id && (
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

      {/* Pending Workspace Invitations Card */}
      {isManager && invitations.length > 0 && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mail className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
              <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                Pending Workspace Invitations ({invitations.filter((i) => i.status === 'PENDING').length})
              </h2>
            </div>
            <Button
              variant="outline"
              size="sm"
              icon={<RefreshCw className="w-3.5 h-3.5" />}
              onClick={loadInvitations}
            >
              Refresh
            </Button>
          </div>

          <div className="overflow-x-auto">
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
                {invitations.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#F3F5F2]/50 dark:hover:bg-[#1D2A23]/50 transition-colors">
                    <td className="py-3 px-4 font-medium text-[#202B25] dark:text-[#F1F4F0]">
                      <div className="flex items-center gap-2">
                        <Mail className="w-4 h-4 text-[#78847C] dark:text-[#B1BDB4]" />
                        <span>{inv.email}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="outline" size="sm">
                        {inv.role?.name || 'MEMBER'}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      <Badge
                        variant={
                          inv.status === 'ACCEPTED'
                            ? 'success'
                            : inv.status === 'PENDING'
                            ? 'warning'
                            : 'secondary'
                        }
                        size="sm"
                      >
                        {inv.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                      {inv.expiresAt ? new Date(inv.expiresAt).toLocaleDateString() : 'N/A'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {inv.status === 'PENDING' && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-xs"
                              icon={<Copy className="w-3.5 h-3.5" />}
                              onClick={() => handleCopyInvitationLink(inv.token)}
                            >
                              {copiedToken === inv.token ? 'Copied!' : 'Copy Link'}
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="text-xs"
                              icon={<Send className="w-3.5 h-3.5" />}
                              onClick={() => handleResendInvitation(inv.id)}
                            >
                              Resend
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                              onClick={() => handleRevokeInvitation(inv.id)}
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
          </div>
        </Card>
      )}

      {/* Role Permission Matrix Card */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
          <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
            Permissions & Access Rules Matrix
          </h2>
        </div>
        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
          Role-based governance within this workspace. Access controls are validated on the backend API for all operations.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div className="p-3.5 rounded-xl border border-[#E3EAE4] dark:border-[#354A3D] bg-[#F3F5F2]/40 dark:bg-[#1D2A23]/40 space-y-2">
            <Badge variant="primary" size="sm">Workspace Manager</Badge>
            <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
              Full operational control: Dispatch repairs, draft announcements, configure budget caps, invite roommates, approve AI actions.
            </p>
          </div>
          <div className="p-3.5 rounded-xl border border-[#E3EAE4] dark:border-[#354A3D] bg-[#F3F5F2]/40 dark:bg-[#1D2A23]/40 space-y-2">
            <Badge variant="success" size="sm">Resident / Roommate</Badge>
            <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
              Standard participation: Log expenses, complete chore rotations, restock pantry, submit maintenance requests, vote in assembly.
            </p>
          </div>
          <div className="p-3.5 rounded-xl border border-[#E3EAE4] dark:border-[#354A3D] bg-[#F3F5F2]/40 dark:bg-[#1D2A23]/40 space-y-2">
            <Badge variant="warning" size="sm">Service Provider</Badge>
            <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
              Intervention partner: View assigned work orders, update ticket status, review building schematics and access instructions.
            </p>
          </div>
        </div>
      </Card>

      {/* Invite Member Modal */}
      <Modal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        title="Invite New Member"
        description={`Send a digital invitation to join ${activeWorkspace.name}`}
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <Input
            label="Full Name"
            placeholder="e.g. Samantha Hayes"
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
            required
          />
          <Input
            label="Email Address"
            type="email"
            placeholder="samantha@example.com"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            required
          />
          <Input
            label="Unit or Room Assignment"
            placeholder={activeWorkspace.type === 'BUILDING' ? 'e.g. Apt 104' : 'e.g. Master Bedroom'}
            value={inviteUnit}
            onChange={(e) => setInviteUnit(e.target.value)}
          />
          <Select
            label="Initial Role"
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as UserRole)}
          >
            {activeWorkspace.type === 'BUILDING' ? (
              <>
                <option value="RESIDENT">Resident</option>
                <option value="WORKSPACE_MANAGER">Workspace Manager</option>
                <option value="PROVIDER">Service Provider</option>
              </>
            ) : (
              <>
                <option value="ROOMMATE">Roommate</option>
                <option value="WORKSPACE_MANAGER">Workspace Manager</option>
              </>
            )}
          </Select>

          <div className="flex justify-end gap-3 pt-4">
            <Button variant="ghost" type="button" onClick={() => setIsInviteOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Send Invitation
            </Button>
          </div>
        </form>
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
            <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-300 text-xs space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span>Confirm Removal: {memberToRemove.name}</span>
              </div>
              <p>
                This action will immediately revoke <strong>{memberToRemove.email}</strong>'s access to{' '}
                <strong>{activeWorkspace.name}</strong>. Their historical contributions and past activity logs will be preserved.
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
              Transferring ownership will grant full legal and administrative control of <strong>{activeWorkspace.name}</strong> to the selected member. Your role will change to Workspace Manager.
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
        isOpen={!!selectedMemberProfile}
        onClose={() => setSelectedMemberProfile(null)}
        title="Member Profile Details"
        description="Detailed member roster, contact info, and workspace rights"
      >
        {selectedMemberProfile && (
          <div className="space-y-4">
            <div className="flex items-center gap-4 p-4 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D]">
              <img
                src={selectedMemberProfile.avatarUrl || 'https://images.unsplash.com/photo-1534528741775?w=150&auto=format&fit=crop&q=80'}
                alt={selectedMemberProfile.name}
                className="w-16 h-16 rounded-full object-cover border-2 border-[#234B3A]"
              />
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

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] space-y-1">
                <span className="text-[#78847C] dark:text-[#B1BDB4] block">First Name</span>
                <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                  {selectedMemberProfile.firstName || selectedMemberProfile.name.split(' ')[0] || 'N/A'}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] space-y-1">
                <span className="text-[#78847C] dark:text-[#B1BDB4] block">Last Name</span>
                <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                  {selectedMemberProfile.lastName || selectedMemberProfile.name.split(' ').slice(1).join(' ') || 'N/A'}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] space-y-1">
                <span className="text-[#78847C] dark:text-[#B1BDB4] block">Phone Number</span>
                <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                  {selectedMemberProfile.phone || '+1 (555) 234-5678'}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] space-y-1">
                <span className="text-[#78847C] dark:text-[#B1BDB4] block">Assigned Space</span>
                <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                  {selectedMemberProfile.unitOrRoom || 'Unit Main'}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] space-y-1">
                <span className="text-[#78847C] dark:text-[#B1BDB4] block">Joined Date</span>
                <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                  {selectedMemberProfile.joinedDate}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] space-y-1">
                <span className="text-[#78847C] dark:text-[#B1BDB4] block">Workspace Scope</span>
                <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                  {activeWorkspace.name} ({activeWorkspace.type})
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] space-y-1">
              <span className="text-xs text-[#78847C] dark:text-[#B1BDB4] block">Bio & Notes</span>
              <p className="text-xs text-[#202B25] dark:text-[#F1F4F0]">
                {selectedMemberProfile.bio || 'Active resident in the Nestora community. Participates in community governance and shared space management.'}
              </p>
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
