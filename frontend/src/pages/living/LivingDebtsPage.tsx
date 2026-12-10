import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Scale,
  Plus,
  ArrowRight,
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
  settlements?: Array<{ id: string; amount: number | string; status?: 'PENDING' | 'CONFIRMED' | 'REJECTED'; userId: string; user?: { fullName?: string }; submittedAt?: string; settlementDate?: string; method?: string | null; decidedAt?: string | null; rejectionReason?: string | null }>;
  source?: 'EXPENSE' | 'MANUAL';
  description?: string | null;
  dueDate?: string | null;
  createdAt?: string | null;
}

type BalanceSummaryRecord = Record<string, any>;

import { formatTnd } from '../../services/currency';
export const formatDebtCurrency = formatTnd;

export const debtDisplayAmounts = (debt: Pick<RelationalDebt, 'amount' | 'remainingAmount'>) => {
  const originalAmount = Number(debt.amount);
  const remainingAmount = Number(debt.remainingAmount);
  return {
    originalAmount,
    remainingAmount,
    paidAmount: originalAmount - remainingAmount,
  };
};

export const debtStatusLabel = (status: RelationalDebt['status']) => status === 'PENDING' ? 'UNPAID' : status;

export const getDebtLifecycle = (debts: RelationalDebt[]) => ({
  active: debts.filter((debt) => debt.status !== 'PAID'),
  history: debts.filter((debt) => debt.status === 'PAID'),
});

export const canPayDebt = (args: {
  role?: string;
  permissions?: string[];
  currentUserId?: string;
  debt: Pick<RelationalDebt, 'status' | 'debtorId'>;
}) => ['OWNER', 'WORKSPACE_OWNER', 'ROOMMATE'].includes(args.role?.toUpperCase() ?? '') &&
  args.permissions?.includes('payments:record') === true &&
  Boolean(args.currentUserId) &&
  args.debt.status !== 'PAID' &&
  args.debt.debtorId === args.currentUserId;

export const resolvePaymentPermissions = (
  workspacePermissions: string[] | undefined,
  memberPermissions: string[] | undefined,
) => Array.isArray(workspacePermissions)
  ? workspacePermissions
  : Array.isArray(memberPermissions)
    ? memberPermissions
    : [];

export const DebtPaymentAction: React.FC<{
  role?: string;
  permissions?: string[];
  currentUserId?: string;
  debt: Pick<RelationalDebt, 'status' | 'debtorId'>;
  onPay: () => void;
}> = ({ role, permissions, currentUserId, debt, onPay }) => (
  canPayDebt({ role, permissions, currentUserId, debt })
    ? <Button variant="primary" size="sm" onClick={onPay}>I Paid</Button>
    : null
);

export const validatePaymentAmount = (input: string, remainingAmount: number) => {
  const amount = Number(input);
  if (!Number.isFinite(amount) || amount <= 0) return 'Enter a payment amount greater than zero.';
  if (amount > remainingAmount) return `Payment cannot exceed the remaining balance of ${formatDebtCurrency(remainingAmount)}.`;
  return null;
};

export const getSettlementErrorMessage = (error: any) =>
  error?.response?.data?.message || error?.message || 'Failed to record settlement';

export const getManualDebtParties = (direction: 'LEND' | 'BORROW', currentUserId: string, counterpartyId: string) =>
  direction === 'LEND'
    ? { debtorId: counterpartyId, creditorId: currentUserId }
    : { debtorId: currentUserId, creditorId: counterpartyId };

export const canCreateManualDebt = (role?: string, permissions?: string[]) =>
  ['OWNER', 'WORKSPACE_OWNER', 'ROOMMATE'].includes(role?.toUpperCase() ?? '') &&
  permissions?.includes('expenses:create') === true;

export const getNetBalanceLabel = (netBalance: number, memberName?: string) => {
  if (netBalance > 0) return `${memberName ? `Others owe ${memberName}` : 'Others owe you'} ${formatDebtCurrency(netBalance)}.`;
  if (netBalance < 0) return `${memberName ? `${memberName} owes others` : 'You owe others'} ${formatDebtCurrency(Math.abs(netBalance))}.`;
  return `${memberName ? `${memberName} is` : 'You are'} balanced.`;
};

export const DebtAmountCells: React.FC<{ debt: Pick<RelationalDebt, 'amount' | 'remainingAmount'> }> = ({ debt }) => {
  const amounts = debtDisplayAmounts(debt);
  return <>
    <td className="whitespace-nowrap py-4 px-4 text-right font-mono text-xs tabular-nums text-[#78847C] dark:text-[#B1BDB4]">{formatDebtCurrency(amounts.originalAmount)}</td>
    <td className="whitespace-nowrap py-4 px-4 text-right font-mono text-xs tabular-nums text-[#78847C] dark:text-[#B1BDB4]">{formatDebtCurrency(amounts.paidAmount)}</td>
    <td className="whitespace-nowrap py-4 px-4 text-right font-mono text-sm font-bold tabular-nums text-[#202B25] dark:text-[#F1F4F0]">{formatDebtCurrency(amounts.remainingAmount)}</td>
  </>;
};

const DebtSourceBadge: React.FC<{ source?: 'EXPENSE' | 'MANUAL' }> = ({ source }) => (
  <Badge variant={source === 'MANUAL' ? 'info' : 'primary'} size="sm" className="shrink-0">
    {source === 'MANUAL' ? 'MANUAL' : 'EXPENSE'}
  </Badge>
);

export const DebtStatusBadge: React.FC<{ status: RelationalDebt['status'] }> = ({ status }) => (
  <Badge variant={status === 'PAID' ? 'success' : status === 'PARTIALLY_PAID' ? 'warning' : 'neutral'} size="sm" dot>
    {debtStatusLabel(status)}
  </Badge>
);

const PaymentDecisionBadge: React.FC<{ status: InternalSettlement['status'] }> = ({ status }) => (
  <Badge variant={status === 'CONFIRMED' ? 'success' : status === 'REJECTED' ? 'danger' : 'warning'} size="sm" dot>
    {status === 'PENDING' ? 'Awaiting confirmation' : status}
  </Badge>
);

export const getNoPaymentMessage = (
  role: string | undefined,
  activeDebts: RelationalDebt[],
  currentUserId: string | undefined,
) => {
  const normalizedRole = role?.toUpperCase();
  if (activeDebts.length === 0) {
    return normalizedRole === 'OWNER' || normalizedRole === 'WORKSPACE_OWNER'
      ? 'There are no outstanding household debts.'
      : 'You have no related outstanding debts.';
  }

  if (activeDebts.some((debt) => debt.debtorId === currentUserId)) {
    return 'You have outstanding debts that require your payment.';
  }
  const debtsOwedToYou = activeDebts.filter((debt) => debt.creditorId === currentUserId);
  if (debtsOwedToYou.length > 0) {
    const amount = debtsOwedToYou.reduce((sum, debt) => sum + Number(debt.remainingAmount), 0);
    return normalizedRole === 'OWNER' || normalizedRole === 'WORKSPACE_OWNER'
      ? `No household debts are currently due from you. ${formatDebtCurrency(amount)} is owed to you.`
      : `You have no debts to pay. ${formatDebtCurrency(amount)} is owed to you.`;
  }
  return 'No household debts are currently due from you; other members have outstanding debts.';
};

export const DebtHistoryCells: React.FC<{ debt: RelationalDebt }> = ({ debt }) => (
  <>
    <td className="whitespace-nowrap py-4 px-4"><DebtStatusBadge status={debt.status} /></td>
    <td className="min-w-[240px] py-3 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
      {debt.settlements?.length ? (
        <ul className="flex max-w-[380px] flex-col gap-1.5">
          {debt.settlements.map((payment) => (
            <li key={payment.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-[#F6F8F6] px-2.5 py-1.5 dark:bg-[#1D2A23]">
              <span className="font-mono font-semibold tabular-nums text-[#202B25] dark:text-[#F1F4F0]">{formatDebtCurrency(Number(payment.amount))}</span>
              <span className="text-[#234B3A] dark:text-[#A9C5AF]">{payment.method || 'Payment'}</span>
              <span className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">{payment.settlementDate ? String(payment.settlementDate).slice(0, 10) : 'Date unavailable'}</span>
            </li>
          ))}
        </ul>
      ) : 'Settlement details unavailable'}
    </td>
  </>
);

export const SettlementPaymentDetails: React.FC<{ method?: string | null; note?: string | null }> = ({ method, note }) => (
  <div className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
    <div>{method || 'Method unavailable'}</div>
    {note && <div className="mt-1">{note}</div>}
  </div>
);

export const DebtTableState: React.FC<{
  kind: 'loading' | 'error' | 'empty';
  colSpan: number;
  emptyMessage: string;
  onRetry: () => void;
}> = ({ kind, colSpan, emptyMessage, onRetry }) => (
  <tr>
    <td colSpan={colSpan} role={kind === 'loading' ? 'status' : kind === 'error' ? 'alert' : undefined} className={`py-8 text-center text-xs ${kind === 'error' ? 'text-red-700 dark:text-red-300' : 'text-[#78847C] dark:text-[#B1BDB4]'}`}>
      {kind === 'loading' ? 'Loading records…' : kind === 'error' ? <>Records could not be loaded. <Button variant="outline" size="sm" onClick={onRetry}>Retry</Button></> : emptyMessage}
    </td>
  </tr>
);

export const isLatestDebtRequest = (
  requestId: number,
  latestRequestId: number,
  requestWorkspaceId: string,
  currentWorkspaceId: string | undefined,
  requestUserId: string | null,
  currentUserId: string | undefined,
) => requestId === latestRequestId && requestWorkspaceId === currentWorkspaceId && requestUserId === (currentUserId ?? null);

const isFiniteAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

export const LivingMemberBalances: React.FC<{
  role?: string;
  summary: BalanceSummaryRecord | null;
  isLoading: boolean;
  hasError: boolean;
}> = ({ role, summary, isLoading, hasError }) => {
  const normalizedRole = role?.toUpperCase();
  if (normalizedRole === 'PROVIDER') {
    return <Card><p className="text-sm text-[#78847C] dark:text-[#B1BDB4]">Financial balances are not available to providers.</p></Card>;
  }
  if (isLoading) {
    return <Card><p role="status" className="text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading member balances…</p></Card>;
  }
  if (hasError) {
    return <Card><p role="alert" className="text-sm text-red-700 dark:text-red-300">Balances could not be loaded.</p></Card>;
  }
  if (!summary) {
    return <Card><p role="status" className="text-sm text-[#78847C] dark:text-[#B1BDB4]">Balance summary is unavailable.</p></Card>;
  }

  if (normalizedRole === 'OWNER' || normalizedRole === 'WORKSPACE_OWNER') {
    if (!Array.isArray(summary.balances)) {
      return <Card><p role="status" className="text-sm text-[#78847C] dark:text-[#B1BDB4]">Household balance details are unavailable.</p></Card>;
    }
    if (summary.balances.length === 0) {
      return <Card><p className="text-sm text-[#78847C] dark:text-[#B1BDB4]">No active financial members were found.</p></Card>;
    }
    const valid = summary.balances.every((balance: BalanceSummaryRecord) =>
      typeof balance.userId === 'string' &&
      typeof balance.userName === 'string' &&
      isFiniteAmount(balance.totalIOwe) &&
      isFiniteAmount(balance.totalOwedToMe) &&
      isFiniteAmount(balance.netBalance) &&
      Array.isArray(balance.breakdown) &&
      balance.breakdown.every((entry: BalanceSummaryRecord) =>
        typeof entry.userId === 'string' &&
        typeof entry.userName === 'string' &&
        isFiniteAmount(entry.amountIOwe) &&
        isFiniteAmount(entry.amountOwedToMe) &&
        isFiniteAmount(entry.net),
      ),
    );
    if (!valid) {
      return <Card><p role="status" className="text-sm text-[#78847C] dark:text-[#B1BDB4]">Household balance details are unavailable.</p></Card>;
    }

    return (
      <div className="space-y-3">
        <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Active Member Balances</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {summary.balances.map((balance: BalanceSummaryRecord) => (
            <Card key={balance.userId} className="space-y-2">
              <h3 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">{balance.userName}</h3>
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Owes others: <strong>{formatDebtCurrency(balance.totalIOwe)}</strong></p>
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Owed to them: <strong>{formatDebtCurrency(balance.totalOwedToMe)}</strong></p>
              <Badge variant={balance.netBalance >= 0 ? 'success' : 'warning'} size="sm">
                {getNetBalanceLabel(balance.netBalance, balance.userName)}
              </Badge>
              {balance.breakdown.length > 0 && (
                <ul className="space-y-1 border-t border-[#E3EAE4] dark:border-[#354A3D] pt-2">
                  {balance.breakdown.map((entry: BalanceSummaryRecord) => (
                    <li key={entry.userId} className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                      {entry.amountIOwe > 0 && `Owes ${entry.userName} ${formatDebtCurrency(entry.amountIOwe)}`}
                      {entry.amountIOwe > 0 && entry.amountOwedToMe > 0 && ' · '}
                      {entry.amountOwedToMe > 0 && `${entry.userName} owes them ${formatDebtCurrency(entry.amountOwedToMe)}`}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (normalizedRole !== 'ROOMMATE') {
    return <Card><p role="alert" className="text-sm text-red-700 dark:text-red-300">This workspace role cannot view member balances.</p></Card>;
  }
  if (
    !isFiniteAmount(summary.totalIOwe) ||
    !isFiniteAmount(summary.totalOwedToMe) ||
    !isFiniteAmount(summary.netBalance) ||
    !Array.isArray(summary.breakdown) ||
    !summary.breakdown.every((entry: BalanceSummaryRecord) =>
      typeof entry.user?.id === 'string' &&
      isFiniteAmount(entry.amountIOwe) &&
      isFiniteAmount(entry.amountOwedToMe) &&
      isFiniteAmount(entry.net),
    )
  ) {
    return <Card><p role="status" className="text-sm text-[#78847C] dark:text-[#B1BDB4]">Your balance details are unavailable.</p></Card>;
  }

  return (
    <div className="space-y-4">
      <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Your Household Balance</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card><p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">You owe</p><p className="mt-1 text-xl font-bold text-[#202B25] dark:text-[#F1F4F0]">{formatDebtCurrency(summary.totalIOwe)}</p></Card>
        <Card><p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Owed to you</p><p className="mt-1 text-xl font-bold text-[#202B25] dark:text-[#F1F4F0]">{formatDebtCurrency(summary.totalOwedToMe)}</p></Card>
        <Card><p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Net balance</p><p className="mt-1 text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">{getNetBalanceLabel(summary.netBalance)}</p></Card>
      </div>
      <Card>
        <h3 className="mb-3 text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">Your balances with members</h3>
        {summary.breakdown.length === 0 ? (
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4]">You have no outstanding balances with other members.</p>
        ) : (
          <ul className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
            {summary.breakdown.map((entry: BalanceSummaryRecord) => (
              <li key={entry.user.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="font-medium text-[#202B25] dark:text-[#F1F4F0]">{entry.user.fullName || 'Household member'}</span>
                <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">You owe {formatDebtCurrency(entry.amountIOwe)} · Owed to you {formatDebtCurrency(entry.amountOwedToMe)} · {getNetBalanceLabel(entry.net, entry.user.fullName)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};

export const LivingDebtsPage: React.FC = () => {
  const { expenses, members, activeWorkspace, currentUser, refreshLivingExpenses } = useData();
  const currentMembership = members.find((member) =>
    member.userId === currentUser?.id && member.status === 'ACTIVE',
  );
  const paymentPermissions = resolvePaymentPermissions(
    activeWorkspace?.permissions,
    currentMembership?.permissions,
  );
  const canRecordPayments =
    paymentPermissions.includes('payments:record') &&
    ['OWNER', 'WORKSPACE_OWNER', 'ROOMMATE'].includes(activeWorkspace?.role?.toUpperCase() ?? '');
  const [debts, setDebts] = useState<RelationalDebt[]>([]);
  const [settlementsList, setSettlementsList] = useState<InternalSettlement[]>([]);
  const [backendSummary, setBackendSummary] = useState<any>(null);
  const [loadedWorkspaceId, setLoadedWorkspaceId] = useState<string | null>(null);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const identityRef = useRef({ workspaceId: activeWorkspace?.id, userId: currentUser?.id ?? null });
  identityRef.current = { workspaceId: activeWorkspace?.id, userId: currentUser?.id ?? null };
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isCreatingDebt, setIsCreatingDebt] = useState(false);
  const [createDebtError, setCreateDebtError] = useState<string | null>(null);
  const [createDebtSuccess, setCreateDebtSuccess] = useState<string | null>(null);
  const [newDebtDirection, setNewDebtDirection] = useState<'LEND' | 'BORROW'>('LEND');
  const [newDebtCounterpartyId, setNewDebtCounterpartyId] = useState('');
  const [newDebtDebtorId, setNewDebtDebtorId] = useState('');
  const [newDebtCreditorId, setNewDebtCreditorId] = useState('');
  const [newDebtAmount, setNewDebtAmount] = useState('');
  const [newDebtDescription, setNewDebtDescription] = useState('');
  const [newDebtDueDate, setNewDebtDueDate] = useState('');
  const creatingDebtRef = useRef(false);

  // Settlement Form state
  const [selectedDebtId, setSelectedDebtId] = useState<string>('');
  const [settleAmount, setSettleAmount] = useState<string>('');
  const [settleMethod, setSettleMethod] = useState<string>('CASH');
  const [settleNote, setSettleNote] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState<string | null>(null);
  const [settlementActionError, setSettlementActionError] = useState<string | null>(null);
  const [decidingSettlementId, setDecidingSettlementId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const canCreateManualDebtForWorkspace = canCreateManualDebt(activeWorkspace?.role, activeWorkspace?.permissions);
  const canRespondToPayments = paymentPermissions.includes('payments:record') &&
    ['OWNER', 'WORKSPACE_OWNER', 'ROOMMATE'].includes(activeWorkspace?.role?.toUpperCase() ?? '');
  const eligibleManualDebtMembers = members.filter((member) =>
    member.status === 'ACTIVE' && ['OWNER', 'WORKSPACE_OWNER', 'ROOMMATE'].includes(member.role.toUpperCase()) &&
    Boolean(member.userId),
  );
  const isWorkspaceOwner = ['OWNER', 'WORKSPACE_OWNER'].includes(activeWorkspace?.role?.toUpperCase() ?? '');

  const submitManualDebt = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreateDebtError(null);
    setCreateDebtSuccess(null);
    const amount = Number(newDebtAmount);
    if (isWorkspaceOwner ? (!newDebtDebtorId || !newDebtCreditorId) : !newDebtCounterpartyId) {
      setCreateDebtError('Select the active household members involved in this debt.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setCreateDebtError('Enter an amount greater than zero.');
      return;
    }
    if (!newDebtDescription.trim()) {
      setCreateDebtError('Enter a reason for this debt.');
      return;
    }
    if (!activeWorkspace?.id || !currentUser?.id) {
      setCreateDebtError('Your active household or signed-in account is unavailable.');
      return;
    }
    const submittingWorkspaceId = activeWorkspace.id;
    const submittingUserId = currentUser.id;
    if (creatingDebtRef.current) return;
    creatingDebtRef.current = true;
    setIsCreatingDebt(true);
    try {
      const { debtorId, creditorId } = isWorkspaceOwner
        ? { debtorId: newDebtDebtorId, creditorId: newDebtCreditorId }
        : getManualDebtParties(newDebtDirection, currentUser.id, newDebtCounterpartyId);
      await livingService.createManualDebt(activeWorkspace.id, {
        debtorId,
        creditorId,
        amount,
        description: newDebtDescription.trim(),
        ...(newDebtDueDate ? { dueDate: newDebtDueDate } : {}),
      });
      if (
        identityRef.current.workspaceId !== submittingWorkspaceId ||
        identityRef.current.userId !== submittingUserId
      ) return;
      setIsCreateModalOpen(false);
      setNewDebtAmount('');
      setNewDebtDescription('');
      setNewDebtDueDate('');
      setCreateDebtSuccess('Manual debt created. Balances have been refreshed.');
      await loadDebtsData();
    } catch (error: any) {
      setCreateDebtError(error?.response?.data?.message || error?.message || 'Could not create the debt. Please retry.');
    } finally {
      creatingDebtRef.current = false;
      setIsCreatingDebt(false);
    }
  };

  const loadDebtsData = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    const requestId = ++requestSequence.current;
    const requestWorkspaceId = activeWorkspace.id;
    const requestUserId = currentUser?.id ?? null;
    const isCurrentRequest = () => isLatestDebtRequest(
      requestId,
      requestSequence.current,
      requestWorkspaceId,
      identityRef.current.workspaceId,
      requestUserId,
      identityRef.current.userId,
    );
    setIsLoading(true);
    setLoadError(null);
    setDebts([]);
    setSettlementsList([]);
    setBackendSummary(null);
    setLoadedWorkspaceId(null);
    setLoadedUserId(null);
    setIsModalOpen(false);
    setIsCreateModalOpen(false);
    setNewDebtCounterpartyId('');
    setNewDebtDebtorId('');
    setNewDebtCreditorId('');
    setNewDebtAmount('');
    setNewDebtDescription('');
    setNewDebtDueDate('');
    setCreateDebtError(null);
    setCreateDebtSuccess(null);
    setPaymentSuccess(null);
    setSelectedDebtId('');
    setSettleAmount('');
    setFormError(null);
    try {
      const [fetchedDebts, fetchedSettlements, fetchedSummary] = await Promise.all([
        livingService.getDebts(activeWorkspace.id),
        livingService.getSettlements(activeWorkspace.id),
        livingService.getDebtsSummary(activeWorkspace.id),
      ]);
      if (!isCurrentRequest()) return;
      setDebts(fetchedDebts as RelationalDebt[]);
      setSettlementsList(fetchedSettlements || []);
      setBackendSummary(fetchedSummary);
      setLoadedWorkspaceId(requestWorkspaceId);
      setLoadedUserId(requestUserId);
    } catch (err) {
      if (!isCurrentRequest()) return;
      console.warn('Failed to load relational debts:', err);
      setDebts([]);
      setSettlementsList([]);
      setBackendSummary(null);
      setLoadedWorkspaceId(requestWorkspaceId);
      setLoadedUserId(requestUserId);
      setLoadError('Debt data could not be loaded. Please try again.');
    } finally {
      if (isCurrentRequest()) setIsLoading(false);
    }
  }, [activeWorkspace?.id, currentUser?.id]);

  useEffect(() => {
    loadDebtsData();
  }, [loadDebtsData, expenses]);

  const openSettleModal = (debt?: RelationalDebt) => {
    setFormError(null);
    setPaymentSuccess(null);
    if (debt && !canPayDebt({
      role: activeWorkspace?.role,
      permissions: paymentPermissions,
      currentUserId: currentUser?.id,
      debt,
    })) return;
    if (debt) {
      setSelectedDebtId(debt.id);
      setSettleAmount(Number(debt.remainingAmount).toFixed(2));
      setSettleNote(`Settlement for "${debt.source === 'MANUAL' ? debt.description || 'Personal debt' : debt.expense?.title || 'Shared Expense'}"`);
    } else {
      const firstActive = myOutstandingDebts.find((debtItem) => canPayDebt({
        role: activeWorkspace?.role,
        permissions: paymentPermissions,
        currentUserId: currentUser?.id,
        debt: debtItem,
      }));
      setSelectedDebtId(firstActive?.id ?? '');
      setSettleAmount(firstActive ? String(firstActive.remainingAmount) : '');
      setSettleNote('Mutual repayment');
    }
    setSettleMethod('CASH');
    setIsModalOpen(true);
  };

  const handleRecordSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setFormError(null);
    const num = Number(settleAmount);

    if (!selectedDebtId) {
      setFormError('Please select a debt record to settle.');
      return;
    }

    const targetDebt = debts.find((d) => d.id === selectedDebtId);
    if (!targetDebt || !canPayDebt({
      role: activeWorkspace?.role,
      permissions: paymentPermissions,
      currentUserId: currentUser?.id,
      debt: targetDebt,
    })) {
      setFormError('You can only record a payment for your own debt.');
      return;
    }
    const amountError = validatePaymentAmount(settleAmount, Number(targetDebt.remainingAmount));
    if (amountError) {
      setFormError(amountError);
      return;
    }

    const submittingWorkspaceId = activeWorkspace.id;
    const submittingUserId = currentUser?.id ?? null;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await livingService.recordSettlement(activeWorkspace.id, selectedDebtId, {
        amount: num,
        method: settleMethod,
        note: settleNote.trim() || 'Internal debt settlement',
        settlementDate: new Date().toISOString().slice(0, 10),
      });
      setIsModalOpen(false);
      if (
        identityRef.current.workspaceId === submittingWorkspaceId &&
        identityRef.current.userId === submittingUserId
      ) {
        try {
          await refreshLivingExpenses();
        } catch {
          // The debt and settlement reload below is the authoritative payment refresh.
        }
        await loadDebtsData();
        setPaymentSuccess('Payment submitted. The creditor must confirm it before the debt balance changes.');
      }
    } catch (err: any) {
      setFormError(getSettlementErrorMessage(err));
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const decidePayment = async (payment: InternalSettlement, decision: 'CONFIRMED' | 'REJECTED') => {
    if (!activeWorkspace?.id || !canRespondToPayments || payment.toMemberId !== currentUser?.id || payment.status !== 'PENDING') return;
    setSettlementActionError(null);
    setDecidingSettlementId(payment.id);
    try {
      if (decision === 'CONFIRMED') await livingService.confirmDebtPayment(activeWorkspace.id, payment.debtId, payment.id);
      else await livingService.rejectDebtPayment(activeWorkspace.id, payment.debtId, payment.id);
      setPaymentSuccess(decision === 'CONFIRMED' ? 'Payment confirmed. The debt balance has been updated.' : 'Payment rejected. The debt balance is unchanged.');
      await loadDebtsData();
    } catch (error: any) {
      setSettlementActionError(getSettlementErrorMessage(error));
    } finally {
      setDecidingSettlementId(null);
    }
  };

  const dataBelongsToActiveWorkspace = loadedWorkspaceId === activeWorkspace?.id && loadedUserId === (currentUser?.id ?? null);
  useEffect(() => {
    if (typeof window === 'undefined' || !dataBelongsToActiveWorkspace) return;
    const settlementId = new URLSearchParams(window.location.search).get('settlementId');
    if (!settlementId) return;
    document.getElementById(`settlement-${settlementId}`)?.scrollIntoView?.({ block: 'center' });
  }, [dataBelongsToActiveWorkspace, settlementsList]);
  const displayDebts = dataBelongsToActiveWorkspace ? debts : [];
  const displaySettlements = dataBelongsToActiveWorkspace ? settlementsList : [];
  const displaySummary = dataBelongsToActiveWorkspace ? backendSummary : null;
  const debtLifecycle = getDebtLifecycle(displayDebts);
  const activeDebts = debtLifecycle.active;
  const debtHistory = debtLifecycle.history;
  const totalOutstanding = activeDebts.reduce((sum, debt) => sum + Number(debt.remainingAmount), 0);
  const myOutstandingDebts = activeDebts.filter((debt) => canPayDebt({
    role: activeWorkspace?.role,
    permissions: paymentPermissions,
    currentUserId: currentUser?.id,
    debt,
  }));

  if (activeWorkspace?.role?.toUpperCase() === 'PROVIDER') {
    return <div className="space-y-6"><h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">Debts &amp; Balances</h1><Card><p className="text-sm text-[#78847C] dark:text-[#B1BDB4]">Financial records are not available to providers.</p></Card></div>;
  }

  return (
    <div className="space-y-6">
      {loadError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{loadError} <Button variant="outline" size="sm" onClick={loadDebtsData}>Retry</Button></div>}
      {settlementActionError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">{settlementActionError}</div>}
      {paymentSuccess && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{paymentSuccess}</div>}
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
          {canCreateManualDebtForWorkspace && <Button variant="secondary" icon={<Plus className="w-4 h-4" />} onClick={() => { setCreateDebtError(null); setIsCreateModalOpen(true); }}>Create Manual Debt</Button>}
          <Button
            variant="outline"
            icon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={loadDebtsData}
          >
            Refresh Ledger
          </Button>
          {isLoading || !dataBelongsToActiveWorkspace ? (
            <span role="status" className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Checking debts for payment…</span>
          ) : loadError ? null : canRecordPayments && myOutstandingDebts.length > 0 ? (
            <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => openSettleModal()}>
              I Paid
            </Button>
          ) : canRecordPayments ? (
            <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">{getNoPaymentMessage(activeWorkspace?.role, activeDebts, currentUser?.id)}</span>
          ) : (
            <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Payment actions are unavailable for this workspace role.</span>
          )}
        </div>
      </div>
      {createDebtSuccess && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{createDebtSuccess}</p>}

      {/* Compliance Notice: Internal Records Only */}
      <div className="p-4 rounded-2xl bg-[#E7EFE8]/70 dark:bg-[#354A3D]/40 border border-[#234B3A]/15 dark:border-[#8FAF9A]/20 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h2 className="text-xs font-bold text-[#202B25] dark:text-[#F1F4F0]">
            Relational Financial Ledger Specification
          </h2>
          <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] leading-relaxed">
            Living debts are stored as relational records. Each TND repayment updates the outstanding amount and appears in settlement history.
          </p>
        </div>
      </div>

      <LivingMemberBalances
        role={activeWorkspace?.role}
        summary={displaySummary}
        isLoading={isLoading || !dataBelongsToActiveWorkspace}
        hasError={dataBelongsToActiveWorkspace && !!loadError}
      />

      {/* Active Relational Debts Ledger */}
      <Card padding="none" className="relative">
        <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
            <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
              Active Debts ({activeDebts.length} Outstanding)
            </h2>
          </div>
          <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
            Total Outstanding: {formatDebtCurrency(totalOutstanding)}
          </span>
        </div>

        <div className="relative w-full overflow-x-auto overscroll-x-contain" tabIndex={0} aria-label="Active debts table; scroll horizontally for all columns">
          <table className="w-full min-w-[1320px] border-separate border-spacing-0 text-left text-sm">
            <thead className="bg-[#F3F5F2] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#78847C] dark:bg-[#1D2A23] dark:text-[#B1BDB4]">
              <tr>
                <th className="sticky left-0 z-30 w-[165px] min-w-[165px] bg-[#F3F5F2] px-4 py-3 text-left shadow-[1px_0_0_#E3EAE4] dark:bg-[#1D2A23] dark:shadow-[1px_0_0_#354A3D]">Debtor (Owes)</th>
                <th className="w-[190px] min-w-[190px] px-4 py-3 text-left">Creditor (Owed To)</th>
                <th className="w-[280px] min-w-[280px] px-4 py-3 text-left">Debt Source / Reason</th>
                <th className="w-[160px] min-w-[160px] px-4 py-3 text-left">Created / Due</th>
                <th className="w-[125px] min-w-[125px] px-4 py-3 text-right">Original Amount</th>
                <th className="w-[115px] min-w-[115px] px-4 py-3 text-right">Paid Amount</th>
                <th className="w-[135px] min-w-[135px] px-4 py-3 text-right">Remaining Amount</th>
                <th className="w-[145px] min-w-[145px] px-4 py-3 text-left">Status</th>
                <th className="sticky right-0 z-30 w-[125px] min-w-[125px] bg-[#F3F5F2] px-4 py-3 text-right shadow-[-1px_0_0_#E3EAE4] dark:bg-[#1D2A23] dark:shadow-[-1px_0_0_#354A3D]">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {isLoading || !dataBelongsToActiveWorkspace ? (
                <DebtTableState kind="loading" colSpan={9} emptyMessage="" onRetry={loadDebtsData} />
              ) : loadError ? (
                <DebtTableState kind="error" colSpan={9} emptyMessage="" onRetry={loadDebtsData} />
              ) : activeDebts.length === 0 ? (
                <DebtTableState
                  kind="empty"
                  colSpan={9}
                  onRetry={loadDebtsData}
                  emptyMessage={getNoPaymentMessage(activeWorkspace?.role, activeDebts, currentUser?.id)}
                />
              ) : (
                activeDebts.map((d) => {
                  const debtorName = d.debtor?.fullName || members.find((m) => m.userId === d.debtorId)?.name || 'Debtor';
                  const creditorName = d.creditor?.fullName || members.find((m) => m.userId === d.creditorId)?.name || 'Creditor';

                  return (
                    <tr key={d.id} className="group transition-colors hover:bg-[#F8FAF8] dark:hover:bg-white/[0.035]">
                      <td className="sticky left-0 z-20 min-w-[165px] bg-white px-4 py-4 text-xs font-semibold text-[#202B25] shadow-[1px_0_0_#E3EAE4] group-hover:bg-[#F8FAF8] dark:bg-[#17221B] dark:text-[#F1F4F0] dark:shadow-[1px_0_0_#354A3D] dark:group-hover:bg-[#1B2921]">
                        {debtorName}
                      </td>
                      <td className="min-w-[190px] px-4 py-4 text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                        {creditorName}
                      </td>
                      <td className="min-w-[280px] px-4 py-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                        <div className="flex flex-wrap items-center gap-2"><DebtSourceBadge source={d.source} /><span className="break-words font-medium text-[#35443A] dark:text-[#D8E1D9]">{d.source === 'MANUAL' ? d.description || 'Personal debt' : d.expense?.title || 'Shared Expense'}</span></div>
                      </td>
                      <td className="min-w-[160px] px-4 py-4 text-xs leading-5 text-[#78847C] dark:text-[#B1BDB4]">
                        <span className="whitespace-nowrap">{d.createdAt ? String(d.createdAt).slice(0, 10) : d.expense?.expenseDate ? String(d.expense.expenseDate).slice(0, 10) : 'Unavailable'}</span>
                        {d.dueDate && <span className="block whitespace-nowrap text-[11px] text-[#9AA49D] dark:text-[#87958B]">Due {String(d.dueDate).slice(0, 10)}</span>}
                      </td>
                      <DebtAmountCells debt={d} />
                      <td className="whitespace-nowrap px-4 py-4">
                        <DebtStatusBadge status={d.status} />
                        {d.settlements?.filter((payment) => payment.status === 'PENDING').map((payment) => <span key={payment.id} className="mt-1 block text-[11px] font-medium text-amber-700 dark:text-amber-300">{payment.userId === currentUser?.id ? 'Your payment is awaiting confirmation' : `Payment claim: ${formatDebtCurrency(Number(payment.amount))}`}</span>)}
                      </td>
                      <td className="sticky right-0 z-20 min-w-[125px] bg-white px-3 py-4 text-right shadow-[-1px_0_0_#E3EAE4] group-hover:bg-[#F8FAF8] dark:bg-[#17221B] dark:shadow-[-1px_0_0_#354A3D] dark:group-hover:bg-[#1B2921]">
                        {d.settlements?.some((payment) => payment.status === 'PENDING' && payment.userId === currentUser?.id)
                          ? <span className="text-[11px] text-amber-700 dark:text-amber-300">Awaiting confirmation</span>
                          : <DebtPaymentAction role={activeWorkspace?.role} permissions={paymentPermissions} currentUserId={currentUser?.id} debt={d} onPay={() => openSettleModal(d)} />}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Paid debts remain available in history with their settlement details. */}
      <Card padding="none" className="overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
            <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Debt History ({debtHistory.length} fully paid)</h2>
          </div>
          <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Paid debts are retained</span>
        </div>
        <div className="overflow-x-auto overscroll-x-contain" tabIndex={0} aria-label="Debt history table; scroll horizontally for all columns">
          <table className="w-full min-w-[1240px] border-separate border-spacing-0 text-left text-sm">
            <thead className="bg-[#F3F5F2] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#78847C] dark:bg-[#1D2A23] dark:text-[#B1BDB4]">
              <tr>
                <th className="w-[170px] min-w-[170px] px-4 py-3">Debtor</th>
                <th className="w-[170px] min-w-[170px] px-4 py-3">Creditor</th>
                <th className="w-[260px] min-w-[260px] px-4 py-3">Debt Source / Reason</th>
                <th className="w-[150px] min-w-[150px] px-4 py-3">Created / Due</th>
                <th className="w-[125px] min-w-[125px] px-4 py-3 text-right">Original Amount</th>
                <th className="w-[115px] min-w-[115px] px-4 py-3 text-right">Paid Amount</th>
                <th className="w-[135px] min-w-[135px] px-4 py-3 text-right">Remaining Amount</th>
                <th className="w-[135px] min-w-[135px] px-4 py-3">Final Status</th>
                <th className="w-[280px] min-w-[280px] px-4 py-3">Settlement Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {isLoading || !dataBelongsToActiveWorkspace ? (
                <DebtTableState kind="loading" colSpan={9} emptyMessage="" onRetry={loadDebtsData} />
              ) : loadError ? (
                <DebtTableState kind="error" colSpan={9} emptyMessage="" onRetry={loadDebtsData} />
              ) : debtHistory.length === 0 ? (
                <DebtTableState
                  kind="empty"
                  colSpan={9}
                  onRetry={loadDebtsData}
                  emptyMessage={activeWorkspace?.role?.toUpperCase() === 'ROOMMATE'
                    ? 'You have no fully paid debts in your debt history.'
                    : 'No fully paid household debts are in history yet.'}
                />
              ) : debtHistory.map((debt) => {
                const debtorName = debt.debtor?.fullName || members.find((member) => member.userId === debt.debtorId)?.name || 'Debtor';
                const creditorName = debt.creditor?.fullName || members.find((member) => member.userId === debt.creditorId)?.name || 'Creditor';
                return (
                    <tr key={debt.id} className="group transition-colors hover:bg-[#F8FAF8] dark:hover:bg-white/[0.035]">
                    <td className="min-w-[170px] px-4 py-4 text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0]">{debtorName}</td>
                    <td className="min-w-[170px] px-4 py-4 text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0]">{creditorName}</td>
                    <td className="min-w-[260px] px-4 py-4 text-xs"><div className="flex flex-wrap items-center gap-2"><DebtSourceBadge source={debt.source} /><span className="break-words font-medium text-[#35443A] dark:text-[#D8E1D9]">{debt.source === 'MANUAL' ? debt.description || 'Personal debt' : debt.expense?.title || 'Shared Expense'}</span></div></td>
                    <td className="min-w-[150px] px-4 py-4 text-xs leading-5 text-[#78847C] dark:text-[#B1BDB4]">{debt.createdAt ? String(debt.createdAt).slice(0, 10) : debt.expense?.expenseDate ? String(debt.expense.expenseDate).slice(0, 10) : 'Unavailable'}{debt.dueDate && <span className="block text-[11px] text-[#9AA49D] dark:text-[#87958B]">Due {String(debt.dueDate).slice(0, 10)}</span>}</td>
                    <DebtAmountCells debt={debt} />
                    <DebtHistoryCells debt={debt} />
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal isOpen={isCreateModalOpen} onClose={() => !isCreatingDebt && setIsCreateModalOpen(false)} title="Create Manual Debt" description="Record a personal loan between active household members. This will not create an expense.">
        <form onSubmit={submitManualDebt} className="space-y-4">
          {createDebtError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{Array.isArray(createDebtError) ? createDebtError.join(', ') : createDebtError}</div>}
          {isWorkspaceOwner ? <>
            <Select label="Debtor" value={newDebtDebtorId} onChange={(event) => setNewDebtDebtorId(event.target.value)} required>
              <option value="">Select who owes the amount</option>
              {eligibleManualDebtMembers.map((member) => <option key={member.userId} value={member.userId}>{member.name || member.email}</option>)}
            </Select>
            <Select label="Creditor" value={newDebtCreditorId} onChange={(event) => setNewDebtCreditorId(event.target.value)} required>
              <option value="">Select who is owed</option>
              {eligibleManualDebtMembers.filter((member) => member.userId !== newDebtDebtorId).map((member) => <option key={member.userId} value={member.userId}>{member.name || member.email}</option>)}
            </Select>
          </> : <>
            <Select label="Direction" value={newDebtDirection} onChange={(event) => setNewDebtDirection(event.target.value as 'LEND' | 'BORROW')}>
              <option value="LEND">I am lending</option>
              <option value="BORROW">I am borrowing</option>
            </Select>
            <Select label={newDebtDirection === 'LEND' ? 'Borrower' : 'Lender'} value={newDebtCounterpartyId} onChange={(event) => setNewDebtCounterpartyId(event.target.value)} required>
              <option value="">Select an active household member</option>
              {eligibleManualDebtMembers.filter((member) => member.userId !== currentUser?.id).map((member) => <option key={member.userId} value={member.userId}>{member.name || member.email}</option>)}
            </Select>
          </>}
          <Input label="Amount (DT)" type="number" min="0.01" step="0.01" value={newDebtAmount} onChange={(event) => setNewDebtAmount(event.target.value)} required />
          <Input label="Reason" value={newDebtDescription} onChange={(event) => setNewDebtDescription(event.target.value)} maxLength={500} required />
          <Input label="Due date (optional)" type="date" value={newDebtDueDate} onChange={(event) => setNewDebtDueDate(event.target.value)} />
          <div className="flex justify-end gap-3"><Button variant="ghost" type="button" disabled={isCreatingDebt} onClick={() => setIsCreateModalOpen(false)}>Cancel</Button><Button variant="primary" type="submit" disabled={isCreatingDebt}>{isCreatingDebt ? 'Creating...' : 'Create Debt'}</Button></div>
        </form>
      </Modal>

      {/* Settlements History Table */}
      <Card padding="none" className="overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
            <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
              Settlement Payments History ({displaySettlements.length})
            </h2>
          </div>
          <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
            Pending requests and payment decision history
          </span>
        </div>

        <div className="overflow-x-auto overscroll-x-contain" tabIndex={0} aria-label="Settlement payments table; scroll horizontally for all columns">
          <table className="w-full min-w-[1080px] border-separate border-spacing-0 text-left text-sm">
            <thead className="bg-[#F3F5F2] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#78847C] dark:bg-[#1D2A23] dark:text-[#B1BDB4]">
              <tr>
                <th className="w-[175px] min-w-[175px] px-4 py-3">Reimbursed By</th>
                <th className="w-[175px] min-w-[175px] px-4 py-3">Paid To</th>
                <th className="w-[250px] min-w-[250px] px-4 py-3">Related Debt</th>
                <th className="w-[160px] min-w-[160px] px-4 py-3 text-right">Repayment Amount</th>
                <th className="w-[220px] min-w-[220px] px-4 py-3">Payment Details</th>
                <th className="w-[150px] min-w-[150px] px-4 py-3">Date Recorded</th>
                <th className="w-[170px] min-w-[170px] px-4 py-3">Decision</th>
                <th className="w-[190px] min-w-[190px] px-4 py-3">Creditor Response</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {isLoading || !dataBelongsToActiveWorkspace ? (
                <DebtTableState kind="loading" colSpan={8} emptyMessage="" onRetry={loadDebtsData} />
              ) : loadError ? (
                <DebtTableState kind="error" colSpan={8} emptyMessage="" onRetry={loadDebtsData} />
              ) : displaySettlements.length === 0 ? (
                <DebtTableState
                  kind="empty"
                  colSpan={8}
                  onRetry={loadDebtsData}
                  emptyMessage={activeWorkspace?.role?.toUpperCase() === 'ROOMMATE'
                    ? 'No settlement repayments are linked to your debts yet.'
                    : 'No household settlement repayments have been recorded yet.'}
                />
              ) : (
                displaySettlements.map((set) => (
                  <tr id={`settlement-${set.id}`} key={set.id} className={`group transition-colors hover:bg-[#F8FAF8] dark:hover:bg-white/[0.035] ${typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('settlementId') === set.id ? 'bg-amber-50 dark:bg-amber-950/20' : ''}`}>
                    <td className="min-w-[175px] px-4 py-4 text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                      {set.fromMemberName}
                    </td>
                    <td className="min-w-[175px] px-4 py-4 text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                      {set.toMemberName}
                    </td>
                    <td className="min-w-[250px] px-4 py-4 text-xs">
                      <div className="flex flex-wrap items-center gap-2"><DebtSourceBadge source={set.debtSource} /><span className="break-words font-medium text-[#35443A] dark:text-[#D8E1D9]">{set.debtSource === 'MANUAL' ? set.debtDescription || 'Personal debt' : set.expenseTitle || 'Shared Expense'}</span></div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-right font-mono text-sm font-bold tabular-nums text-[#234B3A] dark:text-[#8FAF9A]">
                      {formatDebtCurrency(set.amount)}
                    </td>
                    <td className="py-3.5 px-4">
                      <SettlementPaymentDetails method={set.method} note={set.note} />
                      {set.rejectionReason && <p className="mt-1 text-[11px] text-rose-700 dark:text-rose-300">Reason: {set.rejectionReason}</p>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                      {set.date}{set.settlementDate && set.settlementDate !== set.date && <span className="block text-[11px]">Claimed paid {set.settlementDate}</span>}
                    </td>
                    <td className="px-4 py-4 text-xs">
                      <PaymentDecisionBadge status={set.status} />
                      {set.decidedAt && <span className="mt-1 block text-[11px] text-[#78847C] dark:text-[#B1BDB4]">{new Date(set.decidedAt).toLocaleString()}{set.decisionByName ? ` · ${set.decisionByName}` : ''}</span>}
                    </td>
                    <td className="px-4 py-4">
                      {set.status === 'PENDING' && canRespondToPayments && set.toMemberId === currentUser?.id ? <div className="flex flex-wrap gap-1.5">
                        <Button size="sm" variant="primary" disabled={Boolean(decidingSettlementId)} isLoading={decidingSettlementId === set.id} onClick={() => void decidePayment(set, 'CONFIRMED')}>Confirm</Button>
                        <Button size="sm" variant="outline" disabled={Boolean(decidingSettlementId)} onClick={() => void decidePayment(set, 'REJECTED')}>Reject</Button>
                      </div> : <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">{set.status === 'PENDING' ? 'Waiting for creditor' : 'No action needed'}</span>}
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
        title="Pay Debt"
        description="Record a partial or full repayment for your debt."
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
            {displayDebts
              .filter((d) => canPayDebt({
                role: activeWorkspace?.role,
                permissions: paymentPermissions,
                currentUserId: currentUser?.id,
                debt: d,
              }))
              .map((d) => {
                const debtor = d.debtor?.fullName || 'Roommate';
                const creditor = d.creditor?.fullName || 'Creditor';
                const rem = Number(d.remainingAmount);
                return (
                  <option key={d.id} value={d.id}>
                    {debtor} owes {creditor} - {formatDebtCurrency(rem)} ({d.source === 'MANUAL' ? d.description || 'Personal debt' : d.expense?.title || 'Shared expense'})
                  </option>
                );
              })}
          </Select>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Payment Amount (TND / DT)"
              type="number"
              step="0.01"
              min="0.01"
              max={displayDebts.find((debt) => debt.id === selectedDebtId)?.remainingAmount}
              placeholder="0.00"
              value={settleAmount}
              onChange={(e) => setSettleAmount(e.target.value)}
              required
            />

            {displayDebts.find((debt) => debt.id === selectedDebtId) && (() => {
              const selected = displayDebts.find((debt) => debt.id === selectedDebtId)!;
              return (
                <div className="col-span-2 rounded-xl bg-[#F3F5F2] p-3 text-sm text-[#78847C] dark:bg-[#1D2A23] dark:text-[#B1BDB4]">
                  <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{selected.source === 'MANUAL' ? selected.description || 'Personal debt' : selected.expense?.title || 'Shared expense'}</p>
                  <p>Creditor: <strong>{selected.creditor?.fullName || members.find((member) => member.userId === selected.creditorId)?.name || 'Creditor'}</strong></p>
                  <p>Original amount: <strong>{formatDebtCurrency(Number(selected.amount))}</strong></p>
                  <p>Already paid: <strong>{formatDebtCurrency(debtDisplayAmounts(selected).paidAmount)}</strong></p>
                  <p>Remaining amount: <strong>{formatDebtCurrency(Number(selected.remainingAmount))}</strong></p>
                  <p>Currency: <strong>TND (DT)</strong></p>
                </div>
              );
            })()}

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
            Note: The creditor confirms this payment before it changes the debt balance. Rejected requests remain in history.
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Submitting...' : 'Submit for creditor confirmation'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
