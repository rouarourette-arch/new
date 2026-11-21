import React, { useState } from 'react';
import {
  UserCheck,
  Plus,
  CheckCircle2,
  Clock,
  Key,
  Calendar,
  Mail,
  Home,
  ShieldCheck,
  FileCheck,
  User,
  Trash2,
  Edit2,
  Users,
  CheckSquare,
  LogOut,
  LogIn,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { GuestEntry, RoommateOnboardingItem } from '../../types';

export const LivingGuestsPage: React.FC = () => {
  const {
    onboardingItems,
    addOnboardingItem,
    toggleOnboardingStatus,
    deleteOnboardingItem,
    guests,
    addGuest,
    updateGuest,
    deleteGuest,
    activeWorkspace,
    currentUser,
  } = useData();

  const [activeTab, setActiveTab] = useState<'GUESTS' | 'ONBOARDING'>('GUESTS');

  // Guest State
  const [isGuestModalOpen, setIsGuestModalOpen] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [arrivalDate, setArrivalDate] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [guestNotes, setGuestNotes] = useState('');

  // Onboarding State
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState(false);
  const [roommateName, setRoommateName] = useState('');
  const [email, setEmail] = useState('');
  const [roomOrUnit, setRoomOrUnit] = useState('Bedroom B');
  const [moveInDate, setMoveInDate] = useState('');
  const [assignedKeys, setAssignedKeys] = useState('Front Door & Mailbox');
  const [onboardingNotes, setOnboardingNotes] = useState('');

  // ---------------- Handlers ----------------
  const handleRegisterGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName || !arrivalDate || !departureDate) return;

    await addGuest?.({
      guestName,
      arrivalDate,
      departureDate,
      notes: guestNotes,
      status: 'EXPECTED',
    });

    setIsGuestModalOpen(false);
    setGuestName('');
    setArrivalDate('');
    setDepartureDate('');
    setGuestNotes('');
  };

  const handleUpdateGuestStatus = async (guestId: string, newStatus: string) => {
    await updateGuest?.(guestId, { status: newStatus });
  };

  const handleDeleteGuest = async (guestId: string) => {
    if (window.confirm('Delete this guest record?')) {
      await deleteGuest?.(guestId);
    }
  };

  const handleAddOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roommateName || !email) return;

    await addOnboardingItem({
      roommateName,
      email,
      roomOrUnit,
      moveInDate,
      assignedKeys,
      welcomeGuideAcknowledged: true,
      notes: onboardingNotes,
    });

    setIsOnboardingModalOpen(false);
    setRoommateName('');
    setEmail('');
    setOnboardingNotes('');
  };

  const handleDeleteOnboarding = async (id: string) => {
    if (window.confirm('Remove this onboarding record?')) {
      await deleteOnboardingItem?.(id);
    }
  };

  // Onboarding stats
  const totalOnboarded = onboardingItems.filter((i) => i.checklistStatus === 'COMPLETED').length;
  const progressPct = onboardingItems.length > 0 ? Math.round((totalOnboarded / onboardingItems.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Guest Registry & Roommate Onboarding
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Coordinate visitor arrivals, room occupancy, key assignments, and orientation progress in {activeWorkspace.name}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {activeTab === 'GUESTS' ? (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => setIsGuestModalOpen(true)}
            >
              Register Guest
            </Button>
          ) : (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => setIsOnboardingModalOpen(true)}
            >
              Onboard Roommate
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[#E3EAE4] dark:border-[#354A3D] gap-6">
        <button
          onClick={() => setActiveTab('GUESTS')}
          className={`pb-3 text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 ${
            activeTab === 'GUESTS'
              ? 'border-[#234B3A] text-[#234B3A] dark:border-[#8FAF9A] dark:text-[#8FAF9A]'
              : 'border-transparent text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25]'
          }`}
        >
          <User className="w-4 h-4" />
          Guest Registry ({guests.length})
        </button>
        <button
          onClick={() => setActiveTab('ONBOARDING')}
          className={`pb-3 text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 ${
            activeTab === 'ONBOARDING'
              ? 'border-[#234B3A] text-[#234B3A] dark:border-[#8FAF9A] dark:text-[#8FAF9A]'
              : 'border-transparent text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25]'
          }`}
        >
          <CheckSquare className="w-4 h-4" />
          Onboarding Checklist ({onboardingItems.length})
        </button>
      </div>

      {/* ================= TAB 1: GUEST REGISTRY ================= */}
      {activeTab === 'GUESTS' && (
        <div className="space-y-4">
          {guests.length === 0 ? (
            <Card className="text-center py-12 space-y-3">
              <Users className="w-10 h-10 mx-auto text-[#78847C] dark:text-[#B1BDB4] opacity-50" />
              <h3 className="text-base font-semibold text-[#202B25] dark:text-[#F1F4F0]">No guest visits registered</h3>
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] max-w-sm mx-auto">
                Log visiting friends and family members so roommates know expected arrival and departure dates.
              </p>
              <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => setIsGuestModalOpen(true)}>
                Register First Guest
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {guests.map((g) => {
                const isCheckedIn = g.status === 'CHECKED_IN';
                return (
                  <Card key={g.id} className="flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                            {g.guestName}
                          </h3>
                          <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                            Host: <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{g.host?.fullName || currentUser?.name || 'Roommate'}</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={isCheckedIn ? 'success' : g.status === 'EXPECTED' ? 'primary' : 'neutral'}
                            size="sm"
                            dot
                          >
                            {g.status}
                          </Badge>
                          <button
                            onClick={() => handleDeleteGuest(g.id)}
                            className="p-1 rounded text-rose-500 hover:text-rose-700"
                            title="Delete guest visit"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] space-y-1.5 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                        <div className="flex items-center justify-between">
                          <span>Arrival:</span>
                          <span className="font-medium text-[#202B25] dark:text-[#F1F4F0]">
                            {new Date(g.arrivalDate).toLocaleDateString()}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Departure:</span>
                          <span className="font-medium text-[#202B25] dark:text-[#F1F4F0]">
                            {new Date(g.departureDate).toLocaleDateString()}
                          </span>
                        </div>
                      </div>

                      {g.notes && (
                        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                          <strong>Visit Note:</strong> {g.notes}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                        Status actions:
                      </span>
                      <div className="flex items-center gap-1.5">
                        {g.status === 'EXPECTED' && (
                          <Button
                            variant="primary"
                            size="sm"
                            icon={<LogIn className="w-3.5 h-3.5" />}
                            onClick={() => handleUpdateGuestStatus(g.id, 'CHECKED_IN')}
                          >
                            Check In
                          </Button>
                        )}
                        {g.status === 'CHECKED_IN' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<LogOut className="w-3.5 h-3.5" />}
                            onClick={() => handleUpdateGuestStatus(g.id, 'CHECKED_OUT')}
                          >
                            Check Out
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: ONBOARDING CHECKLIST ================= */}
      {activeTab === 'ONBOARDING' && (
        <div className="space-y-4">
          {/* Progress Bar Card */}
          <Card className="p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">Household Onboarding Progress</h3>
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                {totalOnboarded} of {onboardingItems.length} room orientations completed ({progressPct}%)
              </p>
            </div>
            <div className="w-full sm:w-48 bg-[#E3EAE4] dark:bg-[#354A3D] rounded-full h-2.5 overflow-hidden">
              <div
                className="bg-[#234B3A] dark:bg-[#8FAF9A] h-2.5 rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </Card>

          {onboardingItems.length === 0 ? (
            <Card className="text-center py-12 space-y-3">
              <CheckSquare className="w-10 h-10 mx-auto text-[#78847C] dark:text-[#B1BDB4] opacity-50" />
              <h3 className="text-base font-semibold text-[#202B25] dark:text-[#F1F4F0]">No onboarding checklists</h3>
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] max-w-sm mx-auto">
                Track incoming roommate move-ins, room handover, key receipts, and house orientations.
              </p>
              <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => setIsOnboardingModalOpen(true)}>
                Onboard Roommate
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {onboardingItems.map((item) => (
                <Card key={item.id} className="flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                          {item.roommateName}
                        </h3>
                        <p className="text-xs text-[#234B3A] dark:text-[#8FAF9A] font-semibold mt-0.5">
                          {item.roomOrUnit}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleOnboardingStatus?.(item.id)}
                          title="Click to toggle onboarding status"
                          className="transition-transform active:scale-95"
                        >
                          <Badge
                            variant={item.checklistStatus === 'COMPLETED' ? 'success' : 'warning'}
                            size="sm"
                            dot
                          >
                            {item.checklistStatus === 'COMPLETED' ? 'Onboarded ✓' : 'In Progress (Click to Complete)'}
                          </Badge>
                        </button>
                        <button
                          onClick={() => handleDeleteOnboarding(item.id)}
                          className="p-1 rounded text-rose-500 hover:text-rose-700"
                          title="Delete onboarding item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] space-y-1.5 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                      <div className="flex items-center justify-between">
                        <span>Contact:</span>
                        <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                          {item.email}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Move-In Date:</span>
                        <span className="font-medium text-[#202B25] dark:text-[#F1F4F0]">
                          {item.moveInDate || 'Scheduled'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Assigned Keys:</span>
                        <span className="font-medium text-[#202B25] dark:text-[#F1F4F0]">
                          {item.assignedKeys}
                        </span>
                      </div>
                    </div>

                    {item.notes && (
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                        <strong>Orientation Note:</strong> {item.notes}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between text-xs text-[#78847C] dark:text-[#B1BDB4]">
                    <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                      <FileCheck className="w-3.5 h-3.5" />
                      Welcome Guide Acknowledged
                    </span>
                    <span>Resident Record</span>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Register Guest Modal */}
      <Modal
        isOpen={isGuestModalOpen}
        onClose={() => setIsGuestModalOpen(false)}
        title="Register Guest Visit"
        description="Notify household members about visiting guests"
      >
        <form onSubmit={handleRegisterGuest} className="space-y-4">
          <Input
            label="Guest Full Name"
            placeholder="e.g. Sarah Connor"
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Arrival Date"
              type="date"
              value={arrivalDate}
              onChange={(e) => setArrivalDate(e.target.value)}
              required
            />
            <Input
              label="Departure Date"
              type="date"
              value={departureDate}
              onChange={(e) => setDepartureDate(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase tracking-wider mb-1.5">
              Visit Purpose / Roommate Notes
            </label>
            <textarea
              className="w-full rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] text-sm p-3 outline-none focus:ring-2 focus:ring-[#234B3A]"
              rows={2}
              placeholder="e.g. Staying in Bedroom B, visiting for university interview"
              value={guestNotes}
              onChange={(e) => setGuestNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsGuestModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Register Guest
            </Button>
          </div>
        </form>
      </Modal>

      {/* Onboarding Modal */}
      <Modal
        isOpen={isOnboardingModalOpen}
        onClose={() => setIsOnboardingModalOpen(false)}
        title="Onboard New Roommate"
        description="Set up new roommate profile and key handover checklist"
      >
        <form onSubmit={handleAddOnboarding} className="space-y-4">
          <Input
            label="Roommate Full Name"
            placeholder="e.g. Alex Morgan"
            value={roommateName}
            onChange={(e) => setRoommateName(e.target.value)}
            required
          />

          <Input
            label="Email Address"
            type="email"
            placeholder="alex.morgan@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Room / Assigned Unit"
              value={roomOrUnit}
              onChange={(e) => setRoomOrUnit(e.target.value)}
              required
            />
            <Input
              label="Expected Move-In Date"
              type="date"
              value={moveInDate}
              onChange={(e) => setMoveInDate(e.target.value)}
            />
          </div>

          <Input
            label="Assigned Physical Keys"
            placeholder="Front door key #2, Mailbox key #4B"
            value={assignedKeys}
            onChange={(e) => setAssignedKeys(e.target.value)}
          />

          <div>
            <label className="block text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase tracking-wider mb-1.5">
              Orientation Notes
            </label>
            <textarea
              className="w-full rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] text-sm p-3 outline-none focus:ring-2 focus:ring-[#234B3A]"
              rows={2}
              placeholder="e.g. WiFi pass provided, trash day schedule explained"
              value={onboardingNotes}
              onChange={(e) => setOnboardingNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsOnboardingModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Complete Onboarding Setup
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
