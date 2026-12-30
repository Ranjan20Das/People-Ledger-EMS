import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiRequest, currentMonth, formatMoney } from '../api';
import type { CompensationOverviewDto } from '../types';

type CompTab = 'salaries' | 'bonuses' | 'incentives' | 'perks';

interface CompensationPageProps {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export function CompensationPage({ onSuccess, onError }: CompensationPageProps) {
  const [month, setMonth] = useState(currentMonth());
  const [tab, setTab] = useState<CompTab>('salaries');
  const [data, setData] = useState<CompensationOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);

  // Entry forms
  const [employeeId, setEmployeeId] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [paidInCash, setPaidInCash] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Salary editor state
  const [editingEmpId, setEditingEmpId] = useState<number | null>(null);
  const [basicSalary, setBasicSalary] = useState('');
  const [allowances, setAllowances] = useState('');
  const [deductions, setDeductions] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<CompensationOverviewDto>(
        `/api/compensation?month=${encodeURIComponent(month)}`,
      );
      setData(res);
      if (!employeeId && res.salaries.length > 0) {
        setEmployeeId(String(res.salaries[0].employeeId));
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load compensation data.');
    } finally {
      setLoading(false);
    }
  }, [month, employeeId, onError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const startSalaryEdit = (row: CompensationOverviewDto['salaries'][number]) => {
    setEditingEmpId(row.employeeId);
    setBasicSalary(row.salaryStructure?.basicSalary || '0.00');
    setAllowances(row.salaryStructure?.allowances || '0.00');
    setDeductions(row.salaryStructure?.deductions || '0.00');
    setEffectiveFrom(row.salaryStructure?.effectiveFrom || new Date().toISOString().slice(0, 10));
  };

  const saveSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmpId) return;
    setSaving(true);
    try {
      await apiRequest('/api/compensation/salary', {
        method: 'PUT',
        body: JSON.stringify({
          employeeId: editingEmpId,
          basicSalary,
          allowances,
          deductions,
          effectiveFrom,
        }),
      });
      onSuccess('Salary structure updated.');
      setEditingEmpId(null);
      loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update salary structure.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId || !title.trim() || !amount.trim()) {
      onError('Select an employee, enter a title, and enter a valid amount.');
      return;
    }
    setSaving(true);
    try {
      if (tab === 'bonuses') {
        await apiRequest('/api/compensation/bonuses', {
          method: 'POST',
          body: JSON.stringify({
            employeeId: Number(employeeId),
            title,
            amount,
            payrollMonth: month,
            notes,
          }),
        });
        onSuccess('Bonus assigned.');
      } else if (tab === 'incentives') {
        await apiRequest('/api/compensation/incentives', {
          method: 'POST',
          body: JSON.stringify({
            employeeId: Number(employeeId),
            title,
            amount,
            payrollMonth: month,
            notes,
          }),
        });
        onSuccess('Incentive assigned.');
      } else if (tab === 'perks') {
        await apiRequest('/api/compensation/perks', {
          method: 'POST',
          body: JSON.stringify({
            employeeId: Number(employeeId),
            title,
            amount,
            paidInCash,
            payrollMonth: month,
            notes,
          }),
        });
        onSuccess('Perk assigned.');
      }
      setTitle('');
      setAmount('');
      setNotes('');
      loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to add entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (kind: 'bonuses' | 'incentives' | 'perks', id: number) => {
    try {
      await apiRequest(`/api/compensation/${kind}/${id}`, { method: 'DELETE' });
      onSuccess('Entry removed.');
      loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to remove entry.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          {(
            [
              { id: 'salaries', label: 'Salaries' },
              { id: 'bonuses', label: 'Bonuses' },
              { id: 'incentives', label: 'Incentives' },
              { id: 'perks', label: 'Perks' },
            ] as Array<{ id: CompTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="comp-month" className="text-xs font-medium text-slate-600">
            Payroll month
          </label>
          <input
            id="comp-month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-sm text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>
      </div>

      {tab !== 'salaries' && (
        <form
          onSubmit={handleAddEntry}
          className="rounded-xl border border-slate-200 bg-white p-5"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            Assign {tab === 'bonuses' ? 'bonus' : tab === 'incentives' ? 'incentive' : 'perk'} for{' '}
            {month}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {tab === 'perks'
              ? 'Only perks marked Paid in cash are added to Net Pay.'
              : 'Included automatically when generating payroll for this month.'}
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              aria-label="Employee"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            >
              {data?.salaries.map((s) => (
                <option key={s.employeeId} value={s.employeeId}>
                  {s.employeeCode} — {s.employeeName}
                </option>
              ))}
            </select>

            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                tab === 'bonuses'
                  ? 'Bonus title'
                  : tab === 'incentives'
                    ? 'Incentive title'
                    : 'Perk title'
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />

            <input
              type="text"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount (e.g. 500.00)"
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none"
            />

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              {saving ? 'Saving...' : 'Assign'}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note"
              className="min-w-[240px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-[#1D4ED8] focus:outline-none"
            />
            {tab === 'perks' && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={paidInCash}
                  onChange={(e) => setPaidInCash(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                />
                Paid in cash (include in Net Pay)
              </label>
            )}
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4].map((k) => (
              <div key={k} className="h-12 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : !data ? null : tab === 'salaries' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Employee</th>
                  <th className="px-6 py-3 text-right">Basic</th>
                  <th className="px-6 py-3 text-right">Allowances</th>
                  <th className="px-6 py-3 text-right">Deductions</th>
                  <th className="px-6 py-3">Effective</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.salaries.map((row) => (
                  <tr key={row.employeeId} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-slate-900">{row.employeeName}</p>
                      <p className="text-xs text-slate-500">
                        {row.employeeCode} · {row.departmentName}
                      </p>
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono tabular-nums text-slate-800">
                      {row.salaryStructure ? formatMoney(row.salaryStructure.basicSalary) : '—'}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono tabular-nums text-slate-800">
                      {row.salaryStructure ? formatMoney(row.salaryStructure.allowances) : '—'}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono tabular-nums text-red-700">
                      {row.salaryStructure ? formatMoney(row.salaryStructure.deductions) : '—'}
                    </td>
                    <td className="px-6 py-3.5 font-mono text-xs text-slate-500 tabular-nums">
                      {row.salaryStructure?.effectiveFrom || 'Not set'}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => startSalaryEdit(row)}
                        className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
                      >
                        Edit structure
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {((tab === 'bonuses' && data.bonuses.length === 0) ||
              (tab === 'incentives' && data.incentives.length === 0) ||
              (tab === 'perks' && data.perks.length === 0)) ? (
              <div className="px-6 py-12 text-center text-sm text-slate-500">
                No {tab} assigned for {month}.
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Employee</th>
                    <th className="px-6 py-3">Title</th>
                    {tab === 'perks' && <th className="px-6 py-3">Payout type</th>}
                    <th className="px-6 py-3 text-right">Amount</th>
                    <th className="px-6 py-3 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(tab === 'bonuses'
                    ? data.bonuses
                    : tab === 'incentives'
                      ? data.incentives
                      : data.perks
                  ).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <p className="font-medium text-slate-900">{item.employeeName}</p>
                        <p className="font-mono text-xs text-slate-500">{item.employeeCode}</p>
                      </td>
                      <td className="px-6 py-3.5">
                        <p className="text-slate-900">{item.title}</p>
                        {item.notes && <p className="text-xs text-slate-500">{item.notes}</p>}
                      </td>
                      {tab === 'perks' && 'paidInCash' in item && (
                        <td className="px-6 py-3.5 text-xs font-medium">
                          <span className={item.paidInCash ? 'text-emerald-700' : 'text-slate-500'}>
                            {item.paidInCash ? 'Cash (in Net Pay)' : 'Non-cash benefit'}
                          </span>
                        </td>
                      )}
                      <td className="px-6 py-3.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatMoney(item.amount)}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(tab, item.id)}
                          aria-label={`Remove ${item.title}`}
                          className="rounded p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {editingEmpId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={saveSalary}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-lg space-y-4"
          >
            <h2 className="text-lg font-semibold text-slate-900">Update salary structure</h2>
            <div>
              <label className="block text-sm font-medium text-slate-700">Basic salary (USD)</label>
              <input
                type="text"
                required
                value={basicSalary}
                onChange={(e) => setBasicSalary(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Allowances (USD)</label>
              <input
                type="text"
                required
                value={allowances}
                onChange={(e) => setAllowances(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Deductions (USD)</label>
              <input
                type="text"
                required
                value={deductions}
                onChange={(e) => setDeductions(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Effective from</label>
              <input
                type="date"
                required
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingEmpId(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save structure'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
