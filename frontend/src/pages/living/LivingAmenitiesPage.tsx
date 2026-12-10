import React, { useState } from 'react';
import {
  Layers,
  Clock,
  ShieldCheck,
  CheckCircle2,
  Users,
  Sparkles,
  Info,
  Calendar,
  Plus,
  AlertTriangle,
  ClipboardCheck,
  CalendarDays,
  X,
  Trash2,
  Edit2,
  Check,
  Ban,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { SharedFacility, FacilityReservation } from '../../types';

export const LivingAmenitiesPage: React.FC = () => {
  const {
    activeWorkspace,
    facilities,
    reservations,
    addFacility,
    updateFacility,
    deleteFacility,
    recordInspection,
    reportFacilityIssue,
    createReservation,
    cancelReservation,
    currentUser,
  } = useData();

  const isOwner = activeWorkspace.role === 'WORKSPACE_OWNER';
  const canUseFacilities = isOwner || activeWorkspace.role === 'ROOMMATE';
  const reservableFacilities = facilities.filter((facility) => facility.isActive !== false && (facility.status || 'AVAILABLE').toUpperCase() === 'AVAILABLE');

  const [activeTab, setActiveTab] = useState<'FACILITIES' | 'RESERVATIONS'>('FACILITIES');

  // Facility Modals
  const [isFacilityModalOpen, setIsFacilityModalOpen] = useState(false);
  const [editingFacility, setEditingFacility] = useState<SharedFacility | null>(null);
  const [facName, setFacName] = useState('');
  const [facLocation, setFacLocation] = useState('');
  const [facHours, setFacHours] = useState('07:00 – 23:00');
  const [facEquipment, setFacEquipment] = useState('');
  const [facGuidelines, setFacGuidelines] = useState('');

  // Inspection Modal
  const [isInspectionModalOpen, setIsInspectionModalOpen] = useState(false);
  const [selectedFacilityForInspection, setSelectedFacilityForInspection] = useState<string>('');
  const [inspectionStatus, setInspectionStatus] = useState<string>('PASSED');
  const [inspectionNotes, setInspectionNotes] = useState<string>('');

  // Issue Modal
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [selectedFacilityForIssue, setSelectedFacilityForIssue] = useState<string>('');
  const [issueTitle, setIssueTitle] = useState<string>('');
  const [issueDescription, setIssueDescription] = useState<string>('');

  // Reservation Modal
  const [isReservationModalOpen, setIsReservationModalOpen] = useState(false);
  const [resFacilityId, setResFacilityId] = useState<string>('');
  const [resTitle, setResTitle] = useState<string>('');
  const [resStartTime, setResStartTime] = useState<string>('');
  const [resEndTime, setResEndTime] = useState<string>('');
  const [resNotes, setResNotes] = useState<string>('');
  const [reservationError, setReservationError] = useState<string | null>(null);

  // ---------------- Handlers ----------------
  const handleOpenAddFacility = () => {
    setEditingFacility(null);
    setFacName('');
    setFacLocation('');
    setFacHours('07:00 – 23:00');
    setFacEquipment('');
    setFacGuidelines('');
    setIsFacilityModalOpen(true);
  };

  const handleOpenEditFacility = (fac: SharedFacility) => {
    setEditingFacility(fac);
    setFacName(fac.name);
    setFacLocation(fac.location);
    setFacHours(fac.hours);
    setFacEquipment(fac.equipment);
    setFacGuidelines(fac.guidelines);
    setIsFacilityModalOpen(true);
  };

  const handleSaveFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!facName || !facLocation) return;

    if (editingFacility) {
      await updateFacility?.(editingFacility.id, {
        name: facName,
        location: facLocation,
        hours: facHours,
        equipment: facEquipment,
        guidelines: facGuidelines,
      });
    } else {
      await addFacility?.({
        name: facName,
        location: facLocation,
        hours: facHours,
        equipment: facEquipment,
        guidelines: facGuidelines,
      });
    }
    setIsFacilityModalOpen(false);
  };

  const handleDeleteFacility = async (id: string) => {
    if (window.confirm('Delete this facility?')) {
      await deleteFacility?.(id);
    }
  };

  const handleRecordInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFacilityForInspection) return;

    await recordInspection?.(selectedFacilityForInspection, {
      status: inspectionStatus,
      notes: inspectionNotes,
    });

    setIsInspectionModalOpen(false);
    setInspectionNotes('');
  };

  const handleReportIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFacilityForIssue || !issueTitle) return;

    await reportFacilityIssue?.(selectedFacilityForIssue, {
      title: issueTitle,
      description: issueDescription,
    });

    setIsIssueModalOpen(false);
    setIssueTitle('');
    setIssueDescription('');
  };

  const handleCreateReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    setReservationError(null);
    if (!resFacilityId || !resTitle || !resStartTime || !resEndTime) return;

    try {
      await createReservation?.(resFacilityId, {
        title: resTitle,
        startTime: resStartTime,
        endTime: resEndTime,
        notes: resNotes,
      });
      setIsReservationModalOpen(false);
      setResTitle('');
      setResStartTime('');
      setResEndTime('');
      setResNotes('');
    } catch (err: any) {
      setReservationError(err?.message || 'Time slot conflicts with another reservation.');
    }
  };

  const handleCancelReservation = async (facilityId: string, resId: string) => {
    if (window.confirm('Cancel this reservation?')) {
      await cancelReservation?.(facilityId, resId);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Shared Facilities & Amenities Booking
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Operational hours, equipment inspections, and time slot reservations for common spaces in {activeWorkspace.name}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {activeTab === 'FACILITIES' && isOwner ? (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={handleOpenAddFacility}
            >
              Add Shared Facility
            </Button>
          ) : activeTab === 'RESERVATIONS' && canUseFacilities && reservableFacilities.length > 0 ? (
            <Button
              variant="primary"
              icon={<CalendarDays className="w-4 h-4" />}
              onClick={() => {
                setReservationError(null);
                setResFacilityId(reservableFacilities[0]?.id || '');
                setIsReservationModalOpen(true);
              }}
            >
              Book Time Slot
            </Button>
          ) : null}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[#E3EAE4] dark:border-[#354A3D] gap-6">
        <button
          onClick={() => setActiveTab('FACILITIES')}
          className={`pb-3 text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 ${
            activeTab === 'FACILITIES'
              ? 'border-[#234B3A] text-[#234B3A] dark:border-[#8FAF9A] dark:text-[#8FAF9A]'
              : 'border-transparent text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25]'
          }`}
        >
          <Layers className="w-4 h-4" />
          Facilities & Inspections ({facilities.length})
        </button>
        <button
          onClick={() => setActiveTab('RESERVATIONS')}
          className={`pb-3 text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 ${
            activeTab === 'RESERVATIONS'
              ? 'border-[#234B3A] text-[#234B3A] dark:border-[#8FAF9A] dark:text-[#8FAF9A]'
              : 'border-transparent text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25]'
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          Reservations & Bookings ({reservations.length})
        </button>
      </div>

      {/* ================= TAB 1: FACILITIES ================= */}
      {activeTab === 'FACILITIES' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {facilities.map((fac) => (
              <Card key={fac.id} className="flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                        {fac.name}
                      </h3>
                      <p className="text-xs text-[#234B3A] dark:text-[#8FAF9A] font-semibold mt-0.5">
                        {fac.location}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="success" size="sm" dot>
                        {fac.status}
                      </Badge>
                      {isOwner && <button
                        onClick={() => handleOpenEditFacility(fac)}
                        className="p-1 rounded text-[#78847C] hover:text-[#202B25]"
                        title="Edit facility"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>}
                      {isOwner && <button
                        onClick={() => handleDeleteFacility(fac.id)}
                        className="p-1 rounded text-rose-500 hover:text-rose-700"
                        title="Delete facility"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 text-[#78847C] dark:text-[#B1BDB4]">
                      <Clock className="w-3.5 h-3.5 text-[#234B3A] dark:text-[#8FAF9A]" />
                      <span>Hours: <strong className="text-[#202B25] dark:text-[#F1F4F0]">{fac.hours}</strong></span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[#78847C] dark:text-[#B1BDB4]">
                      <Sparkles className="w-3.5 h-3.5 text-[#D9A66F]" />
                      <span>Equipment: <span className="text-[#202B25] dark:text-[#F1F4F0] font-medium">{fac.equipment}</span></span>
                    </div>
                  </div>

                  <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] leading-relaxed">
                    <strong>House Etiquette:</strong> {fac.guidelines}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between text-xs text-[#78847C] dark:text-[#B1BDB4]">
                  <div className="flex items-center gap-2">
                    {canUseFacilities && <button
                      onClick={() => {
                        setSelectedFacilityForInspection(fac.id);
                        setIsInspectionModalOpen(true);
                      }}
                      className="text-xs font-medium text-[#234B3A] dark:text-[#8FAF9A] hover:underline flex items-center gap-1"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      Log Inspection
                    </button>}
                    <span className="text-[#E3EAE4] dark:text-[#354A3D]">|</span>
                    {canUseFacilities && <button
                      onClick={() => {
                        setSelectedFacilityForIssue(fac.id);
                        setIsIssueModalOpen(true);
                      }}
                      className="text-xs font-medium text-amber-600 hover:underline flex items-center gap-1"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Report Problem
                    </button>}
                  </div>
                  {canUseFacilities && fac.isActive !== false && (fac.status || 'AVAILABLE').toUpperCase() === 'AVAILABLE' && <Button
                    variant="ghost"
                    size="sm"
                    icon={<CalendarDays className="w-3.5 h-3.5" />}
                    onClick={() => {
                      setResFacilityId(fac.id);
                      setReservationError(null);
                      setIsReservationModalOpen(true);
                    }}
                  >
                    Reserve
                  </Button>}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* ================= TAB 2: RESERVATIONS ================= */}
      {activeTab === 'RESERVATIONS' && (
        <div className="space-y-4">
          {reservations.length === 0 ? (
            <Card className="text-center py-12 space-y-3">
              <CalendarDays className="w-10 h-10 mx-auto text-[#78847C] dark:text-[#B1BDB4] opacity-50" />
              <h3 className="text-base font-semibold text-[#202B25] dark:text-[#F1F4F0]">No reservations yet</h3>
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] max-w-sm mx-auto">
                Reserve shared spaces such as the kitchen for group dinner prep or laundry slots to avoid roommate overlap.
              </p>
              {canUseFacilities && reservableFacilities.length > 0 && <Button
                variant="primary"
                size="sm"
                icon={<CalendarDays className="w-4 h-4" />}
                onClick={() => {
                  setReservationError(null);
                  setResFacilityId(reservableFacilities[0]?.id || '');
                  setIsReservationModalOpen(true);
                }}
              >
                Book First Time Slot
              </Button>}
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {reservations.map((res) => {
                const isConfirmed = res.status === 'CONFIRMED';
                return (
                  <Card key={res.id} className="flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                            {res.title}
                          </h3>
                          <p className="text-xs text-[#234B3A] dark:text-[#8FAF9A] font-semibold mt-0.5">
                            {res.facility?.name || 'Facility not provided'} ({res.facility?.location || 'Location not provided'})
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={isConfirmed ? 'success' : 'neutral'} size="sm" dot>
                            {res.status}
                          </Badge>
                          {isConfirmed && (isOwner || res.reserver?.id === currentUser?.id) && (
                            <button
                              onClick={() => handleCancelReservation(res.facilityId, res.id)}
                              className="p-1 rounded text-rose-500 hover:text-rose-700"
                              title="Cancel reservation"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] space-y-1.5 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                        <div className="flex items-center justify-between">
                          <span>Reserved by:</span>
                          <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                            {res.reserver?.fullName || currentUser?.name || 'Name not provided'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Start Time:</span>
                          <span className="font-medium text-[#202B25] dark:text-[#F1F4F0]">
                            {new Date(res.startTime).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>End Time:</span>
                          <span className="font-medium text-[#202B25] dark:text-[#F1F4F0]">
                            {new Date(res.endTime).toLocaleString()}
                          </span>
                        </div>
                      </div>

                      {res.notes && (
                        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                          <strong>Booking Notes:</strong> {res.notes}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between text-xs text-[#78847C] dark:text-[#B1BDB4]">
                      <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Time slot reserved
                      </span>
                      <span>PostgreSQL Confirmed</span>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Facility Modal */}
      <Modal
        isOpen={isFacilityModalOpen}
        onClose={() => setIsFacilityModalOpen(false)}
        title={editingFacility ? 'Edit Shared Facility' : 'Add Shared Facility'}
        description="Configure household common spaces, amenities, and usage rules"
      >
        <form onSubmit={handleSaveFacility} className="space-y-4">
          <Input
            label="Facility Name"
            placeholder="e.g. Shared Kitchen & Dining"
            value={facName}
            onChange={(e) => setFacName(e.target.value)}
            required
          />

          <Input
            label="Location"
            placeholder="e.g. Ground Floor, East Wing"
            value={facLocation}
            onChange={(e) => setFacLocation(e.target.value)}
            required
          />

          <Input
            label="Operating Hours"
            placeholder="e.g. 07:00 – 23:00"
            value={facHours}
            onChange={(e) => setFacHours(e.target.value)}
          />

          <Input
            label="Equipment / Appliances"
            placeholder="e.g. Dual Induction Cooktop, Bosch Dishwasher, Oven"
            value={facEquipment}
            onChange={(e) => setFacEquipment(e.target.value)}
          />

          <div>
            <label className="block text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase tracking-wider mb-1.5">
              Etiquette & Guidelines
            </label>
            <textarea
              className="w-full rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] text-sm p-3 outline-none focus:ring-2 focus:ring-[#234B3A]"
              rows={2}
              placeholder="e.g. Load dishwasher after cooking, wipe counters immediately..."
              value={facGuidelines}
              onChange={(e) => setFacGuidelines(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsFacilityModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              {editingFacility ? 'Save Changes' : 'Create Facility'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Book Reservation Modal */}
      <Modal
        isOpen={isReservationModalOpen}
        onClose={() => setIsReservationModalOpen(false)}
        title="Reserve Facility Time Slot"
        description="Book dedicated time to avoid roommate overlap"
      >
        <form onSubmit={handleCreateReservation} className="space-y-4">
          {reservationError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {reservationError}
            </div>
          )}

          <Select
            label="Select Facility"
            value={resFacilityId}
            onChange={(e) => setResFacilityId(e.target.value)}
            required
          >
            {reservableFacilities.map((fac) => (
              <option key={fac.id} value={fac.id}>
                {fac.name} ({fac.location})
              </option>
            ))}
          </Select>

          <Input
            label="Reservation Purpose / Title"
            placeholder="e.g. Meal Prep for the Week"
            value={resTitle}
            onChange={(e) => setResTitle(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Start Time"
              type="datetime-local"
              value={resStartTime}
              onChange={(e) => setResStartTime(e.target.value)}
              required
            />
            <Input
              label="End Time"
              type="datetime-local"
              value={resEndTime}
              onChange={(e) => setResEndTime(e.target.value)}
              required
            />
          </div>

          <Input
            label="Optional Note for Roommates"
            placeholder="e.g. Using the oven from 18:30 to 19:30"
            value={resNotes}
            onChange={(e) => setResNotes(e.target.value)}
          />

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsReservationModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Confirm Reservation
            </Button>
          </div>
        </form>
      </Modal>

      {/* Log Inspection Modal */}
      <Modal
        isOpen={isInspectionModalOpen}
        onClose={() => setIsInspectionModalOpen(false)}
        title="Log Equipment / Sanitation Inspection"
        description="Record equipment condition or cleaning check"
      >
        <form onSubmit={handleRecordInspection} className="space-y-4">
          <Select
            label="Inspection Status"
            value={inspectionStatus}
            onChange={(e) => setInspectionStatus(e.target.value)}
          >
            <option value="PASSED">Passed / Fully Clean & Functional</option>
            <option value="ATTENTION_NEEDED">Attention Needed / Minor Wear</option>
            <option value="FAILED">Failed / Defective Equipment</option>
          </Select>

          <div>
            <label className="block text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase tracking-wider mb-1.5">
              Inspection Findings & Notes
            </label>
            <textarea
              className="w-full rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] text-sm p-3 outline-none focus:ring-2 focus:ring-[#234B3A]"
              rows={2}
              placeholder="e.g. Deep cleaned grease filters, checked refrigerator temperature"
              value={inspectionNotes}
              onChange={(e) => setInspectionNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsInspectionModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Record Inspection
            </Button>
          </div>
        </form>
      </Modal>

      {/* Report Problem Modal */}
      <Modal
        isOpen={isIssueModalOpen}
        onClose={() => setIsIssueModalOpen(false)}
        title="Report Facility Problem"
        description="Notify roommates about appliance defects or maintenance needs"
      >
        <form onSubmit={handleReportIssue} className="space-y-4">
          <Input
            label="Problem Summary"
            placeholder="e.g. Dishwasher drain pump humming"
            value={issueTitle}
            onChange={(e) => setIssueTitle(e.target.value)}
            required
          />

          <div>
            <label className="block text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase tracking-wider mb-1.5">
              Detailed Description
            </label>
            <textarea
              className="w-full rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] text-sm p-3 outline-none focus:ring-2 focus:ring-[#234B3A]"
              rows={3}
              placeholder="Describe what occurred, any error codes visible..."
              value={issueDescription}
              onChange={(e) => setIssueDescription(e.target.value)}
              required
            />
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsIssueModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Submit Report
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const LivingFacilitiesPage = LivingAmenitiesPage;
