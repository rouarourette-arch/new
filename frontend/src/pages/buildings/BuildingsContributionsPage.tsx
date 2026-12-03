import React, { useState } from 'react';
import {
  Receipt,
  Plus,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Search,
  DollarSign,
  Download,
  Calendar,
  CreditCard,
  Building,
  Edit2,
  Trash2,
  FileSpreadsheet,
  Layers,
  ArrowUpRight,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { BuildingExpense, CommonContribution } from '../../types';

export const BuildingsContributionsPage: React.FC = () => {
  const {
    buildingExpenses,
    addBuildingExpense,
    updateBuildingExpense,
    deleteBuildingExpense,
    contributions,
    recordContributionPaid,
    payments,
    recordPayment,
    activeWorkspace,
    units,
  } = useData();

  const [activeTab, setActiveTab] = useState<'EXPENSES' | 'CONTRIBUTIONS' | 'PAYMENTS'>('EXPENSES');
  const [searchTerm, setSearchTerm] = useState('');

  // Create Expense modal
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('1200');
  const [expenseCategory, setExpenseCategory] = useState('ELEVATOR_MAINTENANCE');
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().split('T')[0]);
  const [allocationMethod, setAllocationMethod] = useState<'AREA_PRORATA' | 'EQUAL'>('AREA_PRORATA');
  const [expenseDueDate, setExpenseDueDate] = useState('');

  // Edit Expense modal
  const [editExpenseTarget, setEditExpenseTarget] = useState<BuildingExpense | null>(null);
  const [editExpTitle, setEditExpTitle] = useState('');
  const [editExpAmount, setEditExpAmount] = useState(0);
  const [editExpCategory, setEditExpCategory] = useState('');
  const [editExpDesc, setEditExpDesc] = useState('');

  // Record Payment modal
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedContributionId, setSelectedContributionId] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('180');
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);

  const canCreateExpense = activeWorkspace?.permissions?.includes('expenses:create') === true;
  const canEditExpenses = activeWorkspace?.permissions?.includes('expenses:edit_all') === true;
  const canRecordPayments = activeWorkspace?.permissions?.includes('payments:record') === true;

  // Metrics
  const totalExpensesAmount = buildingExpenses.reduce((acc, curr) => acc + curr.amount, 0);
  const totalBilled = contributions.reduce((acc, curr) => acc + curr.totalDue, 0);
  const totalPaid = contributions
    .filter((c) => c.status === 'RECORDED_PAID')
    .reduce((acc, curr) => acc + curr.totalDue, 0);
  const totalPending = Math.max(0, totalBilled - totalPaid);

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseTitle || !expenseAmount) return;
    await addBuildingExpense({
      title: expenseTitle,
      amount: parseFloat(expenseAmount) || 0,
      category: expenseCategory,
      description: expenseDesc,
      expenseDate,
      status: 'RECORDED',
      buildingId: activeWorkspace.id,
      allocationMethod,
      dueDate: expenseDueDate || undefined,
    });
    setIsExpenseModalOpen(false);
    setExpenseTitle('');
    setExpenseAmount('1200');
    setExpenseDesc('');
  };

  const handleOpenEditExpense = (e: BuildingExpense) => {
    setEditExpenseTarget(e);
    setEditExpTitle(e.title);
    setEditExpAmount(e.amount);
    setEditExpCategory(e.category);
    setEditExpDesc(e.description || '');
  };

  const handleEditExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editExpenseTarget) return;
    await updateBuildingExpense(editExpenseTarget.id, {
      title: editExpTitle,
      amount: editExpAmount,
      category: editExpCategory,
      description: editExpDesc,
    });
    setEditExpenseTarget(null);
  };

  const handleRecordPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContributionId) return;
    await recordPayment(selectedContributionId, {
      amount: parseFloat(paymentAmount) || 0,
      paymentMethod,
      paidDate: paymentDate,
      referenceNumber: paymentRef,
    });
    setPaymentModalOpen(false);
    setSelectedContributionId('');
    setPaymentRef('');
  };

  const openPaymentForContribution = (c: CommonContribution) => {
    setSelectedContributionId(c.id);
    setPaymentAmount(c.totalDue.toString());
    setPaymentModalOpen(true);
  };

  const filteredExpenses = buildingExpenses.filter((e) =>
    e.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    e.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredContributions = contributions.filter((c) =>
    c.unitNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.ownerName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredPayments = payments.filter((p) =>
    (p.expenseTitle && p.expenseTitle.toLowerCase().includes(searchTerm.toLowerCase())) ||
    (p.apartmentNumber && p.apartmentNumber.toLowerCase().includes(searchTerm.toLowerCase())) ||
    p.method.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Financial Assessment, Expenses & Dues Ledger
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Operating budget, pro-rata parcel contributions, and payment records for {activeWorkspace.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canCreateExpense && (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => setIsExpenseModalOpen(true)}
            >
              Add Building Expense
            </Button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#E7EFE8] dark:bg-[#354A3D] text-[#234B3A] dark:text-[#8FAF9A] flex items-center justify-center shrink-0">
            <DollarSign className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Total Incurred
            </p>
            <h3 className="text-xl font-extrabold text-[#202B25] dark:text-[#F1F4F0]">
              ${totalExpensesAmount.toFixed(2)}
            </h3>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-100/60 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 flex items-center justify-center shrink-0">
            <Receipt className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Total Assessed
            </p>
            <h3 className="text-xl font-extrabold text-blue-700 dark:text-blue-400">
              ${totalBilled.toFixed(2)}
            </h3>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100/60 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Recorded Collected
            </p>
            <h3 className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400">
              ${totalPaid.toFixed(2)}
            </h3>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-100/60 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Outstanding Quota
            </p>
            <h3 className="text-xl font-extrabold text-amber-700 dark:text-amber-400">
              ${totalPending.toFixed(2)}
            </h3>
          </div>
        </Card>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-[#E3EAE4] dark:border-[#354A3D]">
        <button
          onClick={() => setActiveTab('EXPENSES')}
          className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors ${
            activeTab === 'EXPENSES'
              ? 'border-[#234B3A] dark:border-[#8FAF9A] text-[#234B3A] dark:text-[#8FAF9A]'
              : 'border-transparent text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25]'
          }`}
        >
          Building Expenses & Allocations ({buildingExpenses.length})
        </button>
        <button
          onClick={() => setActiveTab('CONTRIBUTIONS')}
          className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors ${
            activeTab === 'CONTRIBUTIONS'
              ? 'border-[#234B3A] dark:border-[#8FAF9A] text-[#234B3A] dark:text-[#8FAF9A]'
              : 'border-transparent text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25]'
          }`}
        >
          Contributions Ledger ({contributions.length})
        </button>
        <button
          onClick={() => setActiveTab('PAYMENTS')}
          className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors ${
            activeTab === 'PAYMENTS'
              ? 'border-[#234B3A] dark:border-[#8FAF9A] text-[#234B3A] dark:text-[#8FAF9A]'
              : 'border-transparent text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25]'
          }`}
        >
          Accounting Payment Records ({payments.length})
        </button>
      </div>

      {/* Search Input */}
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <Input
            placeholder="Search by title, unit number, owner, or category..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </div>

      {/* TAB 1: Building Expenses */}
      {activeTab === 'EXPENSES' && (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F3F5F2]/70 dark:bg-[#1D2A23] text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
                <tr>
                  <th className="py-3 px-4">Expense Title</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Incurred Date</th>
                  <th className="py-3 px-4">Total Amount</th>
                  <th className="py-3 px-4">Allocated Units</th>
                  <th className="py-3 px-4">Collected</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {filteredExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                    <td className="py-3.5 px-4 font-bold text-sm text-[#202B25] dark:text-[#F1F4F0]">
                      <div>
                        {exp.title}
                        {exp.description && (
                          <p className="text-xs font-normal text-[#78847C] dark:text-[#B1BDB4] truncate max-w-xs">
                            {exp.description}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant="neutral" size="sm">
                        {exp.category}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                      {exp.expenseDate}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-sm text-[#202B25] dark:text-[#F1F4F0]">
                      ${exp.amount.toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#202B25] dark:text-[#F1F4F0]">
                      {exp.contributionsCount == null ? 'Contribution count unavailable' : `${exp.contributionsCount} parcels`}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                      {exp.totalCollected == null ? 'Collection total unavailable' : `$${exp.totalCollected.toFixed(2)}`}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {canEditExpenses && (
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="p-1.5"
                            title="Edit Expense"
                            onClick={() => handleOpenEditExpense(exp)}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            title="Delete Expense"
                            onClick={() => deleteBuildingExpense(exp.id)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 2: Contributions Ledger */}
      {activeTab === 'CONTRIBUTIONS' && (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F3F5F2]/70 dark:bg-[#1D2A23] text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
                <tr>
                  <th className="py-3 px-4">Unit #</th>
                  <th className="py-3 px-4">Title Deed Owner</th>
                  <th className="py-3 px-4">Base Assessment</th>
                  <th className="py-3 px-4">Reserve Fund</th>
                  <th className="py-3 px-4">Total Assessed</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Accounting Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {filteredContributions.map((c) => {
                  const isPaid = c.status === 'RECORDED_PAID';
                  return (
                    <tr key={c.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 px-4 font-bold text-sm text-[#234B3A] dark:text-[#8FAF9A]">
                        Unit #{c.unitNumber}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-xs text-[#202B25] dark:text-[#F1F4F0]">
                        {c.ownerName}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#78847C] dark:text-[#B1BDB4]">
                        ${c.baseDues.toFixed(2)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#78847C] dark:text-[#B1BDB4]">
                        ${c.reserveFundContribution.toFixed(2)}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-extrabold text-sm text-[#202B25] dark:text-[#F1F4F0]">
                        ${c.totalDue.toFixed(2)}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={isPaid ? 'success' : 'warning'} size="sm" dot>
                          {isPaid ? 'Recorded Paid' : 'Pending Receipt'}
                        </Badge>
                        {c.recordedDate && (
                          <p className="text-[10px] text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
                            Reconciled {c.recordedDate}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {!isPaid && canRecordPayments ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<CreditCard className="w-3.5 h-3.5" />}
                            onClick={() => openPaymentForContribution(c)}
                          >
                            Record Payment
                          </Button>
                        ) : (
                          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            Reconciled
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 3: Payment Tracking */}
      {activeTab === 'PAYMENTS' && (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F3F5F2]/70 dark:bg-[#1D2A23] text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
                <tr>
                  <th className="py-3 px-4">Receipt #</th>
                  <th className="py-3 px-4">Unit</th>
                  <th className="py-3 px-4">Associated Expense</th>
                  <th className="py-3 px-4">Payment Method</th>
                  <th className="py-3 px-4">Date Cleared</th>
                  <th className="py-3 px-4 font-mono text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {filteredPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#234B3A] dark:text-[#8FAF9A]">
                            {p.id}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-bold text-[#202B25] dark:text-[#F1F4F0]">
                      {p.apartmentNumber ? `Unit #${p.apartmentNumber}` : 'Unit not provided'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#202B25] dark:text-[#F1F4F0]">
                      {p.expenseTitle || 'Associated expense not provided'}
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant="neutral" size="sm">
                        {p.method.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                        {p.paymentDate || 'Date not provided'}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-extrabold text-sm text-emerald-700 dark:text-emerald-400 text-right">
                      ${p.amount.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create Building Expense Modal */}
      <Modal
        isOpen={isExpenseModalOpen}
        onClose={() => setIsExpenseModalOpen(false)}
        title="Add Building Incurred Expense"
        description="Record expenditure and automatically allocate contribution quotas across units"
      >
        <form onSubmit={handleCreateExpense} className="space-y-4">
          <Input
            label="Expense Title"
            placeholder="e.g. Annual Elevator Hydraulic System Overhaul"
            value={expenseTitle}
            onChange={(e) => setExpenseTitle(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Total Cost ($)"
              type="number"
              step="0.01"
              value={expenseAmount}
              onChange={(e) => setExpenseAmount(e.target.value)}
              required
            />
            <Select
              label="Budget Category"
              value={expenseCategory}
              onChange={(e) => setExpenseCategory(e.target.value)}
            >
              <option value="ELEVATOR_MAINTENANCE">Elevator Maintenance</option>
              <option value="FACILITY_CLEANING">Facility Cleaning</option>
              <option value="COMMON_ELECTRICITY">Common Electricity & Utilities</option>
              <option value="SECURITY_SERVICE">Security & Surveillance</option>
              <option value="ROOFING_REPAIR">Roofing & Structural</option>
              <option value="LEGAL_ACCOUNTING">Legal & Certified Accounting</option>
              <option value="GENERAL_CONTINGENCY">General Contingency</option>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Parcel Allocation Method"
              value={allocationMethod}
              onChange={(e) => setAllocationMethod(e.target.value as any)}
            >
              <option value="AREA_PRORATA">Pro-Rata by Surface Area (% Quorum)</option>
              <option value="EQUAL">Equal Split Across All Units</option>
            </Select>
            <Input
              label="Incurred Date"
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              required
            />
          </div>

          <Input
            label="Payment Due Date for Units"
            type="date"
            value={expenseDueDate}
            onChange={(e) => setExpenseDueDate(e.target.value)}
          />

          <Input
            label="Description & Invoicing Details"
            placeholder="e.g. Otis Elevator contract #2026-981"
            value={expenseDesc}
            onChange={(e) => setExpenseDesc(e.target.value)}
          />

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsExpenseModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Record & Allocate Dues
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Building Expense Modal */}
      <Modal
        isOpen={!!editExpenseTarget}
        onClose={() => setEditExpenseTarget(null)}
        title="Edit Building Expense"
        description="Update recorded expenditure attributes"
      >
        <form onSubmit={handleEditExpenseSubmit} className="space-y-4">
          <Input
            label="Expense Title"
            value={editExpTitle}
            onChange={(e) => setEditExpTitle(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Total Cost ($)"
              type="number"
              step="0.01"
              value={editExpAmount}
              onChange={(e) => setEditExpAmount(parseFloat(e.target.value) || 0)}
              required
            />
            <Input
              label="Category"
              value={editExpCategory}
              onChange={(e) => setEditExpCategory(e.target.value)}
              required
            />
          </div>

          <Input
            label="Description"
            value={editExpDesc}
            onChange={(e) => setEditExpDesc(e.target.value)}
          />

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setEditExpenseTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        isOpen={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        title="Record Accounting Contribution Payment"
        description="Record verified check, wire transfer, or cash payment against parcel assessment"
      >
        <form onSubmit={handleRecordPaymentSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Payment Amount ($)"
              type="number"
              step="0.01"
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(e.target.value)}
              required
            />
            <Select
              label="Payment Channel"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
            >
              <option value="BANK_TRANSFER">Bank Wire / ACH</option>
              <option value="CHECK">Certified Check</option>
              <option value="CASH">Cash in Custody</option>
              <option value="CARD">Credit / Debit Card</option>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Reference / Check #"
              placeholder="e.g. WIRE-881903"
              value={paymentRef}
              onChange={(e) => setPaymentRef(e.target.value)}
            />
            <Input
              label="Date Cleared"
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              required
            />
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setPaymentModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Confirm & Reconcile Payment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
