import React, { useEffect, useMemo, useState } from 'react';
import {
  Building,
  Plus,
  Search,
  AlertCircle,
  Edit2,
  Trash2,
  Eye,
  UserCheck,
  Key,
  MapPin,
  Loader2,
  RefreshCw,
  UserMinus,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { buildingsService } from '../../services/buildingsService';
import { hasWorkspacePermission } from '../../services/workspaceNavigation';
import { Unit } from '../../types';
import { getEligibleResidents } from './buildingsUnitsEligibility';

type BuildingOverview = {
  id: string;
  name: string;
  status?: string;
  address?: string | null;
  city?: string | null;
  numberOfFloors?: number | null;
  memberCount?: number;
};

type UnitDetailRecord = {
  id: string;
  number: string;
  floor: number;
  area: string | number;
  description?: string | null;
  ownerships?: Array<{
    id: string;
    startDate: string;
    endDate: string | null;
    user: { id: string; fullName: string; email: string };
  }>;
  residencies?: Array<{
    id: string;
    isPrimary: boolean;
    startDate: string;
    endDate: string | null;
    user: { id: string; fullName: string; email: string };
  }>;
};

export const BuildingsUnitsPage: React.FC = () => {
  const {
    units,
    members,
    currentUser,
    addUnit,
    updateUnit,
    deleteUnit,
    assignOwnership,
    assignResidency,
    activeWorkspace,
    isWorkspaceDataLoading,
    workspaceDataErrors,
    refreshBuildingData,
  } = useData();

  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Building overview & edit modal
  const [buildingInfo, setBuildingInfo] = useState<BuildingOverview | null>(null);
  const [isEditBuildingOpen, setIsEditBuildingOpen] = useState(false);
  const [buildingAddress, setBuildingAddress] = useState('');
  const [buildingCity, setBuildingCity] = useState('');
  const [buildingFloors, setBuildingFloors] = useState('');
  const [buildingError, setBuildingError] = useState<string | null>(null);

  // Add unit form state
  const [unitNumber, setUnitNumber] = useState('');
  const [floor, setFloor] = useState('');
  const [areaSqFt, setAreaSqFt] = useState('');
  const [unitDescription, setUnitDescription] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  // Edit unit state
  const [editUnit, setEditUnit] = useState<Unit | null>(null);
  const [editNumber, setEditNumber] = useState('');
  const [editFloor, setEditFloor] = useState('');
  const [editArea, setEditArea] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editMonthlyRent, setEditMonthlyRent] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  // Delete unit state
  const [deleteUnitTarget, setDeleteUnitTarget] = useState<Unit | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Assign Owner state
  const [assignOwnerUnit, setAssignOwnerUnit] = useState<Unit | null>(null);
  const [selectedOwnerMemberId, setSelectedOwnerMemberId] = useState('');
  const [ownerError, setOwnerError] = useState<string | null>(null);

  // Assign Resident state
  const [assignResidentUnit, setAssignResidentUnit] = useState<Unit | null>(null);
  const [selectedResidentMemberId, setSelectedResidentMemberId] = useState('');
  const [residentError, setResidentError] = useState<string | null>(null);

  // Details unit state
  const [detailsUnit, setDetailsUnit] = useState<Unit | null>(null);
  const [unitDetails, setUnitDetails] = useState<UnitDetailRecord | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const canEditUnits = hasWorkspacePermission(activeWorkspace, 'workspace:edit');
  const workspaceRole = activeWorkspace?.role?.toUpperCase() ?? '';
  const isProvider = workspaceRole === 'PROVIDER';
  const canManageRent = ['OWNER', 'MANAGER', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER'].includes(workspaceRole);
  const canSeeUnitFinancials = (unit: Unit) =>
    ['OWNER', 'MANAGER', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER'].includes(workspaceRole) ||
    (workspaceRole === 'RESIDENT' && unit.residentUserId === currentUser?.id);
  const workspaceId = activeWorkspace?.id ?? '';

  useEffect(() => {
    let cancelled = false;
    if (!workspaceId || activeWorkspace?.type !== 'BUILDING') {
      setBuildingInfo(null);
      return () => { cancelled = true; };
    }
    void buildingsService
      .getBuilding(workspaceId)
      .then((info) => {
        if (!cancelled) setBuildingInfo(info ?? null);
      })
      .catch(() => {
        if (!cancelled) setBuildingInfo(null);
      });
    return () => { cancelled = true; };
  }, [workspaceId, activeWorkspace?.type]);

  const loadDetailsForUnit = async (unitId: string) => {
    if (!workspaceId) return;
    setDetailsLoading(true);
    setDetailsError(null);
    try {
      const detail = await buildingsService.getUnitDetails(workspaceId, unitId);
      setUnitDetails(detail ?? null);
    } catch (err) {
      setDetailsError(err instanceof Error ? err.message : 'Unit details could not be loaded.');
    } finally {
      setDetailsLoading(false);
    }
  };

  useEffect(() => {
    if (!detailsUnit) {
      setUnitDetails(null);
      setDetailsError(null);
      return;
    }
    void loadDetailsForUnit(detailsUnit.id);
  }, [detailsUnit?.id, workspaceId]);

  const eligibleMembers = useMemo(
    () =>
      getEligibleResidents(members, units),
    [members, units],
  );

  const filteredUnits = useMemo(
    () =>
      units.filter((u) => {
        const query = searchTerm.trim().toLowerCase();
        if (!query) return true;
        return (
          u.unitNumber.toLowerCase().includes(query) ||
          (u.residentName && u.residentName.toLowerCase().includes(query)) ||
          (u.ownerName && u.ownerName.toLowerCase().includes(query))
        );
      }),
    [units, searchTerm],
  );

  const handleOpenEditBuilding = () => {
    setBuildingAddress(buildingInfo?.address ?? activeWorkspace?.address ?? '');
    setBuildingCity(buildingInfo?.city ?? activeWorkspace?.city ?? '');
    setBuildingFloors(
      buildingInfo?.numberOfFloors != null
        ? String(buildingInfo.numberOfFloors)
        : activeWorkspace?.numberOfFloors != null
          ? String(activeWorkspace.numberOfFloors)
          : '1',
    );
    setBuildingError(null);
    setIsEditBuildingOpen(true);
  };

  const handleEditBuildingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    const floors = Number(buildingFloors);
    if (!Number.isInteger(floors) || floors < 1) {
      setBuildingError('Number of floors must be a positive whole number.');
      return;
    }
    setIsSubmitting(true);
    setBuildingError(null);
    try {
      const updated = await buildingsService.updateBuilding(workspaceId, {
        ...(buildingAddress.trim() ? { address: buildingAddress.trim() } : {}),
        ...(buildingCity.trim() ? { city: buildingCity.trim() } : {}),
        numberOfFloors: floors,
      });
      setBuildingInfo((prev) => ({
        ...(prev ?? { id: workspaceId, name: activeWorkspace?.name ?? '' }),
        address: updated.address ?? buildingAddress.trim(),
        city: updated.city ?? buildingCity.trim(),
        numberOfFloors: updated.numberOfFloors ?? floors,
      }));
      setIsEditBuildingOpen(false);
    } catch (err) {
      setBuildingError(err instanceof Error ? err.message : 'Building details could not be updated.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedNumber = unitNumber.trim().toUpperCase();
    const parsedFloor = Number(floor);
    const parsedArea = Number(areaSqFt);
    const parsedRent = monthlyRent.trim() === '' ? undefined : Number(monthlyRent);

    if (!normalizedNumber) {
      setAddError('Unit number is required.');
      return;
    }
    if (floor.trim() === '' || !Number.isInteger(parsedFloor)) {
      setAddError('Floor must be a whole number (0 for ground floor).');
      return;
    }
    if (!Number.isFinite(parsedArea) || parsedArea <= 0) {
      setAddError('Area must be greater than 0 sq m.');
      return;
    }
    if (parsedRent !== undefined && (!Number.isFinite(parsedRent) || parsedRent < 0 || !/^\d+(\.\d{1,2})?$/.test(monthlyRent.trim()))) {
      setAddError('Monthly rent must be a valid non-negative amount with up to 2 decimal places.');
      return;
    }
    if (units.some((u) => u.unitNumber.trim().toUpperCase() === normalizedNumber)) {
      setAddError(`Unit "${normalizedNumber}" already exists in this building.`);
      return;
    }

    setIsSubmitting(true);
    setAddError(null);
    try {
      await addUnit({
        buildingId: workspaceId,
        unitNumber: normalizedNumber,
        floor: parsedFloor,
        areaSqFt: parsedArea,
        ...(unitDescription.trim() ? { description: unitDescription.trim() } : {}),
        ...(parsedRent !== undefined ? { monthlyRent: parsedRent } : {}),
      });
      setIsModalOpen(false);
      setUnitNumber('');
      setFloor('');
      setAreaSqFt('');
      setUnitDescription('');
      setMonthlyRent('');
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Unit could not be created.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEdit = (u: Unit) => {
    setEditUnit(u);
    setEditNumber(u.unitNumber);
    setEditFloor(u.floor == null ? '' : String(u.floor));
    setEditArea(u.areaSqFt == null ? '' : String(u.areaSqFt));
    setEditDescription(u.description ?? '');
    setEditMonthlyRent(u.monthlyRent == null ? '' : String(u.monthlyRent));
    setEditError(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUnit) return;
    const normalizedNumber = editNumber.trim().toUpperCase();
    const parsedFloor = Number(editFloor);
    const parsedArea = Number(editArea);
    const parsedRent = editMonthlyRent.trim() === '' ? undefined : Number(editMonthlyRent);

    if (!normalizedNumber) {
      setEditError('Unit number is required.');
      return;
    }
    if (editFloor.trim() === '' || !Number.isInteger(parsedFloor)) {
      setEditError('Floor must be a whole number.');
      return;
    }
    if (!Number.isFinite(parsedArea) || parsedArea <= 0) {
      setEditError('Area must be greater than 0 sq m.');
      return;
    }
    if (canManageRent && parsedRent !== undefined && (!Number.isFinite(parsedRent) || parsedRent < 0 || !/^\d+(\.\d{1,2})?$/.test(editMonthlyRent.trim()))) {
      setEditError('Monthly rent must be a valid non-negative amount with up to 2 decimal places.');
      return;
    }
    if (units.some((u) => u.id !== editUnit.id && u.unitNumber.trim().toUpperCase() === normalizedNumber)) {
      setEditError(`Unit "${normalizedNumber}" is already in use in this building.`);
      return;
    }

    setIsSubmitting(true);
    setEditError(null);
    try {
      await updateUnit(editUnit.id, {
        unitNumber: normalizedNumber,
        floor: parsedFloor,
        areaSqFt: parsedArea,
        description: editDescription.trim() || null,
        ...(canManageRent ? { monthlyRent: parsedRent ?? null } : {}),
      });
      setEditUnit(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unit could not be updated.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteSubmit = async () => {
    if (!deleteUnitTarget) return;
    setIsSubmitting(true);
    setDeleteError(null);
    try {
      await deleteUnit(deleteUnitTarget.id);
      setDeleteUnitTarget(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unit could not be deleted.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAssignOwnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignOwnerUnit || !selectedOwnerMemberId) return;
    setIsSubmitting(true);
    setOwnerError(null);
    try {
      const member = eligibleMembers.find((m) => m.id === selectedOwnerMemberId || m.userId === selectedOwnerMemberId);
      await assignOwnership(assignOwnerUnit.id, {
        ownerId: member?.userId || selectedOwnerMemberId,
      });
      setAssignOwnerUnit(null);
      setSelectedOwnerMemberId('');
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : 'Ownership could not be assigned.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAssignResidentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignResidentUnit || !selectedResidentMemberId) return;
    setIsSubmitting(true);
    setResidentError(null);
    try {
      const member = eligibleMembers.find((m) => m.id === selectedResidentMemberId || m.userId === selectedResidentMemberId);
      await assignResidency(assignResidentUnit.id, {
        residentId: member?.userId || selectedResidentMemberId,
        isPrimary: true,
      });
      setAssignResidentUnit(null);
      setSelectedResidentMemberId('');
    } catch (err) {
      setResidentError(err instanceof Error ? err.message : 'Resident could not be assigned.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEndOwnership = async (unitId: string, ownershipId: string) => {
    if (!workspaceId) return;
    setDetailsError(null);
    try {
      await buildingsService.updateOwnership(workspaceId, unitId, ownershipId, {
        endDate: new Date().toISOString(),
      });
      await Promise.all([refreshBuildingData(), loadDetailsForUnit(unitId)]);
    } catch (err) {
      setDetailsError(err instanceof Error ? err.message : 'Ownership could not be ended.');
    }
  };

  const handleEndResidency = async (unitId: string, residencyId: string) => {
    if (!workspaceId) return;
    setDetailsError(null);
    try {
      await buildingsService.updateResidency(workspaceId, unitId, residencyId, {
        endDate: new Date().toISOString(),
      });
      await Promise.all([refreshBuildingData(), loadDetailsForUnit(unitId)]);
    } catch (err) {
      setDetailsError(err instanceof Error ? err.message : 'Residency could not be ended.');
    }
  };

  const displayAddress = buildingInfo?.address ?? activeWorkspace?.address;
  const displayCity = buildingInfo?.city ?? activeWorkspace?.city;
  const displayFloors = buildingInfo?.numberOfFloors ?? activeWorkspace?.numberOfFloors;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Buildings & Units Management
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Unit register, ownership shares, resident assignments, and assessment quotas for {activeWorkspace?.name}
          </p>
        </div>
        {canEditUnits && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              icon={<Edit2 className="w-4 h-4" />}
              onClick={handleOpenEditBuilding}
            >
              Edit Building
            </Button>
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => {
                setAddError(null);
                setIsModalOpen(true);
              }}
            >
              Add Unit
            </Button>
          </div>
        )}
      </div>

      {/* Building Profile Summary */}
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 px-4">
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#202B25] dark:text-[#F1F4F0]">
            <Building className="w-4 h-4 text-[#234B3A] dark:text-[#8FAF9A]" />
            {buildingInfo?.name || activeWorkspace?.name}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5" />
            {[displayAddress, displayCity].filter(Boolean).join(', ') || 'Address not set'}
          </span>
          <span>Floors: {displayFloors ?? '—'}</span>
          <span>Registered Units: {units.length}</span>
        </div>
        {buildingInfo?.status && (
          <Badge variant={buildingInfo.status === 'ACTIVE' ? 'success' : 'neutral'} size="sm">
            {buildingInfo.status}
          </Badge>
        )}
      </Card>

      {/* Error State */}
      {workspaceDataErrors.length > 0 && (
        <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-rose-200 dark:border-rose-800/60 bg-rose-50/50 dark:bg-rose-950/20">
          <div className="flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{workspaceDataErrors[0]}</span>
          </div>
          <Button variant="outline" size="sm" icon={<RefreshCw className="w-3.5 h-3.5" />} onClick={() => void refreshBuildingData()}>
            Retry
          </Button>
        </Card>
      )}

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
        {isWorkspaceDataLoading && units.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#78847C] dark:text-[#B1BDB4]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading building units…</span>
          </div>
        ) : filteredUnits.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">
              {units.length === 0 ? 'No units registered in this building yet.' : 'No units match your search.'}
            </p>
            <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
              {units.length === 0 && canEditUnits
                ? 'Click "Add Unit" to register the first apartment unit.'
                : 'Try adjusting your search query.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F3F5F2]/70 dark:bg-[#1D2A23] text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
                <tr>
                  <th className="py-3 px-4">Unit #</th>
                  <th className="py-3 px-4">Floor</th>
                  <th className="py-3 px-4">Area (sq m)</th>
                  <th className="py-3 px-4">Current Resident</th>
                  <th className="py-3 px-4">Title Deed Owner</th>
                  {!isProvider && <th className="py-3 px-4">Monthly Dues</th>}
                  {!isProvider && <th className="py-3 px-4">Monthly Rent</th>}
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {filteredUnits.map((u) => (
                  <tr key={u.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                    <td className="py-3.5 px-4 font-bold text-sm text-[#234B3A] dark:text-[#8FAF9A]">
                      <div>{u.unitNumber}</div>
                      {u.description && (
                        <p className="text-[11px] font-normal text-[#78847C] dark:text-[#B1BDB4] truncate max-w-[160px]">
                          {u.description}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#202B25] dark:text-[#F1F4F0]">
                      Floor {u.floor ?? '—'}
                      {u.type ? (
                        <>
                          {' · '}
                          <Badge variant="neutral" size="sm">{u.type}</Badge>
                        </>
                      ) : null}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#78847C] dark:text-[#B1BDB4]">
                      {u.areaSqFt == null ? '—' : `${u.areaSqFt} sq m`}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-xs text-[#202B25] dark:text-[#F1F4F0]">
                      {u.residentName ?? 'Unassigned'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                      {u.ownerName ?? 'Unassigned'}
                    </td>
                    {!isProvider && <td className="py-3.5 px-4 font-mono font-bold text-xs text-[#202B25] dark:text-[#F1F4F0]">
                      {!canSeeUnitFinancials(u) ? '—' : u.currentMonthlyDues == null ? 'Not defined' : `TND ${u.currentMonthlyDues.toFixed(2)}/mo${u.currentMonthlyDuesMonth ? ` · ${u.currentMonthlyDuesMonth}` : ''}`}
                    </td>}
                    {!isProvider && <td className="py-3.5 px-4 font-mono font-bold text-xs text-[#202B25] dark:text-[#F1F4F0]">
                      {!canSeeUnitFinancials(u) ? '—' : u.monthlyRent == null ? 'Not defined' : `TND ${u.monthlyRent.toFixed(2)}/mo`}
                    </td>}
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
                        {u.status || 'VACANT'}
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

                        {canEditUnits && (
                          <>
                            {u.status !== 'OCCUPIED' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="p-1.5"
                              title="Assign Resident"
                              onClick={() => {
                                setAssignResidentUnit(u);
                                setSelectedResidentMemberId('');
                                setResidentError(null);
                              }}
                            >
                              <UserCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              className="p-1.5"
                              title="Assign Title Deed Owner"
                              onClick={() => {
                                setAssignOwnerUnit(u);
                                setSelectedOwnerMemberId('');
                                setOwnerError(null);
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
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteUnitTarget(u);
                              }}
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
        )}
      </Card>

      {/* Edit Building Modal */}
      <Modal
        isOpen={isEditBuildingOpen}
        onClose={() => setIsEditBuildingOpen(false)}
        title="Edit Building Details"
        description="Update the building address, city, and total floors."
      >
        <form onSubmit={handleEditBuildingSubmit} className="space-y-4">
          {buildingError && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 p-2.5 rounded-lg">
              {buildingError}
            </p>
          )}
          <Input
            label="Street Address"
            value={buildingAddress}
            onChange={(e) => setBuildingAddress(e.target.value)}
            placeholder="e.g. 15 Avenue Habib Bourguiba"
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="City"
              value={buildingCity}
              onChange={(e) => setBuildingCity(e.target.value)}
              placeholder="e.g. Tunis"
            />
            <Input
              label="Total Floors"
              type="number"
              min={1}
              value={buildingFloors}
              onChange={(e) => setBuildingFloors(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsEditBuildingOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={isSubmitting}>
              Save Building
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Unit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Register Building Unit"
        description="Add a condominium unit using its unit number, floor, and area."
      >
        <form onSubmit={handleAdd} className="space-y-4">
          {addError && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 p-2.5 rounded-lg">
              {addError}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Unit Number"
              placeholder="e.g. A304"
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

          <Input
            label="Area (square meters)"
            type="number"
            step="0.01"
            min="0.01"
            value={areaSqFt}
            onChange={(e) => setAreaSqFt(e.target.value)}
            required
          />

          {canManageRent && <Input label="Monthly Rent Amount (TND)" type="number" step="0.01" min="0" value={monthlyRent} onChange={(e) => setMonthlyRent(e.target.value)} placeholder="Leave blank if not rented" />}

          <Input
            label="Description (optional)"
            placeholder="e.g. 2BR corner apartment"
            value={unitDescription}
            onChange={(e) => setUnitDescription(e.target.value)}
          />

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={isSubmitting}>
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
        description="Update the unit number, floor, area, or description."
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          {editError && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 p-2.5 rounded-lg">
              {editError}
            </p>
          )}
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
              onChange={(e) => setEditFloor(e.target.value)}
              required
            />
          </div>

          <Input
            label="Area (square meters)"
            type="number"
            step="0.01"
            min="0.01"
            value={editArea}
            onChange={(e) => setEditArea(e.target.value)}
            required
          />

          {canManageRent && <Input label="Monthly Rent Amount (TND)" type="number" step="0.01" min="0" value={editMonthlyRent} onChange={(e) => setEditMonthlyRent(e.target.value)} placeholder="Leave blank if not rented" />}

          <Input
            label="Description (optional)"
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
          />

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setEditUnit(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={isSubmitting}>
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
            {deleteError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 p-2.5 rounded-lg">
                {deleteError}
              </p>
            )}
            <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-300 text-xs space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span>Confirm Removal of Unit #{deleteUnitTarget.unitNumber}</span>
              </div>
              <p>
                Units with recorded financial contributions cannot be deleted to preserve accounting integrity.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => setDeleteUnitTarget(null)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={handleDeleteSubmit} isLoading={isSubmitting}>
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
        description="Assign condominium ownership deed and percentage share to an eligible member"
      >
        <form onSubmit={handleAssignOwnerSubmit} className="space-y-4">
          {ownerError && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 p-2.5 rounded-lg">
              {ownerError}
            </p>
          )}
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
              {eligibleMembers.map((m) => (
                <option key={m.id} value={m.userId || m.id}>
                  {m.name || m.email} ({m.role})
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setAssignOwnerUnit(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={!selectedOwnerMemberId} isLoading={isSubmitting}>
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
        description="Assign an eligible resident occupying this unit"
      >
        <form onSubmit={handleAssignResidentSubmit} className="space-y-4">
          {residentError && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 p-2.5 rounded-lg">
              {residentError}
            </p>
          )}
          <div className="rounded-xl border border-[#E3EAE4] dark:border-[#354A3D] bg-[#F3F5F2] dark:bg-[#1D2A23] p-3 text-sm">
            <span className="text-[#78847C] dark:text-[#B1BDB4]">Monthly Rent: </span>
            <strong className="text-[#202B25] dark:text-[#F1F4F0]">
              {assignResidentUnit?.monthlyRent == null ? 'Not defined' : `TND ${assignResidentUnit.monthlyRent.toFixed(2)}/month`}
            </strong>
          </div>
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
              {eligibleMembers.map((m) => (
                <option key={m.id} value={m.userId || m.id}>
                  {m.name || m.email} ({m.role})
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setAssignResidentUnit(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={!selectedResidentMemberId} isLoading={isSubmitting}>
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
        description="Comprehensive apartment specification, active assignments, and history"
      >
        {detailsUnit && (
          <div className="space-y-4 text-sm">
            {detailsError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 p-2.5 rounded-lg">
                {detailsError}
              </p>
            )}

            <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D]">
              <div>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Floor</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                  Floor {detailsUnit.floor ?? '—'}{detailsUnit.type ? ` · ${detailsUnit.type}` : ''}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Area</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                  {detailsUnit.areaSqFt == null ? '—' : `${detailsUnit.areaSqFt} sq m`}
                </p>
              </div>
              {!isProvider && <div>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Monthly Dues</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                  {!canSeeUnitFinancials(detailsUnit) ? '—' : detailsUnit.currentMonthlyDues == null ? 'Not defined' : `TND ${detailsUnit.currentMonthlyDues.toFixed(2)}/mo${detailsUnit.currentMonthlyDuesMonth ? ` · ${detailsUnit.currentMonthlyDuesMonth}` : ''}`}
                </p>
              </div>}
              {!isProvider && <div>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Monthly Rent</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                  {!canSeeUnitFinancials(detailsUnit) ? '—' : detailsUnit.monthlyRent == null ? 'Not defined' : `TND ${detailsUnit.monthlyRent.toFixed(2)}/mo`}
                </p>
              </div>}
            </div>

            {(unitDetails?.description || detailsUnit.description) && (
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                {unitDetails?.description || detailsUnit.description}
              </p>
            )}

            {detailsLoading ? (
              <div className="flex items-center gap-2 py-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Loading assignment history…</span>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Ownerships */}
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">
                    Ownership Records
                  </p>
                  {unitDetails?.ownerships?.length ? (
                    unitDetails.ownerships.map((own) => (
                      <div key={own.id} className="flex items-center justify-between p-2.5 rounded-lg bg-black/[0.02] dark:bg-white/[0.02] border border-[#E3EAE4] dark:border-[#354A3D] text-xs">
                        <div>
                          <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                            {own.user.fullName}
                          </p>
                          <p className="text-[#78847C] dark:text-[#B1BDB4]">
                            From {own.startDate.slice(0, 10)}{own.endDate ? ` · Ended ${own.endDate.slice(0, 10)}` : ' · Active'}
                          </p>
                        </div>
                        {!own.endDate && canEditUnits && (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<UserMinus className="w-3.5 h-3.5" />}
                            onClick={() => void handleEndOwnership(detailsUnit.id, own.id)}
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                      {detailsUnit.ownerName || 'No owner assigned.'}
                    </p>
                  )}
                </div>

                {/* Residencies */}
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">
                    Residency Records
                  </p>
                  {unitDetails?.residencies?.length ? (
                    unitDetails.residencies.map((res) => (
                      <div key={res.id} className="flex items-center justify-between p-2.5 rounded-lg bg-black/[0.02] dark:bg-white/[0.02] border border-[#E3EAE4] dark:border-[#354A3D] text-xs">
                        <div>
                          <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                            {res.user.fullName}{res.isPrimary ? ' (Primary)' : ''}
                          </p>
                          <p className="text-[#78847C] dark:text-[#B1BDB4]">
                            From {res.startDate.slice(0, 10)}{res.endDate ? ` · Ended ${res.endDate.slice(0, 10)}` : ' · Active'}
                          </p>
                        </div>
                        {!res.endDate && canEditUnits && (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<UserMinus className="w-3.5 h-3.5" />}
                            onClick={() => void handleEndResidency(detailsUnit.id, res.id)}
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                      {detailsUnit.residentName || 'No resident assigned.'}
                    </p>
                  )}
                </div>
              </div>
            )}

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
