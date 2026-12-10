import React, { useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  Mail,
  Phone,
  Home,
  CheckCircle2,
  Award,
  Calendar,
  DollarSign,
  Sparkles,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { WorkspaceMember, UserRole } from '../../types';
import { getDefaultMemberAvatar, getMemberAvatarSource } from '../../services/memberAvatar';

const getMemberNameParts = (member: WorkspaceMember) => {
  const name = (member.name ?? '').trim().split(/\s+/).filter(Boolean);
  return {
    firstName: member.firstName?.trim() || name[0] || '',
    lastName: member.lastName?.trim() || name.slice(1).join(' '),
  };
};

const getMemberDisplayName = (member: WorkspaceMember) => {
  const { firstName, lastName } = getMemberNameParts(member);
  return [firstName, lastName].filter(Boolean).join(' ') || member.name?.trim() || member.email;
};

const MemberAvatar: React.FC<{ member: WorkspaceMember; large?: boolean }> = ({ member, large = false }) => {
  const sizeClass = large ? 'h-16 w-16 rounded-2xl text-lg' : 'h-14 w-14 rounded-2xl text-base';
  const avatarUrl = getMemberAvatarSource(member);
  const defaultAvatarUrl = getDefaultMemberAvatar(member.userId || member.id || member.email);
  return (
    <div className={`relative shrink-0 ${sizeClass}`}>
      <img
        src={avatarUrl}
        alt={`${getMemberDisplayName(member)} profile avatar`}
        onError={(event) => {
          const image = event.currentTarget;
          if (image.dataset.defaultAvatar !== 'true') {
            image.dataset.defaultAvatar = 'true';
            image.src = defaultAvatarUrl;
          } else {
            image.style.visibility = 'hidden';
          }
        }}
        className={`relative object-cover border-2 border-[#E7EFE8] shadow-sm dark:border-[#354A3D] ${sizeClass}`}
      />
    </div>
  );
};

export const MemberProfileModal: React.FC<{
  member: WorkspaceMember;
  workspaceName?: string;
  onClose: () => void;
}> = ({ member, workspaceName, onClose }) => {
  const nameParts = getMemberNameParts(member);
  const emergencyContact = member.emergencyContact;
  const emergencyName = emergencyContact?.name?.trim();
  const emergencyPhone = emergencyContact?.phone?.trim();
  const emergencyRelation = emergencyContact?.relation?.trim();
  const hasEmergencyContact = Boolean(emergencyName || emergencyPhone || emergencyRelation);

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={getMemberDisplayName(member)}
      description={`Roommate Profile${workspaceName ? ` in ${workspaceName}` : ''}`}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <MemberAvatar member={member} large />
          <div className="min-w-0 space-y-1">
            <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
              {getMemberDisplayName(member)}
            </h3>
            <p className="break-all text-xs text-[#78847C] dark:text-[#B1BDB4]">Email: {member.email}</p>
            {member.phone?.trim() && <p className="text-xs text-[#78847C]">Phone: {member.phone.trim()}</p>}
            <Badge variant="primary" size="sm">{member.role.replace('_', ' ')}</Badge>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-[#E3EAE4] pt-3 text-xs dark:border-[#354A3D]">
          <div className="rounded-xl bg-[#F3F5F2] p-3 dark:bg-[#1D2A23]">
            <span className="text-[#78847C] dark:text-[#B1BDB4]">First Name</span>
            <p className="mt-0.5 text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">{nameParts.firstName || '—'}</p>
          </div>
          <div className="rounded-xl bg-[#F3F5F2] p-3 dark:bg-[#1D2A23]">
            <span className="text-[#78847C] dark:text-[#B1BDB4]">Last Name</span>
            <p className="mt-0.5 text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">{nameParts.lastName || '—'}</p>
          </div>
          <div className="rounded-xl bg-[#F3F5F2] p-3 dark:bg-[#1D2A23]">
            <span className="text-[#78847C] dark:text-[#B1BDB4]">Assigned Quarters</span>
            <p className="mt-0.5 text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">{member.unitOrRoom || '—'}</p>
          </div>
          <div className="rounded-xl bg-[#F3F5F2] p-3 dark:bg-[#1D2A23]">
            <span className="text-[#78847C] dark:text-[#B1BDB4]">Tenancy Status</span>
            <p className="mt-0.5 text-sm font-bold text-emerald-600 dark:text-emerald-400">
              {member.status === 'ACTIVE' ? 'Active workspace membership' : member.status.replace('_', ' ')}
            </p>
          </div>
        </div>

        {hasEmergencyContact && (
          <section aria-label="Emergency Contact" className="space-y-2 rounded-xl border border-[#E3EAE4] p-3 dark:border-[#354A3D]">
            <h4 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">Emergency Contact</h4>
            {emergencyName && <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]"><span className="font-semibold">Name:</span> {emergencyName}</p>}
            {emergencyPhone && <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]"><span className="font-semibold">Phone:</span> {emergencyPhone}</p>}
            {emergencyRelation && <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]"><span className="font-semibold">Relationship:</span> {emergencyRelation}</p>}
          </section>
        )}

        <div className="flex justify-end pt-2">
          <Button variant="secondary" onClick={onClose}>Close</Button>
        </div>
      </div>
    </Modal>
  );
};

export const LivingMembersPage: React.FC = () => {
  const { members, activeWorkspace, inviteMember, refreshWorkspaceMembers } = useData();
  const [selectedMember, setSelectedMember] = useState<WorkspaceMember | null>(null);
  const [isInviteOpen, setIsInviteOpen] = useState(false);

  useEffect(() => {
    if (activeWorkspace?.id) {
      void refreshWorkspaceMembers?.().catch((): void => undefined);
    }
  }, [activeWorkspace?.id]);

  const [email, setEmail] = useState('');
  const [inviteError, setInviteError] = useState<string | null>(null);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setInviteError(null);
    try {
      await inviteMember({ email, role: 'ROOMMATE' });
      setIsInviteOpen(false);
      setEmail('');
    } catch (error) {
      setInviteError(error instanceof Error ? error.message : 'Invitation could not be sent.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Roommates & Members Profile Roster
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Profiles, room assignments, chore points, and contacts for {activeWorkspace?.name}
          </p>
        </div>
        <Button
          variant="primary"
          icon={<UserPlus className="w-4 h-4" />}
          onClick={() => setIsInviteOpen(true)}
        >
          Add Roommate
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {members.map((member) => {
          const nameParts = getMemberNameParts(member);
          const emergencyContact = member.emergencyContact;
          const emergencyName = emergencyContact?.name?.trim();
          const emergencyRelation = emergencyContact?.relation?.trim();
          const emergencyPhone = emergencyContact?.phone?.trim();
          const hasEmergencyContact = Boolean(emergencyName || emergencyRelation || emergencyPhone);
          const completedPoints = member.contributionPoints ?? 0;

          return (
            <Card
              key={member.id}
              className="flex flex-col justify-between hover:shadow-md transition-all duration-200"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <MemberAvatar member={member} />
                  <Badge
                    variant={member.role === 'WORKSPACE_MANAGER' ? 'primary' : 'neutral'}
                    size="sm"
                  >
                    {member.role.replace('_', ' ')}
                  </Badge>
                </div>

                <div>
                  <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                    {getMemberDisplayName(member)}
                  </h3>
                  <p className="mt-1 text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                    <span>First name: {nameParts.firstName || '—'}</span>
                    <span className="mx-1.5">·</span>
                    <span>Last name: {nameParts.lastName || '—'}</span>
                  </p>
                  <div className="flex items-center gap-1.5 text-xs text-[#234B3A] dark:text-[#8FAF9A] font-semibold mt-0.5">
                    <Home className="w-3.5 h-3.5" />
                    <span>{member.unitOrRoom}</span>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#E3EAE4] dark:border-[#354A3D] text-xs text-[#78847C] dark:text-[#B1BDB4]">
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-[#78847C]" />
                    <span className="truncate">{member.email}</span>
                  </div>
                  {member.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-[#78847C]" />
                      <span>{member.phone}</span>
                    </div>
                  )}
                  {hasEmergencyContact && <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-[#78847C]" /><span>Emergency contact: {[emergencyName, emergencyRelation, emergencyPhone].filter(Boolean).join(' · ')}</span></div>}
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-[#78847C]" />
                    <span>Joined {member.joinedDate}</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 text-[#202B25] dark:text-[#F1F4F0] font-medium">
                    <Award className="w-3.5 h-3.5 text-[#D9A66F]" />
                    <span>Chore Score:</span>
                  </div>
                  <span className="font-bold text-[#234B3A] dark:text-[#8FAF9A]">
                    {completedPoints} pts
                  </span>
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-[#E3EAE4] dark:border-[#354A3D]">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => setSelectedMember(member)}
                >
                  View Details
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {selectedMember && (
        <MemberProfileModal
          member={selectedMember}
          workspaceName={activeWorkspace?.name}
          onClose={() => setSelectedMember(null)}
        />
      )}

      {/* Invite Modal */}
      <Modal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        title="Invite New Roommate"
        description="Add a new resident to the shared living ledger and chore rotation"
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <Input
            label="Email Address"
            type="email"
            placeholder="liam@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          {inviteError && <p role="alert" className="text-sm text-red-600">{inviteError}</p>}
          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsInviteOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Send Invitation
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
