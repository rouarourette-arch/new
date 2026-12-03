import React, { useState, useMemo } from 'react';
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

export const LivingExpensesPage: React.FC = () => {
  const { expenses, addExpense, updateExpense, deleteExpense, members, currentUser } = useData();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Form states
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<Expense['category']>('Groceries');
  const [paidById, setPaidById] = useState(currentUser.id);
  const [splitType, setSplitType] = useState<Expense['splitType']>('EQUAL');
  const [notes, setNotes] = useState('');

  // Selected participants & custom inputs
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [customShares, setCustomShares] = useState<Record<string, string>>({}); // memberId -> string (percentage or exact amount)
  const [formError, setFormError] = useState<string | null>(null);

  // Initialize form when opening modal for create or edit
  const openCreateModal = () => {
    setEditingExpense(null);
    setTitle('');
    setAmount('');
    setCategory('Groceries');
    setPaidById(currentUser.id);
    setSplitType('EQUAL');
    setNotes('');
    setParticipantIds(members.map((m) => m.userId));
    setCustomShares({});
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (exp: Expense) => {
    setEditingExpense(exp);
    setTitle(exp.title);
    setAmount(String(exp.amount));
    setCategory(exp.category);
    setPaidById(exp.paidById);
    setSplitType(exp.splitType || 'EQUAL');
    setNotes(exp.notes || '');

    const currentPartIds = exp.splitWith.map((sw) => sw.memberId);
    setParticipantIds(currentPartIds.length > 0 ? currentPartIds : members.map((m) => m.userId));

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
        const m = members.find((mem) => mem.userId === id);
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
        const m = members.find((mem) => mem.userId === id);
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
        const m = members.find((mem) => mem.userId === id);
        const exact = parseFloat(customShares[id]) || 0;
        return {
          memberId: id,
          memberName: m?.name ?? 'Member unavailable',
          shareAmount: Math.round(exact * 100) / 100,
        };
      });
    }

    return [];
  }, [amount, splitType, participantIds, customShares, members]);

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
          `Sum of participant shares ($${totalAllocated.toFixed(2)}) must match expense amount ($${numAmount.toFixed(2)}). Difference: $${(numAmount - totalAllocated).toFixed(2)}`
        );
        return;
      }
    }

    const payer = members.find((m) => m.userId === paidById);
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
        });
      }

      setIsModalOpen(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Expense could not be saved.');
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

  return (
    <div className="space-y-6">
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
              ${totalSpent.toFixed(2)}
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
              ${(totalSpent / (members.length || 1)).toFixed(2)}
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
                  <td className="py-3.5 px-4 font-mono font-extrabold text-sm text-[#202B25] dark:text-[#F1F4F0]">
                    ${exp.amount.toFixed(2)}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {exp.splitWith.map((s, idx) => (
                        <span
                          key={idx}
                          className={`text-[10px] px-2 py-0.5 rounded-md font-mono ${
                            s.settled
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                          }`}
                          title={`${s.memberName}: $${s.shareAmount.toFixed(2)} (${s.settled ? 'Settled' : 'Pending'})`}
                        >
                          {s.memberName.split(' ')[0]}: ${s.shareAmount.toFixed(2)}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4] whitespace-nowrap">
                    {exp.date}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => openEditModal(exp)}
                        className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 p-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                        title="Edit expense"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(exp.id)}
                        className="text-red-500 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                        title="Delete expense entry"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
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
              label="Total Cost ($)"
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
              {members.map((m) => (
                <option key={m.id} value={m.userId || m.id}>
                  {m.name} ({m.unitOrRoom || 'Roommate'})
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
              <option value="EXACT">Custom Exact Amount ($)</option>
            </Select>
          </div>

          {/* Participant Selection & Split Share Inputs */}
          <div className="space-y-2 pt-2 border-t border-[#E3EAE4] dark:border-[#354A3D]">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#202B25] dark:text-[#F1F4F0]">
                Split Participants ({participantIds.length} of {members.length} selected)
              </label>
              <span className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                Allocated: ${totalAllocated.toFixed(2)} / ${parseFloat(amount) || 0}
              </span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {members.map((m) => {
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
                            <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">$</span>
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
                          ${(currentShare?.shareAmount || 0).toFixed(2)}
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
            <Button variant="primary" type="submit">
              {editingExpense ? 'Save Changes' : 'Save to Ledger'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
