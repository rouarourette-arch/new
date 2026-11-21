import React, { useState } from 'react';
import {
  Building,
  Plus,
  Search,
  Filter,
  Users,
  CheckCircle2,
  AlertCircle,
  Percent,
  Layers,
  Edit2,
  Trash2,
  Eye,
  UserCheck,
  Key,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { Unit } from '../../types';

export const BuildingsUnitsPage: React.FC = () => {
  const {
    units,
    members,
    addUnit,
    updateUnit,
    deleteUnit,
    assignOwnership,
    assignResidency,
    activeWorkspace,
    currentUser,
  } = useData();

  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Add unit form state
  const [unitNumber, setUnitNumber] = useState('');
  const [floor, setFloor] = useState('1');
  const [type, setType] = useState<Unit['type']>('2BR');
  const [areaSqFt, setAreaSqFt] = useState('950');
  const [ownershipSharePercentage, setOwnershipSharePercentage] = useState('5.00');
  const [residentName, setResidentName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [currentMonthlyDues, setCurrentMonthlyDues] = useState('180');

  // Edit unit state
  const [editUnit, setEditUnit] = useState<Unit | null>(null);
  const [editNumber, setEditNumber] = useState('');
  const [editFloor, setEditFloor] = useState(1);
  const [editType, setEditType] = useState<Unit['type']>('2BR');
  const [editArea, setEditArea] = useState(900);
  const [editShare, setEditShare] = useState(5.0);
  const [editDues, setEditDues] = useState(180);

  // Delete unit state
  const [deleteUnitTarget, setDeleteUnitTarget] = useState<Unit | null>(null);

  // Assign Owner state
  const [assignOwnerUnit, setAssignOwnerUnit] = useState<Unit | null>(null);
  const [selectedOwnerMemberId, setSelectedOwnerMemberId] = useState('');
  const [ownerShareInput, setOwnerShareInput] = useState(5.0);

  // Assign Resident state
  const [assignResidentUnit, setAssignResidentUnit] = useState<Unit | null>(null);
  const [selectedResidentMemberId, setSelectedResidentMemberId] = useState('');

  // Details unit state
  const [detailsUnit, setDetailsUnit] = useState<Unit | null>(null);

  const isManagerOrOwner =
    currentUser.role === 'WORKSPACE_OWNER' ||
    currentUser.role === 'WORKSPACE_MANAGER' ||
    currentUser.role === 'PLATFORM_ADMIN';

  const filteredUnits = units.filter((u) => {
    return (
      u.unitNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.residentName && u.residentName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (u.ownerName && u.ownerName.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitNumber) return;

    await addUnit({
      buildingId: activeWorkspace.id,
      unitNumber,
      floor: parseInt(floor, 10) || 1,
      type,
      areaSqFt: parseInt(areaSqFt, 10) || 800,
      ownershipSharePercentage: parseFloat(ownershipSharePercentage) || 5.0,
      residentName: residentName || 'Vacant',
      ownerName: ownerName || 'Unassigned',
      status: residentName ? 'OCCUPIED' : 'VACANT',
      currentMonthlyDues: parseFloat(currentMonthlyDues) || 180,
    });

    setIsModalOpen(false);
    setUnitNumber('');
    setResidentName('');
    setOwnerName('');
  };

  const openEdit = (u: Unit) => {
    setEditUnit(u);
    setEditNumber(u.unitNumber);
    setEditFloor(u.floor);
    setEditType(u.type);
    setEditArea(u.areaSqFt);
    setEditShare(u.ownershipSharePercentage);
    setEditDues(u.currentMonthlyDues);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUnit) return;
    await updateUnit(editUnit.id, {
      unitNumber: editNumber,
      floor: editFloor,
      type: editType,
      areaSqFt: editArea,
      ownershipSharePercentage: editShare,
      currentMonthlyDues: editDues,
    });
    setEditUnit(null);
  };

  const handleDeleteSubmit = async () => {
    if (!deleteUnitTarget) return;
    await deleteUnit(deleteUnitTarget.id);
    setDeleteUnitTarget(null);
  };

  const handleAssignOwnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignOwnerUnit || !selectedOwnerMemberId) return;
    const member = members.find((m) => m.id === selectedOwnerMemberId || m.userId === selectedOwnerMemberId);
    await assignOwnership(assignOwnerUnit.id, {
      ownerId: member?.userId || selectedOwnerMemberId,
      ownershipShare: ownerShareInput,
    });
    setAssignOwnerUnit(null);
    setSelectedOwnerMemberId('');
  };

  const handleAssignResidentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignResidentUnit || !selectedResidentMemberId) return;
    const member = members.find((m) => m.id === selectedResidentMemberId || m.userId === selectedResidentMemberId);
    await assignResidency(assignResidentUnit.id, {
      residentId: member?.userId || selectedResidentMemberId,
      isPrimary: true,
    });
    setAssignResidentUnit(null);
    setSelectedResidentMemberId('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Buildings & Units Management
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Unit register, ownership shares, resident assignments, and assessment quotas for {activeWorkspace.name}
          </p>
        </div>
        {isManagerOrOwner && (
          <Button
            variant="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => setIsModalOpen(true)}
          >
            Add Unit
          </Button>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <Input
            placeholder="Search by unit number, resident, or owner name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </div>

      {/* Units Table Card */}
      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F3F5F2]/70 dark:bg-[#1D2A23] text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
              <tr>
                <th className="py-3 px-4">Unit #</th>
                <th className="py-3 px-4">Floor / Layout</th>
                <th className="py-3 px-4">Area (Sq Ft)</th>
                <th className="py-3 px-4">Ownership Share</th>
                <th className="py-3 px-4">Current Resident</th>
                <th className="py-3 px-4">Title Deed Owner</th>
                <th className="py-3 px-4">Monthly Dues</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {filteredUnits.map((u) => (
                <tr key={u.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                  <td className="py-3.5 px-4 font-bold text-sm text-[#234B3A] dark:text-[#8FAF9A]">
                    {u.unitNumber}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#202B25] dark:text-[#F1F4F0]">
                    Floor {u.floor} • <Badge variant="neutral" size="sm">{u.type}</Badge>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-[#78847C] dark:text-[#B1BDB4]">
                    {u.areaSqFt} sq ft
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-xs text-[#202B25] dark:text-[#F1F4F0]">
                    {u.ownershipSharePercentage.toFixed(2)}%
                  </td>
                  <td className="py-3.5 px-4 font-medium text-xs text-[#202B25] dark:text-[#F1F4F0]">
                    {u.residentName}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                    {u.ownerName}
                  </td>
                  <td className="py-3.5 px-4 font-mono font-bold text-xs text-[#202B25] dark:text-[#F1F4F0]">
                    ${u.currentMonthlyDues.toFixed(2)}/mo
                  </td>
                  <td className="py-3.5 px-4">
                    <Badge
                      variant={
                        u.status === 'OCCUPIED'
                          ? 'success'
                          : u.status === 'MAINTENANCE'
                          ? 'warning'
                          : 'neutral'
                      }
                      size="sm"
                      dot
                    >
                      {u.status}
                    </Badge>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="p-1.5"
                        title="View Unit Details"
                        onClick={() => setDetailsUnit(u)}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </Button>

                      {isManagerOrOwner && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="p-1.5"
                            title="Assign Resident"
                            onClick={() => {
                              setAssignResidentUnit(u);
                              setSelectedResidentMemberId('');
                            }}
                          >
                            <UserCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="p-1.5"
                            title="Assign Title Deed Owner"
                            onClick={() => {
                              setAssignOwnerUnit(u);
                              setSelectedOwnerMemberId('');
                              setOwnerShareInput(u.ownershipSharePercentage || 5.0);
                            }}
                          >
                            <Key className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="p-1.5"
                            title="Edit Unit"
                            onClick={() => openEdit(u)}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            title="Delete Unit"
                            onClick={() => setDeleteUnitTarget(u)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

      {/* Add Unit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Register Building Unit"
        description="Add a residential or commercial condominium parcel"
      >
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Unit Number"
              placeholder="e.g. 304"
              value={unitNumber}
              onChange={(e) => setUnitNumber(e.target.value)}
              required
            />
            <Input
              label="Floor Level"
              type="number"
              value={floor}
              onChange={(e) => setFloor(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Apartment Type"
              value={type}
              onChange={(e) => setType(e.target.value as any)}
            >
              <option value="Studio">Studio</option>
              <option value="1BR">1 Bedroom</option>
              <option value="2BR">2 Bedroom</option>
              <option value="3BR">3 Bedroom</option>
              <option value="Penthouse">Penthouse</option>
              <option value="Commercial">Commercial Space</option>
            </Select>

            <Input
              label="Area (Sq Ft)"
              type="number"
              value={areaSqFt}
              onChange={(e) => setAreaSqFt(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Ownership Share (% of HOA)"
              type="number"
              step="0.01"
              value={ownershipSharePercentage}
              onChange={(e) => setOwnershipSharePercentage(e.target.value)}
              required
            />

            <Input
              label="Monthly Dues ($)"
              type="number"
              step="0.01"
              value={currentMonthlyDues}
              onChange={(e) => setCurrentMonthlyDues(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Current Resident Name"
              placeholder="e.g. Elena Vance"
              value={residentName}
              onChange={(e) => setResidentName(e.target.value)}
            />

            <Input
              label="Title Deed Owner"
              placeholder="e.g. Vance Family Trust"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Register Unit
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Unit Modal */}
      <Modal
        isOpen={!!editUnit}
        onClose={() => setEditUnit(null)}
        title={`Edit Unit #${editUnit?.unitNumber || ''}`}
        description="Update layout, area, and monthly quota"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Unit Number"
              value={editNumber}
              onChange={(e) => setEditNumber(e.target.value)}
              required
            />
            <Input
              label="Floor Level"
              type="number"
              value={editFloor}
              onChange={(e) => setEditFloor(Number(e.target.value) || 1)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Apartment Type"
              value={editType}
              onChange={(e) => setEditType(e.target.value as any)}
            >
              <option value="Studio">Studio</option>
              <option value="1BR">1 Bedroom</option>
              <option value="2BR">2 Bedroom</option>
              <option value="3BR">3 Bedroom</option>
              <option value="Penthouse">Penthouse</option>
              <option value="Commercial">Commercial Space</option>
            </Select>

            <Input
              label="Area (Sq Ft)"
              type="number"
              value={editArea}
              onChange={(e) => setEditArea(Number(e.target.value) || 800)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Ownership Share (%)"
              type="number"
              step="0.01"
              value={editShare}
              onChange={(e) => setEditShare(Number(e.target.value) || 5.0)}
              required
            />

            <Input
              label="Monthly Dues ($)"
              type="number"
              step="0.01"
              value={editDues}
              onChange={(e) => setEditDues(Number(e.target.value) || 180)}
              required
            />
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setEditUnit(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Unit Modal */}
      <Modal
        isOpen={!!deleteUnitTarget}
        onClose={() => setDeleteUnitTarget(null)}
        title="Delete Unit"
        description="Permanently remove unit from building register"
      >
        {deleteUnitTarget && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-300 text-xs space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span>Confirm Removal of Unit #{deleteUnitTarget.unitNumber}</span>
              </div>
              <p>
                Removing this apartment will delete its associated parcel configuration.
                Historical common contributions and maintenance records will be preserved for accounting integrity.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => setDeleteUnitTarget(null)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={handleDeleteSubmit}>
                Confirm Delete
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Assign Owner Modal */}
      <Modal
        isOpen={!!assignOwnerUnit}
        onClose={() => setAssignOwnerUnit(null)}
        title={`Assign Title Deed Owner - Unit #${assignOwnerUnit?.unitNumber}`}
        description="Assign condominium ownership deed and percentage share to a member"
      >
        <form onSubmit={handleAssignOwnerSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#78847C] dark:text-[#B1BDB4] mb-1">
              Select Member
            </label>
            <select
              value={selectedOwnerMemberId}
              onChange={(e) => setSelectedOwnerMemberId(e.target.value)}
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

          <Input
            label="Ownership Share (% of Building)"
            type="number"
            step="0.01"
            value={ownerShareInput}
            onChange={(e) => setOwnerShareInput(parseFloat(e.target.value) || 5.0)}
            required
          />

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setAssignOwnerUnit(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={!selectedOwnerMemberId}>
              Confirm Owner Assignment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign Resident Modal */}
      <Modal
        isOpen={!!assignResidentUnit}
        onClose={() => setAssignResidentUnit(null)}
        title={`Assign Primary Resident - Unit #${assignResidentUnit?.unitNumber}`}
        description="Assign a resident occupying this unit"
      >
        <form onSubmit={handleAssignResidentSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#78847C] dark:text-[#B1BDB4] mb-1">
              Select Resident
            </label>
            <select
              value={selectedResidentMemberId}
              onChange={(e) => setSelectedResidentMemberId(e.target.value)}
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

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setAssignResidentUnit(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={!selectedResidentMemberId}>
              Confirm Residency
            </Button>
          </div>
        </form>
      </Modal>

      {/* Unit Details Modal */}
      <Modal
        isOpen={!!detailsUnit}
        onClose={() => setDetailsUnit(null)}
        title={`Unit #${detailsUnit?.unitNumber} Details`}
        description="Comprehensive apartment specification and ownership record"
      >
        {detailsUnit && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D]">
              <div>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Layout</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{detailsUnit.type} (Floor {detailsUnit.floor})</p>
              </div>
              <div>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Area</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{detailsUnit.areaSqFt} sq ft</p>
              </div>
              <div>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Ownership Share</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{detailsUnit.ownershipSharePercentage.toFixed(2)}%</p>
              </div>
              <div>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Monthly Assessment Dues</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">${detailsUnit.currentMonthlyDues.toFixed(2)}/mo</p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between p-3 rounded-lg bg-black/[0.02] dark:bg-white/[0.02] border border-[#E3EAE4] dark:border-[#354A3D]">
                <div>
                  <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Primary Occupant</p>
                  <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{detailsUnit.residentName}</p>
                </div>
                <Badge variant={detailsUnit.status === 'OCCUPIED' ? 'success' : 'neutral'} size="sm">
                  {detailsUnit.status}
                </Badge>
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-black/[0.02] dark:bg-white/[0.02] border border-[#E3EAE4] dark:border-[#354A3D]">
                <div>
                  <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Title Deed Owner</p>
                  <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{detailsUnit.ownerName}</p>
                </div>
                <Badge variant="accent" size="sm">Owner on Deed</Badge>
              </div>
            </div>

            <div className="flex justify-end pt-3">
              <Button variant="secondary" onClick={() => setDetailsUnit(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
