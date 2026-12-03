import React, { useState } from 'react';
import {
  UserCheck,
  Plus,
  Search,
  Mail,
  Phone,
  Home,
  Shield,
  FileText,
  Percent,
  Key,
  Users,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';

export const BuildingsResidentsPage: React.FC = () => {
  const { units, members, activeWorkspace, assignResidency, assignOwnership } = useData();
  const [searchTerm, setSearchTerm] = useState('');
  const [isAssignResidentOpen, setIsAssignResidentOpen] = useState(false);
  const [isAssignOwnerOpen, setIsAssignOwnerOpen] = useState(false);

  // Assign resident state
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [startDate, setStartDate] = useState('');

  // Assign owner state
  const [ownerMemberId, setOwnerMemberId] = useState('');
  const [ownerUnitId, setOwnerUnitId] = useState('');
  const [ownershipShare, setOwnershipShare] = useState('100');

  const canManageResidents = activeWorkspace?.permissions?.includes('workspace:edit') === true;

  // Construct real resident roster by joining units with members
  const realRoster = units.map((u) => {
    const residentMember = members.find(
        (m) => m.userId === u.residentUserId
    );
    const ownerMember = members.find(
        (m) => m.userId === u.ownerUserId
    );

    const isOwnerOccupant = Boolean(u.residentUserId && u.residentUserId === u.ownerUserId);
    const role = isOwnerOccupant
      ? 'Owner-Occupant'
      : u.residentUserId
      ? 'Tenant Resident'
      : 'Vacant Parcel';

    return {
      unitId: u.id,
      unitNumber: u.unitNumber,
      residentName: u.residentName ?? null,
      ownerName: u.ownerName ?? null,
      role,
      email: residentMember?.email ?? null,
      phone: residentMember?.phone || null,
      share: u.ownershipSharePercentage ?? null,
      status: u.status === 'OCCUPIED' ? 'Active' : u.status === 'VACANT' ? 'Unoccupied' : 'Unavailable',
      dues: u.currentMonthlyDues ?? null,
      floor: u.floor,
      type: u.type,
    };
  });

  const filtered = realRoster.filter((r) => {
    return (
      (r.residentName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.ownerName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.unitNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.email || '').toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  const handleAssignResident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberId || !selectedUnitId) return;
    const member = members.find((m) => m.id === selectedMemberId || m.userId === selectedMemberId);
    await assignResidency(selectedUnitId, {
      residentId: member?.userId || selectedMemberId,
      ...(startDate ? { startDate } : {}),
      isPrimary: true,
    });
    setIsAssignResidentOpen(false);
    setSelectedMemberId('');
    setSelectedUnitId('');
    setStartDate('');
  };

  const handleAssignOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerMemberId || !ownerUnitId || !Number.isFinite(Number(ownershipShare)) || Number(ownershipShare) <= 0) return;
    const member = members.find((m) => m.id === ownerMemberId || m.userId === ownerMemberId);
    await assignOwnership(ownerUnitId, {
      ownerId: member?.userId || ownerMemberId,
      ownershipShare: Number(ownershipShare),
      ...(startDate ? { startDate } : {}),
    });
    setIsAssignOwnerOpen(false);
    setOwnerMemberId('');
    setOwnerUnitId('');
    setStartDate('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Residents, Owners & Occupancy Directory
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Verified resident roster, ownership deed holders, and parking allocations in {activeWorkspace.name}
          </p>
        </div>
        {canManageResidents && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              icon={<Key className="w-4 h-4 text-amber-500" />}
              onClick={() => setIsAssignOwnerOpen(true)}
            >
              Assign Deed Owner
            </Button>
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => setIsAssignResidentOpen(true)}
            >
              Register Resident
            </Button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div className="flex-1">
          <Input
            placeholder="Search by resident name, deed owner, unit number, or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filtered.map((item) => (
          <Card key={item.unitId} className="flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                    {item.residentName ?? `Unit ${item.unitNumber}`}
                  </h3>
                  <div className="flex items-center gap-2 text-xs text-[#234B3A] dark:text-[#8FAF9A] font-semibold mt-0.5">
                    <Home className="w-3.5 h-3.5" />
                    <span>Unit {item.unitNumber} (Floor {item.floor})</span>
                    <span>•</span>
                    <Badge variant="neutral" size="sm">{item.role}</Badge>
                  </div>
                </div>
                <Badge variant={item.status === 'Active' ? 'success' : 'neutral'} size="sm" dot>
                  {item.status}
                </Badge>
              </div>

              <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] space-y-1.5 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                <div className="flex items-center justify-between">
                  <span>Deed Owner:</span>
                  <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                    {item.ownerName ?? 'Unavailable'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Ownership Share:</span>
                  <span className="font-bold text-[#202B25] dark:text-[#F1F4F0]">
                    {item.share == null ? 'Unavailable' : `${item.share.toFixed(2)}%`}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Monthly Assessment:</span>
                  <span className="font-mono font-medium text-[#202B25] dark:text-[#F1F4F0]">
                    {item.dues == null ? 'Unavailable' : `$${item.dues.toFixed(2)}/mo`}
                  </span>
                </div>
              </div>

              <div className="space-y-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                <div className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5" />
                  <span>{item.email || 'Unavailable'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5" />
                  <span>{item.phone || 'Unavailable'}</span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between text-xs text-[#78847C] dark:text-[#B1BDB4]">
              <span className="flex items-center gap-1 font-mono">
                <FileText className="w-3.5 h-3.5" />
                Unit #{item.unitNumber}
              </span>
              <span>{item.type}</span>
            </div>
          </Card>
        ))}
      </div>

      {/* Assign Resident Modal */}
      <Modal
        isOpen={isAssignResidentOpen}
        onClose={() => setIsAssignResidentOpen(false)}
        title="Register Resident to Unit"
        description="Link an active member to an apartment parcel as primary occupant"
      >
        <form onSubmit={handleAssignResident} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#78847C] dark:text-[#B1BDB4] mb-1">
              Select Workspace Member
            </label>
            <select
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="w-full text-xs rounded-xl bg-white dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] p-2.5 outline-none font-medium"
              required
            >
              <option value="">-- Choose Member --</option>
              {members.map((m) => (
                <option key={m.id} value={m.userId || m.id}>
                  {m.name} ({m.email}) - {m.role}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#78847C] dark:text-[#B1BDB4] mb-1">
              Select Apartment Unit
            </label>
            <select
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
              className="w-full text-xs rounded-xl bg-white dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] p-2.5 outline-none font-medium"
              required
            >
              <option value="">-- Choose Unit --</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  Unit #{u.unitNumber} (Floor {u.floor ?? 'Unavailable'}) - {u.status ?? 'Unavailable'}
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Occupancy Start Date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsAssignResidentOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={!selectedMemberId || !selectedUnitId}>
              Confirm Registration
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign Deed Owner Modal */}
      <Modal
        isOpen={isAssignOwnerOpen}
        onClose={() => setIsAssignOwnerOpen(false)}
        title="Assign Condominium Title Deed Owner"
        description="Register a member as title owner of an apartment"
      >
        <form onSubmit={handleAssignOwner} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#78847C] dark:text-[#B1BDB4] mb-1">
              Select Deed Owner
            </label>
            <select
              value={ownerMemberId}
              onChange={(e) => setOwnerMemberId(e.target.value)}
              className="w-full text-xs rounded-xl bg-white dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] p-2.5 outline-none font-medium"
              required
            >
              <option value="">-- Choose Member --</option>
              {members.map((m) => (
                <option key={m.id} value={m.userId || m.id}>
                  {m.name} ({m.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#78847C] dark:text-[#B1BDB4] mb-1">
              Select Apartment Unit
            </label>
            <select
              value={ownerUnitId}
              onChange={(e) => setOwnerUnitId(e.target.value)}
              className="w-full text-xs rounded-xl bg-white dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] p-2.5 outline-none font-medium"
              required
            >
              <option value="">-- Choose Unit --</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  Unit #{u.unitNumber} - Current Owner: {u.ownerName ?? 'Unavailable'}
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Ownership Share (% of Building Quorum)"
            type="number"
            step="0.01"
            value={ownershipShare}
            onChange={(e) => setOwnershipShare(e.target.value)}
            required
          />

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsAssignOwnerOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={!ownerMemberId || !ownerUnitId}>
              Confirm Deed Ownership
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
