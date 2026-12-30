import { useCallback, useEffect, useState } from 'react';
import { Calculator, CheckCircle2, Download, Lock } from 'lucide-react';
import { apiRequest, currentMonth, downloadPayslipPdf, formatMoney, formatMonthLabel } from '../api';
import { ConfirmDialog } from './ConfirmDialog';
import type { PayrollListResponse } from '../types';

interface PayrollPageProps {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export function PayrollPage({ onSuccess, onError }: PayrollPageProps) {
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState<PayrollListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [finalizeOpen, setFinalizeOpen] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const loadPayroll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<PayrollListResponse>(
        `/api/payrolls?month=${encodeURIComponent(month)}`,
      );
      setData(res);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load payroll.');
    } finally {
      setLoading(false);
    }
  }, [month, onError]);

  useEffect(() => {
    loadPayroll();
  }, [loadPayroll]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await apiRequest<
        PayrollListResponse & { generated: number; skippedFinalized: number }
      >('/api/payrolls/generate', {
        method: 'POST',
        body: JSON.stringify({ month }),
      });
      setData(res);
      onSuccess(
        `Generated payroll for ${res.generated} active employee(s)${
          res.skippedFinalized > 0 ? ` (${res.skippedFinalized} finalized skipped)` : ''
        }.`,
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to generate payroll.');
    } finally {
      setGenerating(false);
    }
  };

  const handleFinalize = async () => {
    setFinalizing(true);
    try {
      const res = await apiRequest<PayrollListResponse & { finalizedCount: number }>(
        '/api/payrolls/finalize',
        {
          method: 'POST',
          body: JSON.stringify({ month }),
        },
      );
      setData(res);
      setFinalizeOpen(false);
      onSuccess(`Finalized ${res.finalizedCount} payroll record(s) for ${formatMonthLabel(month)}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to finalize payroll.');
    } finally {
      setFinalizing(false);
    }
  };

  const handleDownload = async (id: number, code: string) => {
    setDownloadingId(id);
    try {
      await downloadPayslipPdf(id, `payslip-${code}-${month}.pdf`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to download PDF payslip.');
    } finally {
      setDownloadingId(null);
    }
  };

  const hasDrafts = (data?.summary.draftCount ?? 0) > 0;
  const allFinalized =
    (data?.summary.count ?? 0) > 0 && data?.summary.draftCount === 0;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <label htmlFor="payroll-month" className="text-sm font-medium text-slate-700">
            Pay period
          </label>
          <input
            id="payroll-month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating || allFinalized}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Calculator className="h-4 w-4" />
            {generating ? 'Generating...' : 'Generate payroll'}
          </button>
          <button
            type="button"
            onClick={() => setFinalizeOpen(true)}
            disabled={!hasDrafts}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap"
          >
            <Lock className="h-4 w-4" />
            Finalise month
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      {data && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Total net payable</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(data.summary.totalNetPay)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Employees processed</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {data.summary.count}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Cycle status</p>
            <p className="mt-1.5 flex items-center gap-2 text-base font-semibold text-slate-900">
              {allFinalized ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Finalized
                </>
              ) : hasDrafts ? (
                `Draft (${data.summary.draftCount} pending finalization)`
              ) : (
                'Not generated yet'
              )}
            </p>
          </div>
        </div>
      )}

      {/* Payroll Breakdown Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4].map((k) => (
              <div key={k} className="h-12 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-900">
              No payroll generated for {formatMonthLabel(month)}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Click Generate payroll to calculate net pay from salary structures, bonuses,
              incentives, and cash perks.
            </p>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF]"
            >
              <Calculator className="h-4 w-4" />
              Generate payroll
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Employee</th>
                  <th className="px-3 py-3 text-right">Basic</th>
                  <th className="px-3 py-3 text-right">Allowances</th>
                  <th className="px-3 py-3 text-right">Bonus</th>
                  <th className="px-3 py-3 text-right">Incentive</th>
                  <th className="px-3 py-3 text-right">Cash perks</th>
                  <th className="px-3 py-3 text-right">Deductions</th>
                  <th className="px-3 py-3 text-right">Net pay</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Payslip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{row.employeeName}</p>
                      <p className="text-xs text-slate-500">
                        {row.employeeCode} · {row.departmentName}
                      </p>
                      {Number(row.nonCashPerksTotal) > 0 && (
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          Excl. non-cash perk: {formatMoney(row.nonCashPerksTotal)}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                      {formatMoney(row.basicSalary)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                      {formatMoney(row.allowances)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                      {formatMoney(row.bonusTotal)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                      {formatMoney(row.incentiveTotal)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                      {formatMoney(row.cashPerksTotal)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums text-red-700">
                      -{formatMoney(row.deductions)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {formatMoney(row.netPay)}
                    </td>
                    <td className="px-3 py-3.5 text-xs font-medium">
                      <span
                        className={
                          row.status === 'FINALIZED' ? 'text-emerald-700' : 'text-amber-700'
                        }
                      >
                        {row.status === 'FINALIZED' ? 'Finalized' : 'Draft'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleDownload(row.id, row.employeeCode)}
                        disabled={downloadingId === row.id}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline disabled:opacity-50 whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {downloadingId === row.id ? '...' : 'PDF'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-slate-500">
        Formula: Net pay = basic + allowances + bonus + incentives + cash perks − deductions.
        Non-cash perks are recorded for visibility and excluded from net pay.
      </p>

      <ConfirmDialog
        open={finalizeOpen}
        title={`Finalise ${formatMonthLabel(month)} payroll?`}
        description="Finalising locks all draft payroll records and prevents further changes to bonuses, incentives, or perks for this month."
        confirmLabel="Finalise payroll"
        variant="primary"
        busy={finalizing}
        onConfirm={handleFinalize}
        onCancel={() => setFinalizeOpen(false)}
      />
    </div>
  );
}
