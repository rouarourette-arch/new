import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  Plus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Wifi,
  Trash2,
  Edit2,
  Shield,
  DollarSign,
  BellRing,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { formatTnd } from '../../services/currency';
import { useData } from '../../contexts/DataContext';
import { BillReminder } from '../../types';
import { hasWorkspacePermission } from '../../services/workspaceNavigation';

export const LivingBillsPage: React.FC = () => {
  const { bills, addBill, updateBill, markBillPaid, deleteBill, members, activeWorkspace, workspaceResourceStates, isWorkspaceDataLoading, refreshBills } = useData();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<BillReminder | null>(null);

  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [issueDate, setIssueDate] = useState('');
  const [billingPeriod, setBillingPeriod] = useState('');
  const [assignedMemberId, setAssignedMemberId] = useState('');
  const [category, setCategory] = useState<BillReminder['category']>('Electricity');
  const [frequency, setFrequency] = useState<BillReminder['frequency']>('Monthly');
  const [autoRemindDays, setAutoRemindDays] = useState('3');
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);

  const canManageBills = hasWorkspacePermission(activeWorkspace, 'bills:manage') || hasWorkspacePermission(activeWorkspace, '*');
  const canRecordPayments = hasWorkspacePermission(activeWorkspace, 'payments:record') || hasWorkspacePermission(activeWorkspace, '*');
  const billResource = workspaceResourceStates.bills;
  const activeHouseholdMembers = members.filter((member) => member.status === 'ACTIVE' && ['OWNER', 'ROOMMATE'].includes(member.role.toUpperCase()) && member.userId);

  const totalUpcoming = bills
    .filter((b) => b.status !== 'PAID' && b.dueDate >= new Date().toISOString().slice(0, 10))
    .reduce((acc, curr) => acc + curr.amount, 0);

  const openCreateModal = () => {
    setFormError(null);
    setEditingBill(null);
    setTitle('');
    setProvider('');
    setAmount('');
    setDueDate(new Date().toISOString().slice(0, 10));
    setIssueDate('');
    setBillingPeriod('');
    setAssignedMemberId('');
    setCategory('Electricity');
    setFrequency('Monthly');
    setAutoRemindDays('3');
    setIsModalOpen(true);
  };

  const openEditModal = (bill: BillReminder) => {
    setFormError(null);
    setEditingBill(bill);
    setTitle(bill.title);
    setProvider(bill.provider);
    setAmount(String(bill.amount));
    setDueDate(bill.dueDate);
    setIssueDate(bill.issueDate ?? '');
    setBillingPeriod(bill.billingPeriod ?? '');
    setAssignedMemberId(bill.assignedMemberId ?? '');
    setCategory(bill.category);
    setFrequency(bill.frequency);
    setAutoRemindDays(String(bill.autoRemindDays || 3));
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!title.trim() || isNaN(num) || num <= 0) {
      setFormError('Enter a bill name and a positive amount.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const values = {
        title: title.trim(),
        provider: provider.trim() || title.trim(),
        amount: num,
        dueDate,
        issueDate: issueDate || null,
        billingPeriod: billingPeriod.trim() || null,
        frequency,
        category,
        autoRemindDays: parseInt(autoRemindDays, 10) || 3,
        assignedMemberId: assignedMemberId || null,
      };
      if (editingBill) await updateBill(editingBill.id, values);
      else await addBill({ ...values, status: 'UNPAID' });
      setIsModalOpen(false);
    } catch (error: any) {
      setFormError(error?.message || 'Could not save the bill.');
    } finally {
      setSaving(false);
    }
  };

  const handlePay = async (bill: BillReminder) => {
    setActionError(null);
    setPayingBillId(bill.id);
    try { await markBillPaid(bill.id); }
    catch (error: any) { setActionError(error?.message || 'Could not record payment.'); }
    finally { setPayingBillId(null); }
  };

  const handleDelete = async (billId: string) => {
    setActionError(null);
    try { await deleteBill(billId); }
    catch (error: any) { setActionError(error?.message || 'Could not delete the bill.'); }
  };

  const paidThisMonth = useMemo(() => {
    const now = new Date();
    return bills.flatMap((bill) => bill.payments ?? []).filter((payment) => {
      const date = new Date(payment.paidAt);
      return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
    }).reduce((sum, payment) => sum + payment.amount, 0);
  }, [bills]);

  const getCategoryIcon = (cat: string) => {
    switch (cat) {
      case 'Electricity':
      case 'Gas':
        return <Zap className="w-5 h-5 text-amber-600 dark:text-amber-400" />;
      case 'Internet':
        return <Wifi className="w-5 h-5 text-sky-600 dark:text-sky-400" />;
      case 'Waste':
        return <Trash2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />;
      default:
        return <CalendarDays className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Bills & Recurring Calendar Reminders
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Track utility cycles, recurring service dues, and roommate notifications in {activeWorkspace.name}
          </p>
        </div>
        {canManageBills && <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreateModal}>Add Bill</Button>}
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#fbf4ea] dark:bg-[#3f3123] text-[#D9A66F] flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Upcoming Due Bills
            </p>
            <h3 className="text-2xl font-extrabold text-[#202B25] dark:text-[#F1F4F0]">
              {formatTnd(totalUpcoming)}
            </h3>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#E7EFE8] dark:bg-[#354A3D] text-[#234B3A] dark:text-[#8FAF9A] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Paid This Month
            </p>
            <h3 className="text-2xl font-extrabold text-[#202B25] dark:text-[#F1F4F0]">
              {formatTnd(paidThisMonth)}
            </h3>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#E7EFE8] dark:bg-[#354A3D] text-[#234B3A] dark:text-[#8FAF9A] flex items-center justify-center shrink-0">
            <BellRing className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Auto-Alert Threshold
            </p>
            <h3 className="text-2xl font-extrabold text-[#202B25] dark:text-[#F1F4F0]">
              {Math.max(0, ...bills.map((bill) => bill.autoRemindDays ?? 0))} Days Ahead
            </h3>
          </div>
        </Card>
      </div>

      {actionError && <Card className="border-red-200 bg-red-50 text-sm text-red-700">{actionError}</Card>}
      {billResource?.status === 'loading' || isWorkspaceDataLoading ? (
        <Card className="py-12 text-center text-sm text-[#78847C]">Loading household bills…</Card>
      ) : billResource?.status === 'error' ? (
        <Card className="py-10 text-center space-y-3"><p className="text-red-600">{billResource.message || 'Bills could not be loaded.'}</p><Button variant="outline" onClick={async () => { try { await refreshBills(); } catch { /* state displays the failure */ } }}>Retry</Button></Card>
      ) : bills.length === 0 ? (
        <Card className="py-12 text-center"><h2 className="font-semibold">No bills yet</h2><p className="mt-1 text-sm text-[#78847C]">Household bills will appear here.</p>{canManageBills && <Button className="mt-4" variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreateModal}>Add Bill</Button>}</Card>
      ) : <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {bills.map((bill) => {
          const isPaid = bill.status === 'PAID';
          return (
            <Card
              key={bill.id}
              className={`flex flex-col justify-between transition-all ${
                isPaid
                  ? 'bg-white/60 dark:bg-[#26372E]/40 border-emerald-200/50 dark:border-emerald-900/30'
                  : 'hover:shadow-md'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D]">
                      {getCategoryIcon(bill.category)}
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                        {bill.title}
                      </h3>
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                        {bill.category} • {bill.provider || bill.frequency || 'One-time'}
                      </p>
                    </div>
                  </div>
                  <Badge variant={isPaid ? 'success' : bill.status === 'OVERDUE' ? 'danger' : 'warning'} size="sm" dot>
                    {bill.status}
                  </Badge>
                </div>

                <div className="p-3 rounded-xl bg-[#F3F5F2]/60 dark:bg-[#1D2A23]/60 border border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                      {bill.issueDate ? `Issued ${bill.issueDate} · Due:` : 'Due Date:'}
                    </span>
                    <p className="text-xs font-bold text-[#202B25] dark:text-[#F1F4F0]">
                      {bill.dueDate}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                      Invoice Amount:
                    </span>
                    <p className="text-lg font-mono font-black text-[#234B3A] dark:text-[#8FAF9A]">
                      {formatTnd(bill.amount)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2 border-t border-[#E3EAE4] pt-4 dark:border-[#354A3D]">
                <div className="flex flex-wrap justify-between gap-2 text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                  <span>{bill.billingPeriod ? `Billing period: ${bill.billingPeriod}` : 'Billing period not set'}</span>
                  <span>Assigned: {bill.assignedMember?.fullName || 'Unassigned'}</span>
                </div>
                {(bill.payments?.length ?? 0) > 0 && <div className="rounded-lg bg-[#F3F5F2]/70 px-3 py-2 dark:bg-[#1D2A23]/70">
                  <p className="mb-1 text-xs font-semibold">Payment history</p>
                  {bill.payments?.map((payment) => <div key={payment.id} className="flex justify-between gap-2 text-xs text-[#78847C]">
                    <span>{payment.payer?.fullName || payment.payerNameSnapshot} · {new Date(payment.paidAt).toLocaleDateString()}</span>
                    <span>{formatTnd(payment.amount)}</span>
                  </div>)}
                </div>}
              </div>
              <div className="pt-4 mt-4 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <span className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                  Automated alert sent to all roommates
                </span>
                <div className="flex items-center gap-2">
                  {!isPaid && canRecordPayments ? (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                      onClick={() => void handlePay(bill)}
                      disabled={payingBillId === bill.id}
                    >
                      {payingBillId === bill.id ? 'Recording…' : `Pay ${formatTnd(Math.max(0, bill.amount - (bill.payments ?? []).reduce((sum, payment) => sum + payment.amount, 0)))}`}
                    </Button>
                  ) : (
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      Settled
                    </span>
                  )}
                  {canManageBills && <button
                    onClick={() => openEditModal(bill)}
                    className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 p-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                    title="Edit bill"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>}
                  {canManageBills && <button
                    onClick={() => void handleDelete(bill.id)}
                    className="text-red-500 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                    title="Delete bill"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>}
                </div>
              </div>
            </Card>
          );
        })}
      </div>}

      {/* Add / Edit Bill Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingBill ? 'Edit Household Bill' : 'Add Household Bill'}
        description="Configure utility payment obligations, amounts, and alert notifications"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Bill Title"
            placeholder="e.g. Gig-Speed Fiber Internet"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <Input
            label="Service Provider / Utility Vendor"
            placeholder="e.g. Sonic Fiber / Pacific Gas & Electric"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
          />

          <div className="grid grid-cols-2 gap-3">
            <Input label="Billing period" placeholder="e.g. December 2026" value={billingPeriod} onChange={(e) => setBillingPeriod(e.target.value)} />
            <Select label="Assigned member" value={assignedMemberId} onChange={(e) => setAssignedMemberId(e.target.value)}>
              <option value="">Unassigned</option>
              {activeHouseholdMembers.map((member) => <option key={member.userId} value={member.userId}>{member.name || member.email}</option>)}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Estimated / Fixed Cost (TND)"
              type="number"
              step="0.01"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />

            <Select
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
            >
              <option value="Electricity">Electricity & Energy</option>
              <option value="Gas">Gas / Heating</option>
              <option value="Internet">Internet / Wi-Fi</option>
              <option value="Water">Water & Sewage</option>
              <option value="Rent">Rent</option>
              <option value="Other">Other</option>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input label="Issue date" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            <Input
              label="Due Date / Renewal Date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              required
            />

            <Select
              label="Recurrence Cadence"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as any)}
            >
              <option value="One-Time">One-time</option>
              <option value="Monthly">Monthly</option>
              <option value="Quarterly">Quarterly</option>
              <option value="Bi-monthly">Bi-monthly</option>
              <option value="Annual">Annual</option>
            </Select>
          </div>

          <Input
            label="Notification Lead Time (Days Prior)"
            type="number"
            min="1"
            max="14"
            value={autoRemindDays}
            onChange={(e) => setAutoRemindDays(e.target.value)}
          />

          {formError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : editingBill ? 'Save Changes' : 'Add Bill'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
