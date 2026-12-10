import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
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
import { buildingsService } from '../../services/buildingsService';

export const BuildingsContributionsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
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
    isWorkspaceDataLoading,
    workspaceDataErrors,
    refreshBuildingData,
  } = useData();

  const isResident = activeWorkspace?.role?.toUpperCase() === 'RESIDENT';
  const [activeTab, setActiveTab] = useState<'EXPENSES' | 'CONTRIBUTIONS' | 'PAYMENTS'>(isResident ? 'CONTRIBUTIONS' : 'EXPENSES');
  const [searchTerm, setSearchTerm] = useState('');

  // Create Expense modal
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('MAINTENANCE');
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().split('T')[0]);
  const [expenseDueDate, setExpenseDueDate] = useState('');
  const [selectedApartmentIds, setSelectedApartmentIds] = useState<string[]>([]);
  const [expenseError, setExpenseError] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [financialCategoryFilter, setFinancialCategoryFilter] = useState<'ALL' | 'RENT' | 'UTILITIES' | 'SHARED' | 'DUES'>('ALL');
  const [isRetryingFinancials, setIsRetryingFinancials] = useState(false);
  const [isGeneratingDues, setIsGeneratingDues] = useState(false);
  const [isGeneratingRent, setIsGeneratingRent] = useState(false);
  const [billingMonth, setBillingMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [duesGenerationMessage, setDuesGenerationMessage] = useState<string | null>(null);
  const [duesGenerationError, setDuesGenerationError] = useState(false);

  // Edit Expense modal
  const [editExpenseTarget, setEditExpenseTarget] = useState<BuildingExpense | null>(null);
  const [editExpTitle, setEditExpTitle] = useState('');
  const [editExpAmount, setEditExpAmount] = useState(0);
  const [editExpDesc, setEditExpDesc] = useState('');

  // Record Payment modal
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedContributionId, setSelectedContributionId] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);

  const canCreateExpense = activeWorkspace?.permissions?.includes('expenses:create') === true;
  const canEditExpenses = activeWorkspace?.permissions?.includes('expenses:edit_all') === true;
  const canRecordPayments = !isResident && activeWorkspace?.permissions?.includes('payments:record') === true;
  const isIndividualBill = ['RENT', 'WATER', 'ELECTRICITY'].includes(expenseCategory);
  const isSharedExpense = ['MAINTENANCE', 'REPAIRS', 'CLEANING'].includes(expenseCategory);
  const financialLoadError = workspaceDataErrors.find((error) =>
    /contributions|payments|buildingExpenses/i.test(error),
  );

  useEffect(() => {
    const contributionId = searchParams.get('contributionId');
    if (!contributionId) return;
    setActiveTab('CONTRIBUTIONS');
    const timer = window.setTimeout(() => document.getElementById(`calendar-contribution-${contributionId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250);
    return () => window.clearTimeout(timer);
  }, [searchParams, contributions]);

  const handleRetryFinancialLoad = async () => {
    if (isRetryingFinancials) return;
    setIsRetryingFinancials(true);
    try {
      await refreshBuildingData();
    } finally {
      setIsRetryingFinancials(false);
    }
  };

  // Metrics
  const totalExpensesAmount = buildingExpenses
    .filter((expense) => ['MAINTENANCE', 'REPAIRS', 'CLEANING'].includes(expense.category.trim().toUpperCase()))
    .reduce((acc, curr) => acc + curr.amount, 0);
  const totalBilled = contributions.reduce((acc, curr) => acc + curr.totalDue, 0);
  const totalPaid = contributions.reduce((acc, curr) => acc + (curr.amountPaid ?? 0), 0);
  const totalPending = contributions.reduce((acc, curr) => acc + (curr.remainingBalance ?? Math.max(0, curr.totalDue - (curr.amountPaid ?? 0))), 0);

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(expenseAmount);
    if (!expenseTitle.trim() || !Number.isFinite(amount) || amount <= 0 || (isIndividualBill && selectedApartmentIds.length !== 1)) {
      setExpenseError(isIndividualBill ? 'Enter a purpose and positive amount, then select one apartment.' : 'Enter a purpose and positive amount.');
      return;
    }
    setExpenseError(null);
    try {
      await addBuildingExpense({
      title: expenseTitle,
      amount,
      category: expenseCategory,
      description: expenseDesc,
      expenseDate,
      status: 'RECORDED',
      buildingId: activeWorkspace.id,
      dueDate: expenseDueDate || undefined,
      apartmentIds: isIndividualBill ? selectedApartmentIds : undefined,
      });
      setIsExpenseModalOpen(false);
      setExpenseTitle('');
      setExpenseAmount('');
      setExpenseDesc('');
      setSelectedApartmentIds([]);
    } catch (error) {
      setExpenseError(error instanceof Error ? error.message : 'Contribution could not be created.');
    }
  };

  const handleGenerateMonthlyDues = async () => {
    if (!activeWorkspace?.id || isGeneratingDues) return;
    setIsGeneratingDues(true);
    setDuesGenerationMessage(null);
    setDuesGenerationError(false);
    const month = billingMonth;
    try {
      const result = await buildingsService.generateMonthlyDues(activeWorkspace.id, month);
      const refreshFailures = await refreshBuildingData();
      if (refreshFailures.includes('units')) {
        setDuesGenerationError(true);
        setDuesGenerationMessage(result.generated
          ? `Monthly dues were generated for ${result.apartmentCount ?? 0} apartment(s), but apartment amounts could not be refreshed. Use Refresh in Units & Apartments and try again.`
          : `${month} dues are already stored, but apartment amounts could not be refreshed. Use Refresh in Units & Apartments and try again.`);
        return;
      }
      setDuesGenerationMessage(result.generated
        ? result.extended
          ? `Added ${result.newlyProcessedApartmentCount ?? result.apartmentCount} newly eligible apartment(s) to ${month} dues (${result.totalEligibleApartmentCount} occupied; ${result.previouslyProcessedApartmentCount} already had dues). Existing balances were preserved.`
          : `Generated ${month} dues for ${result.apartmentCount} occupied apartment(s).`
        : result.reason === 'already-generated' ? `${month} dues already cover all ${result.totalEligibleApartmentCount ?? result.apartmentCount ?? 0} eligible apartment(s); saved balances were preserved.`
          : result.reason === 'no-occupied-apartments' ? 'No apartments were occupied during this month.'
            : result.reason === 'legacy-expense-allocations' ? 'This month contains older per-expense allocations. No new monthly dues were created to avoid charging those costs twice.'
              : 'No eligible shared expenses were recorded for this month.');
    } catch (error) {
      setDuesGenerationError(true);
      setDuesGenerationMessage(error instanceof Error ? error.message : 'Monthly dues could not be generated.');
    } finally {
      setIsGeneratingDues(false);
    }
  };

  const handleGenerateMonthlyRent = async () => {
    if (!activeWorkspace?.id || isGeneratingRent) return;
    setIsGeneratingRent(true);
    setDuesGenerationMessage(null);
    try {
      const result = await buildingsService.generateMonthlyRent(activeWorkspace.id, billingMonth);
      setDuesGenerationMessage(result.generated
        ? `Generated ${billingMonth} rent bills for ${result.apartmentCount} rented apartment(s).`
        : result.reason === 'already-generated' ? `${billingMonth} rent bills were already generated; saved balances were preserved.`
          : 'No occupied apartments have a monthly rent configured.');
      await refreshBuildingData();
    } catch (error) {
      setDuesGenerationMessage(error instanceof Error ? error.message : 'Monthly rent bills could not be generated.');
    } finally {
      setIsGeneratingRent(false);
    }
  };

  const handleOpenEditExpense = (e: BuildingExpense) => {
    setEditExpenseTarget(e);
    setEditExpTitle(e.title);
    setEditExpAmount(e.amount);
    setEditExpDesc(e.description || '');
  };

  const handleEditExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editExpenseTarget) return;
    try {
      await updateBuildingExpense(editExpenseTarget.id, {
        title: editExpTitle,
        amount: editExpAmount,
        description: editExpDesc,
      });
      setEditExpenseTarget(null);
    } catch (error) {
      setExpenseError(error instanceof Error ? error.message : 'Contribution could not be updated.');
    }
  };

  const handleRecordPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContributionId) return;
    const amount = Number(paymentAmount);
    const selectedContribution = contributions.find((contribution) => contribution.id === selectedContributionId);
    if (!Number.isFinite(amount) || amount <= 0 || amount > (selectedContribution?.remainingBalance ?? selectedContribution?.totalDue ?? 0)) {
      setPaymentError('Enter a positive payment no greater than the remaining balance.');
      return;
    }
    setPaymentError(null);
    try {
      await recordPayment(selectedContributionId, {
        amount,
        paymentMethod,
        paidDate: paymentDate,
        referenceNumber: paymentRef,
      });
      setPaymentModalOpen(false);
      setSelectedContributionId('');
      setPaymentRef('');
    } catch (error) {
      setPaymentError(error instanceof Error ? error.message : 'Payment could not be recorded.');
    }
  };

  const openPaymentForContribution = (c: CommonContribution) => {
    setSelectedContributionId(c.id);
    setPaymentAmount((c.remainingBalance ?? c.totalDue).toFixed(2));
    setPaymentError(null);
    setPaymentModalOpen(true);
  };

  const filteredExpenses = buildingExpenses.filter((e) =>
    e.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    e.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredContributions = contributions.filter((c) =>
    (c.unitNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (c.ownerName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (c.purpose ?? '').toLowerCase().includes(searchTerm.toLowerCase())
  ).filter((c) => {
    const category = (c.category ?? '').toUpperCase();
    if (financialCategoryFilter === 'RENT') return category === 'RENT';
    if (financialCategoryFilter === 'UTILITIES') return category === 'WATER' || category === 'ELECTRICITY';
    if (financialCategoryFilter === 'SHARED') return ['MAINTENANCE', 'REPAIRS', 'CLEANING', 'COMMON_CONTRIBUTION'].includes(category);
    if (financialCategoryFilter === 'DUES') return category === 'MONTHLY DUES';
    return true;
  });

  const filteredPayments = payments.filter((p) =>
    (p.expenseTitle && p.expenseTitle.toLowerCase().includes(searchTerm.toLowerCase())) ||
    (p.apartmentNumber && p.apartmentNumber.toLowerCase().includes(searchTerm.toLowerCase())) ||
    p.method.toLowerCase().includes(searchTerm.toLowerCase())
  ).filter((p) => financialCategoryFilter === 'ALL' ||
    (financialCategoryFilter === 'RENT' && p.category?.toUpperCase() === 'RENT') ||
    (financialCategoryFilter === 'UTILITIES' && ['WATER', 'ELECTRICITY'].includes(p.category?.toUpperCase() ?? '')) ||
    (financialCategoryFilter === 'SHARED' && ['MAINTENANCE', 'REPAIRS', 'CLEANING', 'COMMON_CONTRIBUTION'].includes(p.category?.toUpperCase() ?? '')) ||
    (financialCategoryFilter === 'DUES' && p.category?.toUpperCase() === 'MONTHLY DUES'));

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
          {canCreateExpense && <Input aria-label="Billing month" type="month" value={billingMonth} onChange={(event) => setBillingMonth(event.target.value)} />}
          {canCreateExpense && <Button variant="outline" onClick={() => void handleGenerateMonthlyRent()} isLoading={isGeneratingRent}>Generate Monthly Rent</Button>}
          {canCreateExpense && <Button variant="outline" onClick={() => void handleGenerateMonthlyDues()} isLoading={isGeneratingDues}>Generate Monthly Dues</Button>}
          {canCreateExpense && (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => {
                setExpenseCategory('MAINTENANCE');
                setSelectedApartmentIds(units.filter((unit) => unit.status === 'OCCUPIED').map((unit) => unit.id));
                setExpenseError(null);
                setIsExpenseModalOpen(true);
              }}
            >
              Add Financial Record
            </Button>
          )}
        </div>
      </div>
    {duesGenerationMessage && <p role={duesGenerationError ? 'alert' : 'status'} className={`text-sm ${duesGenerationError ? 'text-rose-600 dark:text-rose-400' : 'text-[#234B3A] dark:text-[#8FAF9A]'}`}>{duesGenerationMessage}</p>}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#E7EFE8] dark:bg-[#354A3D] text-[#234B3A] dark:text-[#8FAF9A] flex items-center justify-center shrink-0">
            <DollarSign className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Shared Operating Costs
            </p>
            <h3 className="text-xl font-extrabold text-[#202B25] dark:text-[#F1F4F0]">
              TND {totalExpensesAmount.toFixed(2)}
            </h3>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-100/60 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 flex items-center justify-center shrink-0">
            <Receipt className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Total Billed (All Categories)
            </p>
            <h3 className="text-xl font-extrabold text-blue-700 dark:text-blue-400">
              TND {totalBilled.toFixed(2)}
            </h3>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100/60 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Payments Recorded (All Categories)
            </p>
            <h3 className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400">
              TND {totalPaid.toFixed(2)}
            </h3>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-100/60 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Outstanding (All Categories)
            </p>
            <h3 className="text-xl font-extrabold text-amber-700 dark:text-amber-400">
              TND {totalPending.toFixed(2)}
            </h3>
          </div>
        </Card>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-[#E3EAE4] dark:border-[#354A3D]">
        {!isResident && <button
          onClick={() => setActiveTab('EXPENSES')}
          className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors ${
            activeTab === 'EXPENSES'
              ? 'border-[#234B3A] dark:border-[#8FAF9A] text-[#234B3A] dark:text-[#8FAF9A]'
              : 'border-transparent text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25]'
          }`}
        >
          Building Expenses & Allocations ({buildingExpenses.length})
        </button>}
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

      {isWorkspaceDataLoading && <Card className="text-sm">Loading building financial records…</Card>}
      {!isWorkspaceDataLoading && financialLoadError && (
        <Card role="alert" className="flex items-center justify-between gap-3 text-sm text-rose-700">
          <span>{financialLoadError}</span>
          <Button variant="secondary" size="sm" onClick={() => void handleRetryFinancialLoad()} disabled={isRetryingFinancials}>
            {isRetryingFinancials ? 'Retrying…' : 'Retry'}
          </Button>
        </Card>
      )}
      {!isWorkspaceDataLoading && !financialLoadError && activeTab === 'CONTRIBUTIONS' && contributions.length === 0 && (
        <Card className="text-sm text-[#78847C]">No contributions apply to your apartments.</Card>
      )}
      {!isWorkspaceDataLoading && !financialLoadError && activeTab === 'CONTRIBUTIONS' && contributions.length > 0 && filteredContributions.length === 0 && (
        <Card className="text-sm text-[#78847C]">No contributions match your search.</Card>
      )}
      {!isWorkspaceDataLoading && !financialLoadError && activeTab === 'EXPENSES' && filteredExpenses.length === 0 && (
        <Card className="text-sm text-[#78847C]">No building expenses have been recorded.</Card>
      )}
      {!isWorkspaceDataLoading && !financialLoadError && activeTab === 'PAYMENTS' && filteredPayments.length === 0 && (
        <Card className="text-sm text-[#78847C]">No payment records are available.</Card>
      )}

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
                      TND {exp.amount.toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#202B25] dark:text-[#F1F4F0]">
                      {exp.contributionsCount == null ? 'Contribution count unavailable' : `${exp.contributionsCount} parcels`}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                      {exp.totalCollected == null ? 'Collection total unavailable' : `TND ${exp.totalCollected.toFixed(2)}`}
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
        <>
        <div className="flex flex-wrap gap-2" aria-label="Financial category filter">
          {([
            ['ALL', 'All categories'],
            ['RENT', 'Rent'],
            ['UTILITIES', 'Water & Electricity'],
            ['SHARED', 'Shared expenses'],
            ['DUES', 'Monthly dues'],
          ] as const).map(([value, label]) => (
            <Button key={value} variant={financialCategoryFilter === value ? 'primary' : 'ghost'} size="sm" onClick={() => setFinancialCategoryFilter(value)}>
              {label}
            </Button>
          ))}
        </div>
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F3F5F2]/70 dark:bg-[#1D2A23] text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
                <tr>
                  <th className="py-3 px-4">Unit #</th>
                  <th className="py-3 px-4">Purpose</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Billing Period / Due</th>
                  <th className="py-3 px-4">Title Deed Owner</th>
                  <th className="py-3 px-4">Required</th>
                  <th className="py-3 px-4">Paid</th>
                  <th className="py-3 px-4">Remaining</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Accounting Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {filteredContributions.map((c) => {
                  const isPaid = c.status === 'PAID' || c.status === 'RECORDED_PAID';
                  const isOverdue = c.status === 'OVERDUE';
                  const isPartial = c.status === 'PARTIALLY_PAID';
                  return (
                    <tr id={`calendar-contribution-${c.id}`} key={c.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 px-4 font-bold text-sm text-[#234B3A] dark:text-[#8FAF9A]">Unit #{c.unitNumber}</td>
                      <td className="py-3.5 px-4 text-xs">{c.purpose || 'Contribution'}</td>
                      <td className="py-3.5 px-4 text-xs"><Badge variant="neutral" size="sm">{(c.category || 'SHARED EXPENSE').replace(/_/g, ' ')}</Badge></td>
                      <td className="py-3.5 px-4 text-xs">{c.period || 'Period unavailable'}{c.dueDate ? ` · Due ${c.dueDate}` : ''}</td>
                      <td className="py-3.5 px-4 font-semibold text-xs text-[#202B25] dark:text-[#F1F4F0]">{c.ownerName || 'Owner unavailable'}</td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#78847C] dark:text-[#B1BDB4]">TND {c.totalDue.toFixed(2)}</td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#78847C] dark:text-[#B1BDB4]">TND {(c.amountPaid ?? 0).toFixed(2)}</td>
                      <td className="py-3.5 px-4 font-mono font-extrabold text-sm text-[#202B25] dark:text-[#F1F4F0]">TND {(c.remainingBalance ?? c.totalDue).toFixed(2)}</td>
                      <td className="py-3.5 px-4">
                        <Badge variant={isPaid ? 'success' : isOverdue ? 'danger' : isPartial ? 'warning' : 'neutral'} size="sm" dot>
                          {isPaid ? 'Paid' : isOverdue ? 'Overdue' : isPartial ? 'Partially Paid' : 'Unpaid'}
                        </Badge>
                        {c.recordedDate && <p className="text-[10px] text-[#78847C] dark:text-[#B1BDB4] mt-0.5">Reconciled {c.recordedDate}</p>}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {!isPaid && canRecordPayments ? <Button variant="secondary" size="sm" icon={<CreditCard className="w-3.5 h-3.5" />} onClick={() => openPaymentForContribution(c)}>Record Payment</Button> : <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Read only</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
        </>
      )}
      {/* TAB 3: Payment Tracking */}
      {activeTab === 'PAYMENTS' && (
        <>
        <div className="flex flex-wrap gap-2" aria-label="Payment category filter">
          {([
            ['ALL', 'All categories'],
            ['RENT', 'Rent'],
            ['UTILITIES', 'Water & Electricity'],
            ['SHARED', 'Shared expenses'],
            ['DUES', 'Monthly dues'],
          ] as const).map(([value, label]) => (
            <Button key={value} variant={financialCategoryFilter === value ? 'primary' : 'ghost'} size="sm" onClick={() => setFinancialCategoryFilter(value)}>
              {label}
            </Button>
          ))}
        </div>
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F3F5F2]/70 dark:bg-[#1D2A23] text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
                <tr>
                  <th className="py-3 px-4">Receipt #</th>
                  <th className="py-3 px-4">Unit</th>
                  <th className="py-3 px-4">Payer</th>
                  <th className="py-3 px-4">Associated Expense</th>
                  <th className="py-3 px-4">Category</th>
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
                    <td className="py-3.5 px-4 text-xs">{p.payerName || 'Payer unavailable'}</td>
                    <td className="py-3.5 px-4 text-xs text-[#202B25] dark:text-[#F1F4F0]">
                      {p.expenseTitle || 'Associated expense not provided'}
                    </td>
                    <td className="py-3.5 px-4 text-xs"><Badge variant="neutral" size="sm">{(p.category || '—').replace(/_/g, ' ')}</Badge></td>
                    <td className="py-3.5 px-4">
                      <Badge variant="neutral" size="sm">
                        {p.method.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                        {p.paymentDate || 'Date not provided'}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-extrabold text-sm text-emerald-700 dark:text-emerald-400 text-right">
                      TND {p.amount.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        </>
      )}

      {/* Create Building Expense Modal */}
      <Modal
        isOpen={isExpenseModalOpen}
        onClose={() => setIsExpenseModalOpen(false)}
        title="Add Building Financial Record"
        description="Record rent, an individual utility bill, or a shared maintenance, repair, or cleaning expense."
      >
        <form onSubmit={handleCreateExpense} className="space-y-4">
          <Input
            label={isIndividualBill ? 'Bill / Billing Period' : 'Shared Expense Title'}
            placeholder={expenseCategory === 'RENT' ? 'e.g. December 2026 rent' : expenseCategory === 'WATER' ? 'e.g. Water bill · December 2026' : expenseCategory === 'ELECTRICITY' ? 'e.g. Electricity bill · December 2026' : 'e.g. Elevator repair'}
            value={expenseTitle}
            onChange={(e) => setExpenseTitle(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label={isIndividualBill ? 'Apartment Amount (TND)' : 'Shared Expense Total (TND)'}
              type="number"
              step="0.01"
              value={expenseAmount}
              onChange={(e) => setExpenseAmount(e.target.value)}
              required
            />
            <Select
              label="Financial Category"
              value={expenseCategory}
              onChange={(e) => {
                const category = e.target.value;
                setExpenseCategory(category);
                if (['RENT', 'WATER', 'ELECTRICITY', 'MAINTENANCE', 'REPAIRS', 'CLEANING'].includes(category)) {
                  setSelectedApartmentIds([]);
                }
              }}
            >
              <option value="RENT">Rent</option>
              <option value="WATER">Individual water</option>
              <option value="ELECTRICITY">Individual electricity</option>
              <option value="MAINTENANCE">Maintenance</option>
              <option value="REPAIRS">Repairs</option>
              <option value="CLEANING">Cleaning</option>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label={isSharedExpense ? 'Expense Date' : 'Bill / Period Date'}
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              required
            />
          </div>

          {!isSharedExpense && <Input
            label="Payment Due Date for Units"
            type="date"
            value={expenseDueDate}
            onChange={(e) => setExpenseDueDate(e.target.value)}
          />}

          <Input
            label="Description & Invoicing Details"
            placeholder="e.g. Otis Elevator contract #2026-981"
            value={expenseDesc}
            onChange={(e) => setExpenseDesc(e.target.value)}
          />

          {isIndividualBill && <fieldset className="max-h-48 space-y-2 overflow-y-auto">
            <legend className="text-xs font-semibold">Apartment for this individual bill</legend>
            {units.map((unit) => (
              <label key={unit.id} className="flex items-center gap-2 text-xs">
                <input type="radio" name="individual-bill-apartment" checked={selectedApartmentIds.includes(unit.id)} onChange={() => {
                  setSelectedApartmentIds([unit.id]);
                  if (expenseCategory === 'RENT' && unit.monthlyRent != null) setExpenseAmount(unit.monthlyRent.toFixed(2));
                }} />
                <span>Apartment {unit.unitNumber} ? Floor {unit.floor} ? Monthly rent {unit.monthlyRent == null ? 'Not defined' : ('TND ' + unit.monthlyRent.toFixed(2))}</span>
              </label>
            ))}
          </fieldset>}
          {expenseError && <p role="alert" className="text-xs text-rose-600">{expenseError}</p>}

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsExpenseModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              {isSharedExpense ? 'Record Shared Expense' : 'Create Individual Bill'}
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
            label="Total Cost (TND)"
              type="number"
              step="0.01"
              value={editExpAmount}
              onChange={(e) => setEditExpAmount(parseFloat(e.target.value) || 0)}
              required
            />
            <p className="text-sm text-[#78847C]">Category: {editExpenseTarget?.category.replace(/_/g, ' ')}</p>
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
          {paymentError && <p role="alert" className="text-xs text-rose-600">{paymentError}</p>}
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Payment Amount (TND)"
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
              label="Receipt / Proof URL"
              placeholder="Receipt link or proof reference"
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
