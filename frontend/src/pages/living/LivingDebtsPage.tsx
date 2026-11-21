import React, { useState, useEffect, useCallback } from 'react';
import {
  Scale,
  Plus,
  ArrowRight,
  CheckCircle2,
  Clock,
  ShieldCheck,
  AlertCircle,
  Users,
  FileCheck2,
  DollarSign,
  Receipt,
  RefreshCw,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { livingService } from '../../services/livingService';
import { InternalSettlement } from '../../types';

interface RelationalDebt {
  id: string;
  amount: number;
  remainingAmount: number;
  status: 'PENDING' | 'PARTIALLY_PAID' | 'PAID';
  debtorId: string;
  debtor?: { id: string; fullName: string; email: string };
  creditorId: string;
  creditor?: { id: string; fullName: string; email: string };
  expense?: { id: string; title: string; amount: number; expenseDate: string };
  settlements?: any[];
}

export const LivingDebtsPage: React.FC = () => {
  const { expenses, members, activeWorkspace, currentUser } = useData();
  const [debts, setDebts] = useState<RelationalDebt[]>([]);
  const [settlementsList, setSettlementsList] = useState<InternalSettlement[]>([]);
  const [backendSummary, setBackendSummary] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Settlement Form state
  const [selectedDebtId, setSelectedDebtId] = useState<string>('');
  const [settleAmount, setSettleAmount] = useState<string>('');
  const [settleMethod, setSettleMethod] = useState<string>('CASH');
  const [settleNote, setSettleNote] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadDebtsData = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setIsLoading(true);
    try {
      const [fetchedDebts, fetchedSettlements, fetchedSummary] = await Promise.all([
        livingService.getDebts(activeWorkspace.id).catch(() => []),
        livingService.getSettlements(activeWorkspace.id).catch(() => []),
        livingService.getDebtsSummary(activeWorkspace.id).catch(() => null),
      ]);
      setDebts(fetchedDebts || []);
      setSettlementsList(fetchedSettlements || []);
      setBackendSummary(fetchedSummary);
    } catch (err) {
      console.warn('Failed to load relational debts:', err);
    } finally {
      setIsLoading(false);
    }
  }, [activeWorkspace?.id]);

  useEffect(() => {
    loadDebtsData();
  }, [loadDebtsData, expenses]);

  const openSettleModal = (debt?: RelationalDebt) => {
    setFormError(null);
    if (debt) {
      setSelectedDebtId(debt.id);
      setSettleAmount(String(debt.remainingAmount || debt.amount));
      setSettleNote(`Settlement for "${debt.expense?.title || 'Shared Expense'}"`);
    } else {
      const firstActive = debts.find((d) => d.status !== 'PAID');
      setSelectedDebtId(firstActive?.id || (debts[0]?.id ?? ''));
      setSettleAmount(firstActive ? String(firstActive.remainingAmount) : '');
      setSettleNote('Mutual repayment');
    }
    setSettleMethod('CASH');
    setIsModalOpen(true);
  };

  const handleRecordSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const num = parseFloat(settleAmount);

    if (isNaN(num) || num <= 0) {
      setFormError('Please enter a valid repayment amount.');
      return;
    }

    if (!selectedDebtId) {
      setFormError('Please select a debt record to settle.');
      return;
    }

    const targetDebt = debts.find((d) => d.id === selectedDebtId);
    if (targetDebt && num > (targetDebt.remainingAmount ?? targetDebt.amount)) {
      setFormError(
        `Repayment amount ($${num.toFixed(2)}) cannot exceed remaining balance ($${(targetDebt.remainingAmount ?? targetDebt.amount).toFixed(2)}).`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await livingService.recordSettlement(activeWorkspace.id, selectedDebtId, {
        amount: num,
        method: settleMethod,
        note: settleNote.trim() || 'Internal debt settlement',
        settlementDate: new Date().toISOString().slice(0, 10),
      });
      setIsModalOpen(false);
      await loadDebtsData();
    } catch (err: any) {
      setFormError(err?.response?.data?.message || err?.message || 'Failed to record settlement');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Member balances derived from relational database summary or fallback calculation
  const netBalances = members.map((m) => {
    // If backend has summary items
    if (backendSummary?.balances && Array.isArray(backendSummary.balances)) {
      const match = backendSummary.balances.find(
        (b: any) => b.userId === m.userId || b.id === m.id || b.fullName === m.name
      );
      if (match) {
        const net = Number(match.netBalance || match.balance || 0);
        return {
          name: m.name,
          balance: Math.round(net * 100) / 100,
          status: net >= 0 ? 'Owed' : 'Owes',
        };
      }
    }

    // Dynamic relational calculation from active debts
    let owedToMember = 0;
    let owesByMember = 0;

    debts.forEach((d) => {
      const rem = Number(d.remainingAmount ?? d.amount);
      if (d.creditorId === m.userId || d.creditor?.fullName === m.name) {
        owedToMember += rem;
      }
      if (d.debtorId === m.userId || d.debtor?.fullName === m.name) {
        owesByMember += rem;
      }
    });

    const net = owedToMember - owesByMember;
    return {
      name: m.name,
      balance: Math.round(net * 100) / 100,
      status: net >= 0 ? 'Owed' : 'Owes',
    };
  });

  const totalOutstanding = debts
    .filter((d) => d.status !== 'PAID')
    .reduce((sum, d) => sum + Number(d.remainingAmount ?? d.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Debts, Balances & Internal Settlement Hub
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Relational PostgreSQL ledger reconciliation and mutual debt records for {activeWorkspace.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            icon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={loadDebtsData}
          >
            Refresh Ledger
          </Button>
          <Button
            variant="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => openSettleModal()}
          >
            Record Settlement
          </Button>
        </div>
      </div>

      {/* Compliance Notice: Internal Records Only */}
      <div className="p-4 rounded-2xl bg-[#E7EFE8]/70 dark:bg-[#354A3D]/40 border border-[#234B3A]/15 dark:border-[#8FAF9A]/20 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h2 className="text-xs font-bold text-[#202B25] dark:text-[#F1F4F0]">
            Relational Financial Ledger Specification
          </h2>
          <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] leading-relaxed">
            All debts are stored in PostgreSQL relational records mapped to shared expenses. Recording repayments updates outstanding debt balances down to zero and marks expense shares as settled.
          </p>
        </div>
      </div>

      {/* Calculated Household Balances */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {netBalances.map((item, idx) => (
          <Card key={idx} className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4]">
                {item.name}
              </span>
              <Badge
                variant={item.balance >= 0 ? 'success' : 'warning'}
                size="sm"
              >
                {item.status}
              </Badge>
            </div>
            <h3
              className={`text-2xl font-extrabold ${
                item.balance >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {item.balance >= 0 ? `+$${item.balance.toFixed(2)}` : `-$${Math.abs(item.balance).toFixed(2)}`}
            </h3>
            <p className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
              {item.balance >= 0 ? 'Gets back from household' : 'Owes to roommates'}
            </p>
          </Card>
        ))}
      </div>

      {/* Active Relational Debts Ledger */}
      <Card padding="none" className="overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
            <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
              Active Debt Ledger ({debts.filter((d) => d.status !== 'PAID').length} Outstanding)
            </h2>
          </div>
          <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
            Total Outstanding: ${totalOutstanding.toFixed(2)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F3F5F2]/70 dark:bg-[#1D2A23] text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
              <tr>
                <th className="py-3 px-4">Debtor (Owes)</th>
                <th className="py-3 px-4">Creditor (Owed To)</th>
                <th className="py-3 px-4">Expense Origin</th>
                <th className="py-3 px-4">Original Amount</th>
                <th className="py-3 px-4">Remaining Balance</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {debts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-[#78847C] dark:text-[#B1BDB4]">
                    No debt records found. Record a shared expense with a split to generate relational debts.
                  </td>
                </tr>
              ) : (
                debts.map((d) => {
                  const debtorName = d.debtor?.fullName || members.find((m) => m.userId === d.debtorId)?.name || 'Debtor';
                  const creditorName = d.creditor?.fullName || members.find((m) => m.userId === d.creditorId)?.name || 'Creditor';
                  const isPaid = d.status === 'PAID';

                  return (
                    <tr key={d.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-xs text-[#202B25] dark:text-[#F1F4F0]">
                        {debtorName}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-xs text-[#202B25] dark:text-[#F1F4F0]">
                        {creditorName}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                        {d.expense?.title || 'Shared Expense'}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#78847C] dark:text-[#B1BDB4]">
                        ${Number(d.amount).toFixed(2)}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-sm text-[#202B25] dark:text-[#F1F4F0]">
                        ${Number(d.remainingAmount ?? d.amount).toFixed(2)}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge
                          variant={isPaid ? 'success' : d.status === 'PARTIALLY_PAID' ? 'warning' : 'neutral'}
                          size="sm"
                          dot
                        >
                          {d.status}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {!isPaid ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openSettleModal(d)}
                          >
                            Settle Debt
                          </Button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Paid</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Settlements History Table */}
      <Card padding="none" className="overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
            <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
              Settlement Payments History ({settlementsList.length})
            </h2>
          </div>
          <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
            Confirmed Relational Repayments
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F3F5F2]/70 dark:bg-[#1D2A23] text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
              <tr>
                <th className="py-3 px-4">Reimbursed By</th>
                <th className="py-3 px-4">Paid To</th>
                <th className="py-3 px-4">Repayment Amount</th>
                <th className="py-3 px-4">Memo / Method</th>
                <th className="py-3 px-4">Date Recorded</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {settlementsList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs text-[#78847C] dark:text-[#B1BDB4]">
                    No settlement repayments recorded yet.
                  </td>
                </tr>
              ) : (
                settlementsList.map((set) => (
                  <tr key={set.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                    <td className="py-3.5 px-4 font-semibold text-xs text-[#202B25] dark:text-[#F1F4F0]">
                      {set.fromMemberName}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-xs text-[#202B25] dark:text-[#F1F4F0]">
                      {set.toMemberName}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-sm text-[#234B3A] dark:text-[#8FAF9A]">
                      ${set.amount.toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                      {set.note || 'Mutual settlement'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4] whitespace-nowrap">
                      {set.date}
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge
                        variant="success"
                        size="sm"
                        dot
                      >
                        RECORDED
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Record Settlement Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Record Debt Settlement Repayment"
        description="Reconcile an outstanding relational debt with a cash, wire, or transfer repayment"
      >
        <form onSubmit={handleRecordSettlement} className="space-y-4">
          {formError && (
            <div className="flex items-center gap-2 p-3 text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <Select
            label="Select Debt to Settle"
            value={selectedDebtId}
            onChange={(e) => {
              setSelectedDebtId(e.target.value);
              const d = debts.find((item) => item.id === e.target.value);
              if (d) {
                setSettleAmount(String(d.remainingAmount ?? d.amount));
              }
            }}
          >
            <option value="">-- Choose an active debt --</option>
            {debts
              .filter((d) => d.status !== 'PAID')
              .map((d) => {
                const debtor = d.debtor?.fullName || 'Roommate';
                const creditor = d.creditor?.fullName || 'Creditor';
                const rem = Number(d.remainingAmount ?? d.amount).toFixed(2);
                return (
                  <option key={d.id} value={d.id}>
                    {debtor} owes {creditor} - ${rem} ({d.expense?.title || 'Expense'})
                  </option>
                );
              })}
          </Select>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Repayment Amount ($)"
              type="number"
              step="0.01"
              placeholder="0.00"
              value={settleAmount}
              onChange={(e) => setSettleAmount(e.target.value)}
              required
            />

            <Select
              label="Payment Method"
              value={settleMethod}
              onChange={(e) => setSettleMethod(e.target.value)}
            >
              <option value="CASH">Cash Repayment</option>
              <option value="BANK_TRANSFER">Bank Wire / Transfer</option>
              <option value="VENMO_PAYPAL">Venmo / PayPal / App</option>
              <option value="OFFSET">Mutual Bill Offset</option>
            </Select>
          </div>

          <Input
            label="Settlement Note / Memo"
            placeholder="e.g. Cash given at breakfast"
            value={settleNote}
            onChange={(e) => setSettleNote(e.target.value)}
          />

          <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
            Note: Recording this repayment immediately updates the debt remaining amount in PostgreSQL and marks the debt PAID when fully satisfied.
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Recording...' : 'Log Settlement Repayment'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
