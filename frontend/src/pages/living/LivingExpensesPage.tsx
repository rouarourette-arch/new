import React, { useState, useMemo, useRef } from 'react';
import {
  Receipt,
  Plus,
  Filter,
  DollarSign,
  PieChart,
  Users,
  Calendar,
  Trash2,
  Edit2,
  CheckCircle2,
  Clock,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { Expense } from '../../types';
import { livingService } from '../../services/livingService';
import { formatTnd } from '../../services/currency';

export const isEligibleExpenseMember = (m: { status?: string; role?: string }): boolean => {
  if (m.status !== 'ACTIVE') return false;
  const roleUpper = (m.role || '').toUpperCase();
  if (roleUpper === 'PROVIDER') return false;
  return (
    roleUpper === 'OWNER' ||
    roleUpper === 'WORKSPACE_OWNER' ||
    roleUpper === 'ROOMMATE'
  );
};

export const LivingExpensesPage: React.FC = () => {
  const { expenses, addExpense, updateExpense, deleteExpense, refreshLivingExpenses, members, currentUser, activeWorkspace } = useData();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const savingExpenseRef = useRef(false);
  const creationRequestIdRef = useRef<string | null>(null);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Form states
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<Expense['category']>('Groceries');
  const [paidById, setPaidById] = useState(currentUser?.id ?? '');
  const [splitType, setSplitType] = useState<Expense['splitType']>('EQUAL');
  const [notes, setNotes] = useState('');

  // Selected participants & custom inputs
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [customShares, setCustomShares] = useState<Record<string, string>>({}); // memberId -> string (percentage or exact amount)
  const [formError, setFormError] = useState<string | null>(null);
  const [paymentShare, setPaymentShare] = useState<{ expense: Expense; share: Expense['splitWith'][number] } | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState(false);

  // Eligible household members for shared expenses (OWNER, ROOMMATE only; ACTIVE only; exclude PROVIDER)
  const eligibleMembers = useMemo(() => {
    return members.filter(isEligibleExpenseMember);
  }, [members]);

  // Initialize form when opening modal for create or edit
  const openCreateModal = () => {
    creationRequestIdRef.current = globalThis.crypto?.randomUUID?.() ?? null;
    setEditingExpense(null);
    setTitle('');
    setAmount('');
    setCategory('Groceries');
    const defaultPayer =
      eligibleMembers.find((m) => m.userId === currentUser?.id) ||
      eligibleMembers[0];
    setPaidById(defaultPayer?.userId ?? '');
    setSplitType('EQUAL');
    setNotes('');
    setParticipantIds(
      eligibleMembers.map((m) => m.userId).filter(Boolean) as string[]
    );
    setCustomShares({});
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (exp: Expense) => {
    setEditingExpense(exp);
    setTitle(exp.title);
    setAmount(String(exp.amount));
    setCategory(exp.category);

    const existingPayer = eligibleMembers.find((m) => m.userId === exp.paidById);
    setPaidById(
      existingPayer?.userId ??
        (eligibleMembers.some((m) => m.userId === exp.paidById)
          ? exp.paidById
          : eligibleMembers[0]?.userId ?? '')
    );
    setSplitType(exp.splitType || 'EQUAL');
    setNotes(exp.notes || '');

    const currentPartIds = exp.splitWith
      .map((sw) => sw.memberId)
      .filter((id) => eligibleMembers.some((m) => m.userId === id));

    setParticipantIds(
      currentPartIds.length > 0
        ? currentPartIds
        : (eligibleMembers.map((m) => m.userId).filter(Boolean) as string[])
    );

    const initialShares: Record<string, string> = {};
    exp.splitWith.forEach((sw) => {
      if (exp.splitType === 'PERCENTAGE') {
        const pct = exp.amount > 0 ? Math.round((sw.shareAmount / exp.amount) * 100) : 0;
        initialShares[sw.memberId] = String(pct);
      } else {
        initialShares[sw.memberId] = String(sw.shareAmount);
      }
    });
    setCustomShares(initialShares);
    setFormError(null);
    setIsModalOpen(true);
  };

  const toggleParticipant = (memberId: string) => {
    setParticipantIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  // Calculated shares preview
  const calculatedBreakdown = useMemo(() => {
    const numAmount = parseFloat(amount) || 0;
    if (numAmount <= 0 || participantIds.length === 0) return [];

    if (splitType === 'EQUAL') {
      const share = Math.round((numAmount / participantIds.length) * 100) / 100;
      let remainder = Math.round((numAmount - share * participantIds.length) * 100) / 100;

      return participantIds.map((id, index) => {
        const m =
          eligibleMembers.find((mem) => mem.userId === id) ||
          members.find((mem) => mem.userId === id);
        // Add residual penny to first participant to guarantee penny-exact reconciliation
        const finalShare = index === 0 ? share + remainder : share;
        return {
          memberId: id,
          memberName: m?.name ?? 'Member unavailable',
          shareAmount: Math.round(finalShare * 100) / 100,
        };
      });
    }

    if (splitType === 'PERCENTAGE') {
      return participantIds.map((id) => {
        const m =
          eligibleMembers.find((mem) => mem.userId === id) ||
          members.find((mem) => mem.userId === id);
        const pct = parseFloat(customShares[id]) || 0;
        const shareAmount = Math.round(((numAmount * pct) / 100) * 100) / 100;
        return {
          memberId: id,
          memberName: m?.name ?? 'Member unavailable',
          shareAmount,
        };
      });
    }

    if (splitType === 'EXACT') {
      return participantIds.map((id) => {
        const m =
          eligibleMembers.find((mem) => mem.userId === id) ||
          members.find((mem) => mem.userId === id);
        const exact = parseFloat(customShares[id]) || 0;
        return {
          memberId: id,
          memberName: m?.name ?? 'Member unavailable',
          shareAmount: Math.round(exact * 100) / 100,
        };
      });
    }

    return [];
  }, [amount, splitType, participantIds, customShares, eligibleMembers, members]);

  // Total allocated shares
  const totalAllocated = useMemo(() => {
    return calculatedBreakdown.reduce((sum, item) => sum + item.shareAmount, 0);
  }, [calculatedBreakdown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const numAmount = parseFloat(amount);

    if (!title.trim()) {
      setFormError('Please enter an expense title.');
      return;
    }
    if (isNaN(numAmount) || numAmount <= 0) {
      setFormError('Please enter a valid positive expense amount.');
      return;
    }
    if (participantIds.length === 0) {
      setFormError('Please select at least one participant for the split.');
      return;
    }

    if (splitType === 'PERCENTAGE') {
      const totalPct = participantIds.reduce((sum, id) => sum + (parseFloat(customShares[id]) || 0), 0);
      if (Math.abs(totalPct - 100) > 0.5) {
        setFormError(`Total percentage must equal 100% (currently ${totalPct.toFixed(1)}%).`);
        return;
      }
    }

    if (splitType === 'EXACT') {
      const diff = Math.abs(totalAllocated - numAmount);
      if (diff > 0.05) {
        setFormError(
          `Sum of participant shares (${formatTnd(totalAllocated)}) must match expense amount (${formatTnd(numAmount)}). Difference: ${formatTnd(numAmount - totalAllocated)}`
        );
        return;
      }
    }

    const payer = eligibleMembers.find((m) => m.userId === paidById);
    if (!payer) {
      setFormError('Select an active workspace member as the payer.');
      return;
    }

    const splitWith = calculatedBreakdown.map((item) => ({
      memberId: item.memberId,
      memberName: item.memberName,
      shareAmount: item.shareAmount,
      settled: item.memberId === payer.userId,
    }));

    if (savingExpenseRef.current) return;
    savingExpenseRef.current = true;
    setIsSavingExpense(true);
    try {
      if (editingExpense) {
        await updateExpense(editingExpense.id, {
        title: title.trim(),
        category,
        amount: numAmount,
        paidById: payer.userId,
        paidByName: payer.name,
        splitType,
        splitWith,
        notes: notes.trim(),
        });
      } else {
        await addExpense({
        title: title.trim(),
        category,
        amount: numAmount,
        paidById: payer.userId,
        paidByName: payer.name,
        date: new Date().toISOString().slice(0, 10),
        splitType,
        splitWith,
        notes: notes.trim(),
        creationRequestId: creationRequestIdRef.current ?? undefined,
        });
        creationRequestIdRef.current = null;
      }

      setIsModalOpen(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Expense could not be saved.');
    } finally {
      savingExpenseRef.current = false;
      setIsSavingExpense(false);
    }
  };

  const handleDelete = (id: string) => {
    if (window.confirm('Are you sure you want to delete this expense? Any linked debts will be reversed.')) {
      deleteExpense(id);
    }
  };

  const filteredExpenses = expenses.filter((e) => {
    return selectedCategory === 'ALL' || e.category === selectedCategory;
  });

  const totalSpent = expenses.reduce((acc, curr) => acc + curr.amount, 0);
  const canEditAllExpenses = activeWorkspace?.permissions?.includes('expenses:edit_all') === true;
  const canEditOwnExpenses = activeWorkspace?.permissions?.includes('expenses:edit_own') === true;
  const canRecordPayments =
    activeWorkspace?.permissions?.includes('payments:record') === true &&
    ['OWNER', 'WORKSPACE_OWNER', 'ROOMMATE'].includes(activeWorkspace?.role ?? '');
  const canDeleteExpenses = ['OWNER', 'WORKSPACE_OWNER'].includes(activeWorkspace?.role ?? '');

  const submitOwnSharePayment = async () => {
    if (!paymentShare?.share.debtId || !activeWorkspace?.id) return;
    setPaymentError(null);
    setIsPaying(true);
    try {
      await livingService.recordSettlement(activeWorkspace.id, paymentShare.share.debtId, {
        amount: paymentShare.share.remainingAmount ?? paymentShare.share.shareAmount,
        method: paymentMethod,
        note: `Payment for "${paymentShare.expense.title}"`,
        settlementDate: new Date().toISOString().slice(0, 10),
      });
      await refreshLivingExpenses();
      setPaymentSuccess('Payment submitted. Your debt balance will change after the creditor confirms it.');
      setPaymentShare(null);
    } catch (error: any) {
      setPaymentError(error?.response?.data?.message || error?.message || 'Payment could not be recorded.');
    } finally {
      setIsPaying(false);
    }
  };

  const getExpenseCreatorName = (expense: Expense) => {
    if (expense.createdByName?.trim()) return expense.createdByName;
    if (!expense.createdById) return 'Unknown creator';
    return members.find((member) => member.userId === expense.createdById)?.name ?? 'Unknown creator';
  };

  return (
    <div className="space-y-6">
      {paymentSuccess && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">{paymentSuccess}</p>}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Shared Expenses & Splits Ledger
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Log household receipts, calculate fair equal or weighted splits, and track internal debt shares
          </p>
        </div>
        <Button
          variant="primary"
          icon={<Plus className="w-4 h-4" />}
          onClick={openCreateModal}
        >
          Add Shared Expense
        </Button>
      </div>

      {/* Overview Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#E7EFE8] dark:bg-[#354A3D] text-[#234B3A] dark:text-[#8FAF9A] flex items-center justify-center shrink-0">
            <DollarSign className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Total Recorded Expenses
            </p>
            <h3 className="text-2xl font-extrabold text-[#202B25] dark:text-[#F1F4F0]">
              {formatTnd(totalSpent)}
            </h3>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#E7EFE8] dark:bg-[#354A3D] text-[#234B3A] dark:text-[#8FAF9A] flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Your Average Share
            </p>
            <h3 className="text-2xl font-extrabold text-[#202B25] dark:text-[#F1F4F0]">
              {formatTnd(totalSpent / (members.length || 1))}
            </h3>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#fbf4ea] dark:bg-[#3f3123] text-[#D9A66F] flex items-center justify-center shrink-0">
            <Receipt className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Active Transactions
            </p>
            <h3 className="text-2xl font-extrabold text-[#202B25] dark:text-[#F1F4F0]">
              {expenses.length} Records
            </h3>
          </div>
        </Card>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between gap-3">
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0] py-2 px-3 outline-none"
        >
          <option value="ALL">All Categories ({expenses.length})</option>
          <option value="Groceries">Groceries</option>
          <option value="Utilities">Utilities</option>
          <option value="Supplies">Supplies</option>
          <option value="Maintenance">Maintenance</option>
          <option value="Entertainment">Entertainment</option>
          <option value="Other">Other</option>
        </select>
        <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
          Showing {filteredExpenses.length} entries
        </span>
      </div>

      {/* Ledger Table Card */}
      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F3F5F2]/70 dark:bg-[#1D2A23] text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
              <tr>
                <th className="py-3 px-4">Expense Details</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Paid By</th>
                <th className="py-3 px-4">Created By</th>
                <th className="py-3 px-4">Total Amount</th>
                <th className="py-3 px-4">Split Breakdown</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {filteredExpenses.map((exp) => (
                <tr key={exp.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                  <td className="py-3.5 px-4">
                    <p className="font-bold text-sm text-[#202B25] dark:text-[#F1F4F0]">
                      {exp.title}
                    </p>
                    <Badge variant={exp.paymentStatus === 'PAID' ? 'success' : exp.paymentStatus === 'PARTIALLY_PAID' ? 'warning' : 'neutral'} size="sm">
                      {exp.paymentStatus ?? 'UNPAID'}
                    </Badge>
                    {exp.notes && (
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
                        {exp.notes}
                      </p>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <Badge variant="primary" size="sm">
                      {exp.category}
                    </Badge>
                  </td>
                  <td className="py-3.5 px-4 font-medium text-xs text-[#202B25] dark:text-[#F1F4F0]">
                    {exp.paidByName}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#202B25] dark:text-[#F1F4F0]">
                    {getExpenseCreatorName(exp)}
                  </td>
                  <td className="py-3.5 px-4 font-mono font-extrabold text-sm text-[#202B25] dark:text-[#F1F4F0]">
                    {formatTnd(exp.amount)}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {exp.splitWith.map((s) => {
                        const name = s.memberName || members.find((member) => member.userId === s.memberId)?.name || 'Member';
                        const status = s.paymentStatus ?? (s.settled ? 'PAID' : 'UNPAID');
                        const ownOutstandingShare = canRecordPayments && s.memberId === currentUser?.id && !!s.debtId && status !== 'PAID';
                        return (
                          <div key={s.memberId} className="flex flex-col rounded-md bg-[#F3F5F2] dark:bg-[#1D2A23] px-2 py-1 text-[10px]">
                            <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{name}: {formatTnd(s.shareAmount)} · {status}</span>
                            {s.remainingAmount != null && s.remainingAmount > 0 && <span className="text-amber-700 dark:text-amber-300">Remaining {formatTnd(s.remainingAmount)}</span>}
                            {ownOutstandingShare && (
                              <button type="button" onClick={() => { setPaymentShare({ expense: exp, share: s }); setPaymentError(null); }} className="mt-1 font-semibold text-emerald-700 dark:text-emerald-300 text-left hover:underline">
                                Mark as Paid
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4] whitespace-nowrap">
                    {exp.date}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {(canEditAllExpenses || (canEditOwnExpenses && exp.createdById === currentUser?.id)) && (
                        <button
                          onClick={() => openEditModal(exp)}
                          className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 p-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                          title="Edit expense"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      )}
                      {canDeleteExpenses && (
                        <button
                          onClick={() => handleDelete(exp.id)}
                          className="text-red-500 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                          title="Delete expense entry"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add / Edit Expense Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingExpense ? 'Edit Shared Expense' : 'Record Shared Household Expense'}
        description="Configure expense details, select participants, and calculate penny-exact split shares"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="flex items-center gap-2 p-3 text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <Input
            label="Expense Title / Merchant"
            placeholder="e.g. Trader Joe's Supplies & Pantry"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Total Cost (TND)"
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
              <option value="Groceries">Groceries</option>
              <option value="Utilities">Utilities</option>
              <option value="Supplies">Supplies</option>
              <option value="Maintenance">Maintenance</option>
              <option value="Entertainment">Entertainment</option>
              <option value="Other">Other</option>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Paid By"
              value={paidById}
              onChange={(e) => setPaidById(e.target.value)}
            >
              {eligibleMembers.map((m) => (
                <option key={m.id} value={m.userId || m.id}>
                  {m.name || m.email} ({m.role === 'WORKSPACE_OWNER' || m.role === 'OWNER' ? 'Owner' : 'Roommate'})
                </option>
              ))}
            </Select>

            <Select
              label="Splitting Method"
              value={splitType}
              onChange={(e) => setSplitType(e.target.value as any)}
            >
              <option value="EQUAL">Equal Split (1 / N)</option>
              <option value="PERCENTAGE">Custom Percentage (%)</option>
              <option value="EXACT">Custom Exact Amount (TND)</option>
            </Select>
          </div>

          {/* Participant Selection & Split Share Inputs */}
          <div className="space-y-2 pt-2 border-t border-[#E3EAE4] dark:border-[#354A3D]">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#202B25] dark:text-[#F1F4F0]">
                Split Participants ({participantIds.length} of {eligibleMembers.length} selected)
              </label>
              <span className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                Allocated: {formatTnd(totalAllocated)} / {formatTnd(parseFloat(amount) || 0)}
              </span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {eligibleMembers.map((m) => {
                const isSelected = participantIds.includes(m.userId);
                const currentShare = calculatedBreakdown.find((b) => b.memberId === m.userId);

                return (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between p-2.5 rounded-xl border transition-colors ${
                      isSelected
                        ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                        : 'bg-black/[0.01] dark:bg-white/[0.01] border-[#E3EAE4] dark:border-[#354A3D] opacity-60'
                    }`}
                  >
                    <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleParticipant(m.userId)}
                        className="rounded border-[#E3EAE4] text-[#234B3A] focus:ring-[#234B3A]"
                      />
                      <span>{m.name}</span>
                    </label>

                    {isSelected && (
                      <div className="flex items-center gap-2">
                        {splitType === 'PERCENTAGE' && (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step="1"
                              min="0"
                              max="100"
                              placeholder="%"
                              value={customShares[m.userId] ?? ''}
                              onChange={(e) =>
                                setCustomShares({ ...customShares, [m.userId]: e.target.value })
                              }
                              className="w-16 px-2 py-1 text-xs text-right rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] bg-white dark:bg-[#202B25] font-mono outline-none"
                            />
                            <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">%</span>
                          </div>
                        )}

                        {splitType === 'EXACT' && (
                          <div className="flex items-center gap-1">
                            <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">TND</span>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              placeholder="0.00"
                              value={customShares[m.userId] ?? ''}
                              onChange={(e) =>
                                setCustomShares({ ...customShares, [m.userId]: e.target.value })
                              }
                              className="w-20 px-2 py-1 text-xs text-right rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] bg-white dark:bg-[#202B25] font-mono outline-none"
                            />
                          </div>
                        )}

                        <span className="text-xs font-mono font-bold text-[#234B3A] dark:text-[#8FAF9A] min-w-[65px] text-right">
                          {formatTnd(currentShare?.shareAmount || 0)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <Input
            label="Notes or Memo (Optional)"
            placeholder="e.g. Receipt verified, paid with debit card"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSavingExpense}>
              {isSavingExpense ? 'Saving...' : editingExpense ? 'Save Changes' : 'Save to Ledger'}
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        isOpen={paymentShare !== null}
        onClose={() => !isPaying && setPaymentShare(null)}
        title="Mark your share as paid"
        description={paymentShare ? `${paymentShare.expense.title} · Remaining ${formatTnd(paymentShare.share.remainingAmount ?? paymentShare.share.shareAmount)}` : undefined}
        footer={(
          <>
            <Button variant="ghost" disabled={isPaying} onClick={() => setPaymentShare(null)}>Cancel</Button>
            <Button variant="primary" disabled={isPaying} onClick={submitOwnSharePayment}>{isPaying ? 'Recording…' : 'Confirm Payment'}</Button>
          </>
        )}
      >
        <div className="space-y-4">
          {paymentError && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{paymentError}</div>}
          <Select label="Payment method" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)} options={[
            { value: 'CASH', label: 'Cash' },
            { value: 'BANK_TRANSFER', label: 'Bank transfer' },
            { value: 'CARD', label: 'Card' },
            { value: 'OTHER', label: 'Other' },
          ]} />
          <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">This records the remaining share amount against your own debt.</p>
        </div>
      </Modal>
    </div>
  );
};
