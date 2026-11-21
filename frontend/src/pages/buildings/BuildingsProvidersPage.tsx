import React, { useState } from 'react';
import {
  Users,
  Search,
  Star,
  Phone,
  Mail,
  ShieldCheck,
  CheckCircle2,
  Clock,
  DollarSign,
  Plus,
  Edit,
  Trash2,
  Eye,
  MapPin,
  AlertCircle,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { ServiceProvider } from '../../types';

export const BuildingsProvidersPage: React.FC = () => {
  const { providers, activeWorkspace, createServiceProvider, updateServiceProvider, deleteServiceProvider, currentUser } = useData();
  const [searchTerm, setSearchTerm] = useState('');
  
  // Add Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Plumbing & Pipes');
  const [hourlyRate, setHourlyRate] = useState('75');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [location, setLocation] = useState('Metropolitan Area');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Edit Modal State
  const [editTarget, setEditTarget] = useState<ServiceProvider | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editHourlyRate, setEditHourlyRate] = useState('');
  const [editContactPerson, setEditContactPerson] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  // View Details Modal State
  const [viewTarget, setViewTarget] = useState<ServiceProvider | null>(null);

  // Delete State
  const [deleteTarget, setDeleteTarget] = useState<ServiceProvider | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const isManager = currentUser.role === 'WORKSPACE_OWNER' || currentUser.role === 'WORKSPACE_MANAGER' || currentUser.role === 'PLATFORM_ADMIN';

  const filtered = providers.filter((p) => {
    return (
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.contactPerson.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !contactPerson || !phone || !email) return;
    setIsSubmitting(true);
    try {
      await createServiceProvider({
        name,
        category,
        hourlyRate: parseFloat(hourlyRate) || 75,
        contactPerson,
        phone,
        email,
      });
      setIsModalOpen(false);
      setName('');
      setContactPerson('');
      setPhone('');
      setEmail('');
      setHourlyRate('75');
    } catch (err: any) {
      alert(err.message || 'Failed to add service provider');
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEditModal = (p: ServiceProvider) => {
    setEditTarget(p);
    setEditName(p.name);
    setEditCategory(p.category);
    setEditHourlyRate(p.hourlyRate.toString());
    setEditContactPerson(p.contactPerson);
    setEditPhone(p.phone);
    setEditEmail(p.email);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || !editName) return;
    setIsUpdating(true);
    try {
      await updateServiceProvider(editTarget.id, {
        name: editName,
        category: editCategory,
        hourlyRate: parseFloat(editHourlyRate) || editTarget.hourlyRate,
        contactPerson: editContactPerson,
        phone: editPhone,
        email: editEmail,
      });
      setEditTarget(null);
    } catch (err: any) {
      alert(err.message || 'Failed to update service provider');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDeleteSubmit = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteServiceProvider(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err: any) {
      alert(err.message || 'Failed to remove service provider');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Service Providers & Certified Vendor Directory
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Contracted facility engineers, emergency trades, and SLA compliance records for {activeWorkspace.name}
          </p>
        </div>
        {isManager && (
          <Button
            variant="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => setIsModalOpen(true)}
          >
            Add Certified Vendor
          </Button>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div className="flex-1">
          <Input
            placeholder="Search by vendor name, trade specialty, or contact person..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filtered.map((vendor) => (
          <Card key={vendor.id} className="flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                    {vendor.name}
                  </h3>
                  <Badge variant="primary" size="sm" className="mt-1">
                    {vendor.category}
                  </Badge>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 px-2.5 py-1 rounded-xl text-xs font-bold border border-amber-200/50">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    <span>{vendor.rating.toFixed(1)}</span>
                  </div>
                  {isManager && (
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="p-1.5 text-[#78847C] hover:text-[#234B3A]"
                        title="View Full Profile"
                        onClick={() => setViewTarget(vendor)}
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="p-1.5 text-[#234B3A] dark:text-[#8FAF9A]"
                        title="Edit Vendor"
                        onClick={() => openEditModal(vendor)}
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        title="Remove Vendor"
                        onClick={() => setDeleteTarget(vendor)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] space-y-1.5 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                <div className="flex items-center justify-between">
                  <span>Contact Representative:</span>
                  <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                    {vendor.contactPerson}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Contracted Hourly Rate:</span>
                  <span className="font-mono font-bold text-[#234B3A] dark:text-[#8FAF9A]">
                    ${vendor.hourlyRate.toFixed(2)}/hr
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Active Service Contracts:</span>
                  <span className="font-medium text-[#202B25] dark:text-[#F1F4F0]">
                    {vendor.activeContracts} Building Portfolios
                  </span>
                </div>
              </div>

              <div className="space-y-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                <div className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <span>{vendor.phone}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <span>{vendor.email}</span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between text-xs">
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                <ShieldCheck className="w-4 h-4" />
                Insurance & SLA Certified
              </span>
              <Badge
                variant={
                  vendor.status === 'AVAILABLE'
                    ? 'success'
                    : vendor.status === 'ENGAGED'
                    ? 'primary'
                    : 'warning'
                }
                size="sm"
              >
                {vendor.status}
              </Badge>
            </div>
          </Card>
        ))}
      </div>

      {/* Add Vendor Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Add Certified Trade Provider"
        description="Register a service contractor with validated commercial liability insurance"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <Input
            label="Company / Business Name"
            placeholder="e.g. Apex Electrical NW"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#78847C] dark:text-[#B1BDB4] mb-1">
                Trade Specialization
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full text-xs rounded-xl bg-white dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] p-2.5 outline-none font-medium"
              >
                <option value="HVAC & Heating">HVAC & Heating</option>
                <option value="Plumbing & Pipes">Plumbing & Pipes</option>
                <option value="Electrical">Electrical</option>
                <option value="Elevator Maintenance">Elevator Maintenance</option>
                <option value="Roofing & Façade">Roofing & Façade</option>
                <option value="Fire Safety">Fire Safety</option>
              </select>
            </div>
            <Input
              label="Hourly SLA Rate ($)"
              type="number"
              placeholder="150.00"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Direct Contact Person"
              placeholder="e.g. Marcus Cole"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              required
            />
            <Input
              label="Dispatch Phone"
              placeholder="+1 (503) 000-0000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
          </div>
          <Input
            label="Dispatch Email"
            type="email"
            placeholder="dispatch@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            label="Service Region / Operating Base"
            placeholder="e.g. Downtown & Central District"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Registering...' : 'Save to Directory'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Vendor Modal */}
      <Modal
        isOpen={!!editTarget}
        onClose={() => setEditTarget(null)}
        title="Edit Certified Provider"
        description="Update provider dispatch details, rates, and specialization"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <Input
            label="Company / Business Name"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#78847C] dark:text-[#B1BDB4] mb-1">
                Trade Specialization
              </label>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                className="w-full text-xs rounded-xl bg-white dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] p-2.5 outline-none font-medium"
              >
                <option value="HVAC & Heating">HVAC & Heating</option>
                <option value="Plumbing & Pipes">Plumbing & Pipes</option>
                <option value="Electrical">Electrical</option>
                <option value="Elevator Maintenance">Elevator Maintenance</option>
                <option value="Roofing & Façade">Roofing & Façade</option>
                <option value="Fire Safety">Fire Safety</option>
              </select>
            </div>
            <Input
              label="Hourly SLA Rate ($)"
              type="number"
              value={editHourlyRate}
              onChange={(e) => setEditHourlyRate(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Contact Person"
              value={editContactPerson}
              onChange={(e) => setEditContactPerson(e.target.value)}
              required
            />
            <Input
              label="Dispatch Phone"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
              required
            />
          </div>
          <Input
            label="Dispatch Email"
            type="email"
            value={editEmail}
            onChange={(e) => setEditEmail(e.target.value)}
            required
          />

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isUpdating}>
              {isUpdating ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Details Modal */}
      <Modal
        isOpen={!!viewTarget}
        onClose={() => setViewTarget(null)}
        title="Provider SLA & Contact Details"
        description="Comprehensive facility vendor profile and verification records"
      >
        {viewTarget && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-lg text-[#202B25] dark:text-[#F1F4F0]">
                  {viewTarget.name}
                </h3>
                <Badge variant="primary" size="sm">
                  {viewTarget.category}
                </Badge>
              </div>
              <div className="flex items-center gap-1 text-xs text-amber-600 font-semibold">
                <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                <span>{viewTarget.rating.toFixed(1)} / 5.0 Performance Rating</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] space-y-1">
                <span className="text-[#78847C] dark:text-[#B1BDB4] block">Lead Contact</span>
                <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{viewTarget.contactPerson}</span>
              </div>
              <div className="p-3 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] space-y-1">
                <span className="text-[#78847C] dark:text-[#B1BDB4] block">Contracted Rate</span>
                <span className="font-mono font-bold text-[#234B3A] dark:text-[#8FAF9A]">${viewTarget.hourlyRate.toFixed(2)}/hr</span>
              </div>
              <div className="p-3 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] space-y-1">
                <span className="text-[#78847C] dark:text-[#B1BDB4] block">Phone Contact</span>
                <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{viewTarget.phone}</span>
              </div>
              <div className="p-3 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] space-y-1">
                <span className="text-[#78847C] dark:text-[#B1BDB4] block">Direct Email</span>
                <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{viewTarget.email}</span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] text-xs space-y-1">
              <span className="text-[#78847C] dark:text-[#B1BDB4] block">Operating Scope & Compliance</span>
              <p className="text-[#202B25] dark:text-[#F1F4F0] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Certified $2M Commercial General Liability Policy on file</span>
              </p>
              <p className="text-[#78847C] dark:text-[#B1BDB4] flex items-center gap-1.5 pt-1">
                <MapPin className="w-3.5 h-3.5" />
                <span>Assigned to {activeWorkspace.name} - 24/7 Priority Emergency SLA</span>
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="outline" onClick={() => setViewTarget(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Remove Service Contractor"
        description="De-register vendor from active workspace trade directory"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-300 text-xs space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span>Confirm Removal: {deleteTarget.name}</span>
              </div>
              <p>
                Are you sure you want to remove <strong>{deleteTarget.name}</strong> from the vendor directory? Existing work orders and past intervention histories will be preserved.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={handleDeleteSubmit} disabled={isDeleting}>
                {isDeleting ? 'Removing...' : 'Confirm Remove'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
