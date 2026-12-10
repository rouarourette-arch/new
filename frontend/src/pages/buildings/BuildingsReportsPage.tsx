import React, { useState, useEffect, useRef } from 'react';
import {
  FileSpreadsheet,
  Download,
  TrendingUp,
  ShieldCheck,
  Calendar,
  DollarSign,
  PieChart as PieIcon,
  Layers,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { BarChart } from '../../components/charts/BarChart';
import { DonutChart } from '../../components/charts/DonutChart';
import { useData } from '../../contexts/DataContext';
import { buildingsService } from '../../services/buildingsService';

export const BuildingsReportsPage: React.FC = () => {
  const { activeWorkspace } = useData();
  const [reportData, setReportData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const requestId = useRef(0);

  const fetchReport = async () => {
    const request = ++requestId.current;
    const workspaceId = activeWorkspace.id;
    setLoading(true);
    setError(null);
    try {
      const data = await buildingsService.getFinancialReport(workspaceId, { startDate: startDate || undefined, endDate: endDate || undefined });
      if (request === requestId.current) setReportData(data);
    } catch (err) {
      if (request === requestId.current) {
        setReportData(null);
        setError(err instanceof Error ? err.message : 'Financial report could not be loaded.');
      }
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [activeWorkspace.id, startDate, endDate]);

  const handleExportCSV = () => {
    if (!reportData) return;
    const unitList = reportData.unitBalances || [];

    const rows = [
      ['"Unit Number"', '"Total Assessed Due (TND)"', '"Total Paid (TND)"', '"Balance (TND)"', '"Status"'],
      ...unitList.map((u: any) => [
        `"Unit ${u.unitNumber ?? u.number ?? 'N/A'}"`,
        Number(u.totalDue).toFixed(2),
        Number(u.totalPaid).toFixed(2),
        Number(u.balance).toFixed(2),
        `"${u.status}"`,
      ]),
    ];
    const csvContent =
      'data:text/csv;charset=utf-8,' + encodeURIComponent(rows.map((e) => e.join(',')).join('\n'));
    const link = document.createElement('a');
    link.setAttribute('href', csvContent);
    link.setAttribute('download', `${(activeWorkspace?.name || 'Building').replace(/\s+/g, '_')}_Financial_Report.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading) return <Card className="text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading report from the Nestora backend…</Card>;
  if (error || !reportData) return <Card className="space-y-3 border border-red-200 dark:border-red-800"><p role="alert" className="text-sm text-red-700 dark:text-red-300">Financial report unavailable{error ? `: ${error}` : '.'}</p><Button variant="outline" onClick={fetchReport}>Retry</Button></Card>;

  const totalExpenses = Number(reportData.totalExpenses);
  const totalBilled = Number(reportData.totalBilled);
  const totalCollected = Number(reportData.totalCollected);
  const outstandingBalance = Number(reportData.totalOutstanding);
  const collectionRate = Number(reportData.collectionRate);
  const totalOverdue = Number(reportData.totalOverdue ?? 0);
  const rentSummary = reportData.financialCategories?.rent ?? { billed: 0, paid: 0, outstanding: 0 };
  const duesSummary = reportData.financialCategories?.monthlyDues ?? { billed: 0, paid: 0, outstanding: 0 };

  const categoryBreakdown = reportData?.categoryBreakdown || [];
  const unitBalances = reportData?.unitBalances || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Financial Reports, Audits & Assessment Analytics
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            {reportData.scope === 'APARTMENT' ? 'Your apartment financial activity' : 'Building expenditure, collections reconciliation, and apartment balances'} for {activeWorkspace.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
            onClick={fetchReport}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            icon={<Download className="w-4 h-4" />}
            onClick={handleExportCSV}
          >
            Export CSV Ledger
          </Button>
        </div>
      </div>

      <Card className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-[#78847C] dark:text-[#B1BDB4]">From<input aria-label="Report start date" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="mt-1 block rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] bg-white dark:bg-[#1D2A23] px-3 py-2 text-sm text-[#202B25] dark:text-[#F1F4F0]" /></label>
        <label className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Through<input aria-label="Report end date" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className="mt-1 block rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] bg-white dark:bg-[#1D2A23] px-3 py-2 text-sm text-[#202B25] dark:text-[#F1F4F0]" /></label>
        <Button variant="outline" onClick={() => { setStartDate(''); setEndDate(''); }}>All dates</Button>
      </Card>


      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#E7EFE8] dark:bg-[#354A3D] text-[#234B3A] dark:text-[#8FAF9A] flex items-center justify-center shrink-0">
            <DollarSign className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Total Incurred Expenses
            </p>
            <h3 className="text-xl font-extrabold text-[#202B25] dark:text-[#F1F4F0]">
              {Number(totalExpenses).toFixed(2)} TND
            </h3>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-100/60 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Total Billed (Rent, Utilities & Dues)
            </p>
            <h3 className="text-xl font-extrabold text-blue-700 dark:text-blue-400">
              {Number(totalBilled).toFixed(2)} TND
            </h3>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100/60 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Collected ({collectionRate.toFixed(1)}%)
            </p>
            <h3 className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400">
              {Number(totalCollected).toFixed(2)} TND
            </h3>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-100/60 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">
              Outstanding Receivables
            </p>
            <h3 className="text-xl font-extrabold text-amber-700 dark:text-amber-400">
              {Number(outstandingBalance).toFixed(2)} TND
            </h3>
          </div>
        </Card>
        <Card className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-100/60 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 flex items-center justify-center shrink-0"><AlertCircle className="w-6 h-6" /></div>
          <div><p className="text-xs uppercase font-semibold text-[#78847C] dark:text-[#B1BDB4]">Overdue</p><h3 className="text-xl font-extrabold text-rose-700 dark:text-rose-400">{totalOverdue.toFixed(2)} TND</h3></div>
        </Card>
      </div>

      {/* Category Breakdown & Capital Fund Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card className="space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#E3EAE4] dark:border-[#354A3D]">
            <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
              Expense Breakdown: Utilities & Shared Costs
            </h2>
            <Badge variant="primary" size="sm">Audited Cost Distribution</Badge>
          </div>
          <div className="space-y-3">
            {categoryBreakdown.length > 0 ? (
              categoryBreakdown.map((item: any, idx: number) => {
                const itemTotal = Number(item.total ?? item.totalAmount ?? 0);
                const pct = totalExpenses > 0 ? ((itemTotal / totalExpenses) * 100).toFixed(1) : '0';
                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                      <span>{(item.category || 'General').replace('_', ' ')}</span>
                      <span>{itemTotal.toFixed(2)} TND ({pct}%)</span>
                    </div>
                    <div className="w-full bg-[#E3EAE4] dark:bg-[#354A3D] rounded-full h-2">
                      <div
                        className="bg-[#234B3A] dark:bg-[#8FAF9A] h-2 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] py-4 text-center">
                No expense categorization recorded yet for this billing cycle.
              </p>
            )}
          </div>
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#E3EAE4] dark:border-[#354A3D]">
            <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
              Collections Performance & Quota Settlement
            </h2>
            <Badge variant="success" size="sm">Collection Status</Badge>
          </div>
          <div className="p-4 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#78847C] dark:text-[#B1BDB4]">Recovery Efficiency:</span>
              <span className="font-extrabold text-[#234B3A] dark:text-[#8FAF9A] text-sm">
                {collectionRate.toFixed(1)}%
              </span>
            </div>
            <div className="w-full bg-[#E3EAE4] dark:bg-[#354A3D] rounded-full h-2.5">
              <div
                className="bg-emerald-600 dark:bg-emerald-400 h-2.5 rounded-full transition-all"
                style={{ width: `${Math.min(100, collectionRate)}%` }}
              />
            </div>
            <p className="text-[11px] text-[#78847C] dark:text-[#B1BDB4] leading-relaxed">
              Monthly building dues are the equal share of eligible shared operating costs across apartments occupied during the month. Rent remains a separate apartment obligation.
            </p>
            <p className="text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0]">
              Rent: {Number(rentSummary.billed).toFixed(2)} TND billed · {Number(rentSummary.paid).toFixed(2)} TND received · {Number(rentSummary.outstanding).toFixed(2)} TND outstanding
            </p>
            <p className="text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0]">
              Monthly dues: {Number(duesSummary.billed).toFixed(2)} TND billed · {Number(duesSummary.paid).toFixed(2)} TND received · {Number(duesSummary.outstanding).toFixed(2)} TND outstanding
            </p>
          </div>
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Monthly actuals</h2>
        {(reportData.monthlySummary ?? []).length ? <div className="space-y-2">{reportData.monthlySummary.map((month: any) => <div key={month.month} className="flex flex-col gap-1 border-b border-[#E3EAE4] dark:border-[#354A3D] pb-2 text-sm"><span>{month.month} · Shared expenses {Number(month.expenses).toFixed(2)} TND</span><span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Rent paid {Number(month.rentPayments).toFixed(2)} TND · Monthly dues paid {Number(month.monthlyDuesPayments).toFixed(2)} TND · Other shared payments {Number(month.sharedPayments).toFixed(2)} TND · Utilities paid {Number(month.utilityPayments).toFixed(2)} TND</span></div>)}</div> : <p className="text-sm text-[#78847C] dark:text-[#B1BDB4]">No recorded expenses or payments in this date range.</p>}
      </Card>

      {/* Unit Balances Ledger Card */}
      <Card padding="none" className="overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
          <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
            Parcel Assessments & Balance Ledger ({unitBalances.length} Units)
          </h2>
          <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
            Reconciled via PostgreSQL backend
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F3F5F2]/70 dark:bg-[#1D2A23] text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
              <tr>
                <th className="py-3 px-4">Unit #</th>
                <th className="py-3 px-4 font-mono">Assessed Total</th>
                <th className="py-3 px-4 font-mono">Total Paid</th>
                <th className="py-3 px-4 font-mono">Outstanding Balance</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {unitBalances.map((u: any, idx: number) => {
                const unitNum = u.unitNumber ?? u.number ?? 'N/A';
                const assessed = Number(u.totalDue ?? u.totalBilled ?? 0);
                const paid = Number(u.totalPaid ?? 0);
                const bal = Number(u.balance ?? u.totalOutstanding ?? 0);
                const isPaid = u.status === 'SETTLED' || bal <= 0;
                return (
                  <tr key={idx} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                    <td className="py-3.5 px-4 font-bold text-sm text-[#234B3A] dark:text-[#8FAF9A]">
                      Unit #{unitNum}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#202B25] dark:text-[#F1F4F0]">
                      {assessed.toFixed(2)} TND
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                      {paid.toFixed(2)} TND
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-xs text-amber-700 dark:text-amber-400">
                      {bal.toFixed(2)} TND
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <Badge variant={isPaid ? 'success' : 'warning'} size="sm" dot>
                        {isPaid ? 'Settled' : 'Pending Payment'}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
