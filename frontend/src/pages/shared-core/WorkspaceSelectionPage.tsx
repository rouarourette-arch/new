import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Layers,
  Plus,
  Home,
  Building2,
  Users,
  CheckCircle2,
  MapPin,
  Sparkles,
  ArrowRight,
  Shield,
  Edit2,
  Trash2,
  Eye,
  AlertTriangle,
  Info,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { Workspace, WorkspaceType } from '../../types';
import { getWorkspaceDashboardPath } from '../../services/workspaceCreationFlow';

export const WorkspaceSelectionPage: React.FC = () => {
  const {
    currentUser,
    workspaces,
    activeWorkspace,
    switchWorkspace,
    createWorkspace,
    updateWorkspace,
    deleteWorkspace,
  } = useData();
  const navigate = useNavigate();
  const [switchingWorkspaceId, setSwitchingWorkspaceId] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);

  const openWorkspace = async (workspace: Workspace) => {
    if (switchingWorkspaceId) return;
    setSwitchError(null);
    if (workspace.id !== activeWorkspace?.id) {
      setSwitchingWorkspaceId(workspace.id);
      try {
        await switchWorkspace(workspace.id);
      } catch {
        setSwitchError(`Nestora could not confirm access to ${workspace.name}. Refresh your workspace access and try again.`);
        setSwitchingWorkspaceId(null);
        return;
      }
      setSwitchingWorkspaceId(null);
    }
    navigate(getWorkspaceDashboardPath(workspace), { replace: true });
  };

  // Create Workspace State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<WorkspaceType>('LIVING');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [numberOfFloors, setNumberOfFloors] = useState('');
  const [createDescription, setCreateDescription] = useState('');

  // Edit Workspace State
  const [editWs, setEditWs] = useState<Workspace | null>(null);
  const [editName, setEditName] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editFloors, setEditFloors] = useState<number>(1);
  const [editDescription, setEditDescription] = useState('');
  const [editIsDiscoverable, setEditIsDiscoverable] = useState(false);
  const [editAllowJoinRequests, setEditAllowJoinRequests] = useState(false);
  const [editAllowProviderAssignments, setEditAllowProviderAssignments] = useState(false);

  // Delete Workspace State
  const [deleteWs, setDeleteWs] = useState<Workspace | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  // Details Workspace State
  const [detailsWs, setDetailsWs] = useState<Workspace | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || (type === 'BUILDING' && (!address.trim() || !city.trim() || !Number.isInteger(Number(numberOfFloors)) || Number(numberOfFloors) < 1))) return;
    await createWorkspace({
      name: name.trim(),
      type,
      description: createDescription.trim(),
      ...(type === 'BUILDING' ? { address: address.trim(), city: city.trim(), numberOfFloors: Number(numberOfFloors) } : {}),
    });
    setIsModalOpen(false);
    setName('');
    setCreateDescription('');
    setAddress('');
    setCity('');
    setNumberOfFloors('');
  };

  const openEditModal = (ws: Workspace) => {
    setEditWs(ws);
    setEditName(ws.name);
    setEditAddress(ws.address || '');
    setEditCity(ws.city || '');
    setEditFloors(ws.numberOfFloors || (ws.type === 'BUILDING' ? 4 : 1));
    setEditDescription(ws.description || '');
    setEditIsDiscoverable(ws.isDiscoverable === true);
    setEditAllowJoinRequests(ws.allowJoinRequests === true);
    setEditAllowProviderAssignments(ws.allowProviderAssignments === true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editWs || !editName) return;
    await updateWorkspace(editWs.id, {
      name: editName,
      address: editAddress,
      city: editCity,
      numberOfFloors: editFloors,
      description: editDescription,
      isDiscoverable: editIsDiscoverable,
      allowJoinRequests: editIsDiscoverable && editAllowJoinRequests,
      allowProviderAssignments: editIsDiscoverable && editAllowProviderAssignments,
    });
    setEditWs(null);
  };

  const handleDeleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteWs) return;
    if (deleteConfirmText.trim().toLowerCase() !== deleteWs.name.trim().toLowerCase()) return;
    setIsDeleting(true);
    try {
      await deleteWorkspace(deleteWs.id);
      setDeleteWs(null);
      setDeleteConfirmText('');
    } finally {
      setIsDeleting(false);
    }
  };

  const canEditWorkspace = (ws: Workspace) =>
    (ws.type !== 'LIVING' && currentUser?.isPlatformAdmin === true) ||
    (ws.role !== 'PROVIDER' && ws.permissions?.includes('workspace:edit') === true);
  const canArchiveWorkspace = (ws: Workspace) => currentUser?.isPlatformAdmin === true || ws.permissions?.includes('workspace:archive') === true;
  const canCreateWorkspace = currentUser?.isPlatformAdmin === true || currentUser?.onboardingJourney === 'OWNER' || workspaces.some((ws) => String(ws.role) === 'OWNER' || ws.role === 'WORKSPACE_OWNER' || ws.permissions?.includes('workspace:create') === true);

  return (
    <div className="space-y-6">
      {/* Page Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Workspace Selection & Fleet Hub
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Switch between your co-living residences, multi-family buildings, and property portfolios
          </p>
        </div>
        {canCreateWorkspace && <Button
          variant="primary"
          icon={<Plus className="w-4 h-4" />}
          onClick={() => setIsModalOpen(true)}
        >
          Create Workspace
        </Button>}
      </div>
      {switchError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">{switchError}</p>}

      {/* Grid of Workspaces */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {workspaces.length === 0 ? <Card className="space-y-4 md:col-span-2 lg:col-span-3"><div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7EFE8] text-[#234B3A] dark:bg-[#354A3D] dark:text-[#8FAF9A]"><Layers className="h-6 w-6" aria-hidden="true" /></div><div><h2 className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">No active workspace memberships</h2><p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">Nestora has not returned an active workspace membership for this account.</p></div><div className="flex flex-wrap gap-2">{canCreateWorkspace && <Button onClick={() => setIsModalOpen(true)} icon={<Plus className="h-4 w-4" />}>Create a Workspace</Button>}{currentUser?.onboardingJourney === 'LIVING_MEMBER' && <Button variant="outline" onClick={() => navigate('/app/living/discovery')}>Discover Living workspaces</Button>}{currentUser?.onboardingJourney === 'BUILDINGS_MEMBER' && <Button variant="outline" onClick={() => navigate('/app/buildings/discovery')}>Discover Buildings workspaces</Button>}</div></Card> : workspaces.map((ws) => {
          const isActive = ws.id === activeWorkspace?.id;
          const userCanEdit = canEditWorkspace(ws);
          const userCanArchive = canArchiveWorkspace(ws);

          return (
            <Card
              key={ws.id}
              className={`flex flex-col justify-between transition-all duration-200 ${
                isActive
                  ? 'ring-2 ring-[#234B3A] dark:ring-[#8FAF9A] bg-white dark:bg-[#26372E]'
                  : 'hover:shadow-md'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-[#E7EFE8] dark:bg-[#354A3D] text-2xl flex items-center justify-center shadow-sm">
                    {ws.type === 'LIVING' ? <Home className="h-6 w-6 text-[#234B3A] dark:text-[#8FAF9A]" aria-hidden="true" /> : <Building2 className="h-6 w-6 text-[#234B3A] dark:text-[#8FAF9A]" aria-hidden="true" />}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {isActive ? (
                      <Badge variant="success" dot size="sm">
                        Active Workspace
                      </Badge>
                    ) : ws.plan ? (
                      <Badge variant="neutral" size="sm">
                        {ws.plan}
                      </Badge>
                    ) : null}
                    <span className="text-[11px] font-semibold text-[#78847C] dark:text-[#B1BDB4]">
                      {ws.role.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>

                <div>
                  <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                    {ws.name}
                  </h3>
                  <div className="flex items-center gap-1.5 text-xs text-[#78847C] dark:text-[#B1BDB4] mt-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{ws.address || 'Address not provided by workspace'}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between text-xs text-[#78847C] dark:text-[#B1BDB4]">
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    {typeof ws.membersCount === 'number' && <span>{ws.membersCount} Members</span>}
                  </div>
                  {ws.unitsCount !== undefined && (
                    <div className="flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" />
                      <span>{ws.unitsCount} Units</span>
                    </div>
                  )}
                  {ws.activeSince && <span>Since {ws.activeSince}</span>}
                </div>
              </div>

              {/* Action buttons */}
              <div className="pt-4 mt-4 border-t border-[#E3EAE4] dark:border-[#354A3D] space-y-2">
                <div className="flex items-center gap-2">
                  {isActive ? (
                    <Button
                      variant="secondary"
                      className="flex-1"
                      onClick={() => void openWorkspace(ws)}
                      icon={<ArrowRight className="w-4 h-4" />}
                      iconPosition="right"
                    >
                      Open Dashboard
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      className="flex-1"
                      disabled={Boolean(switchingWorkspaceId)}
                      isLoading={switchingWorkspaceId === ws.id}
                      onClick={() => void openWorkspace(ws)}
                    >
                      Switch
                    </Button>
                  )}

                  <Button
                    variant="ghost"
                    size="sm"
                    className="p-2"
                    title="View Workspace Details"
                    onClick={() => setDetailsWs(ws)}
                  >
                    <Eye className="w-4 h-4" />
                  </Button>

                  {userCanEdit && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="p-2"
                        title="Edit Workspace"
                        onClick={() => openEditModal(ws)}
                      >
                        <Edit2 className="w-4 h-4" />
                      </Button>
                  )}
                  {userCanArchive && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="p-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        title="Delete/Archive Workspace"
                        onClick={() => {
                          setDeleteWs(ws);
                          setDeleteConfirmText('');
                        }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Create Workspace Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Create New Shared Workspace"
        description="Bootstrap a co-living apartment or building condominium association"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            label="Workspace Name"
            placeholder="e.g. Pine Valley Co-Living 2A"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          {type === 'LIVING' && <Input label="Description / Details" value={createDescription} onChange={(e) => setCreateDescription(e.target.value)} placeholder="Optional household description" />}

          <Select
            label="Workspace Type"
            value={type}
            onChange={(e) => {
              const newType = e.target.value as WorkspaceType;
              setType(newType);
            }}
          >
            <option value="LIVING">Nestora Living (Co-Living / Household)</option>
            <option value="BUILDING">Nestora Buildings (Multi-Family / Condominium)</option>
          </Select>

          {type === 'BUILDING' && <Input
            label="Physical Street Address"
            placeholder="e.g. 520 Franklin St"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            required
          />}

          {type === 'BUILDING' && (
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="City"
                placeholder="City"
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
              <Input
                label="Number of Floors"
                type="number"
                min="1"
                max="50"
                value={numberOfFloors}
                onChange={(e) => setNumberOfFloors(e.target.value)}
                required
              />
            </div>
          )}


          <div className="flex justify-end gap-3 pt-4">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Create & Enter
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Workspace Modal */}
      <Modal
        isOpen={!!editWs}
        onClose={() => setEditWs(null)}
        title={`Edit Workspace: ${editWs?.name || ''}`}
        description="Update address, floors, or profile information"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <Input
            label="Workspace Name"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            required
          />

          <Input
            label="Physical Street Address"
            value={editAddress}
            onChange={(e) => setEditAddress(e.target.value)}
          />

          {editWs?.type === 'BUILDING' && (
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="City"
                value={editCity}
                onChange={(e) => setEditCity(e.target.value)}
              />
              <Input
                label="Number of Floors"
                type="number"
                min="1"
                max="50"
                value={editFloors}
                onChange={(e) => setEditFloors(Number(e.target.value) || 1)}
              />
            </div>
          )}

          <Input
            label="Description / Details"
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            placeholder="Property description or guidelines"
          />

          {editWs?.type === 'LIVING' && <section className="space-y-3 rounded-xl border border-[#E3EAE4] p-4 dark:border-[#354A3D]" aria-label="Household settings">
            <h3 className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">Household settings</h3>
            <label className="flex items-start gap-3 text-sm text-[#46534A] dark:text-[#D3DDD5]"><input type="checkbox" checked={editIsDiscoverable} onChange={(e) => setEditIsDiscoverable(e.target.checked)} /><span>Allow this household to appear in workspace discovery</span></label>
            <label className="flex items-start gap-3 text-sm text-[#46534A] dark:text-[#D3DDD5]"><input type="checkbox" checked={editAllowJoinRequests} disabled={!editIsDiscoverable} onChange={(e) => setEditAllowJoinRequests(e.target.checked)} /><span>Accept join requests from discovery</span></label>
            <label className="flex items-start gap-3 text-sm text-[#46534A] dark:text-[#D3DDD5]"><input type="checkbox" checked={editAllowProviderAssignments} disabled={!editIsDiscoverable} onChange={(e) => setEditAllowProviderAssignments(e.target.checked)} /><span>Allow provider assignment requests</span></label>
          </section>}

          <div className="flex justify-end gap-3 pt-4">
            <Button variant="ghost" type="button" onClick={() => setEditWs(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete / Archive Workspace Modal */}
      <Modal
        isOpen={!!deleteWs}
        onClose={() => setDeleteWs(null)}
        title="Archive / Delete Workspace"
        description="Safe deletion and archiving of workspace data"
      >
        <form onSubmit={handleDeleteSubmit} className="space-y-4">
          <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-300 text-xs space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>Warning: Destructive Workspace Operation</span>
            </div>
            <p>
              Archiving <strong>{deleteWs?.name}</strong> will remove access for all {deleteWs?.membersCount} members.
              Historical accounting records and audit entries are archived securely according to data protection guidelines.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#78847C] dark:text-[#B1BDB4] mb-1">
              To confirm, type the exact workspace name: <span className="font-bold text-[#202B25] dark:text-[#F1F4F0]">{deleteWs?.name}</span>
            </label>
            <Input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={deleteWs?.name}
              required
            />
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button variant="ghost" type="button" onClick={() => setDeleteWs(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              type="submit"
              disabled={deleteConfirmText.trim().toLowerCase() !== deleteWs?.name.trim().toLowerCase() || isDeleting}
            >
              {isDeleting ? 'Archiving...' : 'Confirm Archival / Deletion'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Workspace Details Drawer / Modal */}
      <Modal
        isOpen={!!detailsWs}
        onClose={() => setDetailsWs(null)}
        title={detailsWs ? `${detailsWs.avatar} ${detailsWs.name}` : 'Workspace Details'}
        description="Comprehensive workspace metadata and configuration"
      >
        {detailsWs && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D]">
              <div>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Type</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{detailsWs.type}</p>
              </div>
              <div>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Subscription Tier</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{detailsWs.plan}</p>
              </div>
              <div>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Active Since</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{detailsWs.activeSince}</p>
              </div>
              <div>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Your Membership</p>
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{detailsWs.role.replace('_', ' ')}</p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                <MapPin className="w-4 h-4 text-[#234B3A] dark:text-[#8FAF9A]" />
                <span><strong>Address:</strong> {detailsWs.address || 'Not specified'}</span>
              </div>
              {detailsWs.city && (
                <div className="flex items-center gap-2 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                  <Building2 className="w-4 h-4 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <span><strong>City:</strong> {detailsWs.city}</span>
                </div>
              )}
              {detailsWs.numberOfFloors && (
                <div className="flex items-center gap-2 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                  <Layers className="w-4 h-4 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <span><strong>Floors:</strong> {detailsWs.numberOfFloors}</span>
                </div>
              )}
              <div className="flex items-center gap-2 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                <Users className="w-4 h-4 text-[#234B3A] dark:text-[#8FAF9A]" />
                <span><strong>Members:</strong> {detailsWs.membersCount} active members</span>
              </div>
            </div>

            {detailsWs.description && (
              <div className="p-3 rounded-lg bg-black/[0.02] dark:bg-white/[0.02] border border-[#E3EAE4] dark:border-[#354A3D] text-xs text-[#78847C] dark:text-[#B1BDB4]">
                {detailsWs.description}
              </div>
            )}

            <div className="flex justify-end pt-3">
              <Button variant="secondary" onClick={() => setDetailsWs(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
