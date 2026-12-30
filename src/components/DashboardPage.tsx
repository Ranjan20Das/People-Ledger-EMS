import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Download } from 'lucide-react';
import { apiRequest, downloadPayslipPdf, formatMoney, formatMonthLabel, getInitials } from '../api';
import type { AdminDashboardDto, AppPage, EmployeeDashboardDto } from '../types';

interface DashboardPageProps {
  onNavigate: (page: AppPage) => void;
  onError: (msg: string) => void;
}

export function DashboardPage({ onNavigate, onError }: DashboardPageProps) {
  const [data, setData] = useState<AdminDashboardDto | EmployeeDashboardDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<AdminDashboardDto | EmployeeDashboardDto>('/api/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) onError(err instanceof Error ? err.message : 'Failed to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onError]);

  const handleDownload = async (id: number, month: string) => {
    setDownloadingId(id);
    try {
      await downloadPayslipPdf(id, `payslip-${month}.pdf`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to download PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-sm text-slate-600">Unable to load dashboard summary.</p>
      </div>
    );
  }

  if (data.role === 'EMPLOYEE') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Department</p>
            <p className="mt-2 text-xl font-semibold text-slate-900">
              {data.employee?.departmentName || 'Unassigned'}
            </p>
            <p className="mt-1 text-xs text-slate-500">{data.employee?.jobTitle || ''}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Latest net pay</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {data.latestPayslip ? formatMoney(data.latestPayslip.netPay) : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {data.latestPayslip ? formatMonthLabel(data.latestPayslip.payrollMonth) : 'No payslips yet'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Issued payslips</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {data.payslipCount}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              View profile
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <h2 className="text-base font-semibold text-slate-900">Recent payslips</h2>
          </div>
          {data.recentPayslips.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              Your finalized payslips will appear here once payroll is processed.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Month</th>
                    <th className="px-6 py-3 text-right">Basic</th>
                    <th className="px-6 py-3 text-right">Deductions</th>
                    <th className="px-6 py-3 text-right">Net pay</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Payslip</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentPayslips.map((slip) => (
                    <tr key={slip.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 font-medium text-slate-900">
                        {formatMonthLabel(slip.payrollMonth)}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                        {formatMoney(slip.basicSalary)}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                        {formatMoney(slip.deductions)}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatMoney(slip.netPay)}
                      </td>
                      <td className="px-6 py-3.5 text-xs font-medium text-slate-600">
                        {slip.status === 'FINALIZED' ? 'Finalized' : 'Draft'}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDownload(slip.id, slip.payrollMonth)}
                          disabled={downloadingId === slip.id}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:underline disabled:opacity-50 whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {downloadingId === slip.id ? 'Preparing...' : 'PDF'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Active employees</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {data.totalEmployees}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('employees')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
          >
            Manage directory
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Departments</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {data.totalDepartments}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('departments')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
          >
            View departments
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Monthly payroll cost</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums xl:text-3xl">
            {formatMoney(data.monthlyPayrollCost)}
          </p>
          <p className="mt-2 text-xs text-slate-500">{formatMonthLabel(data.payrollMonthLabel)}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Pending approvals</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {data.pendingApprovals}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('approvals')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
          >
            Review accounts
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Chart + Department Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Monthly payroll trend</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Total net pay disbursed per payroll cycle (USD)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('payroll')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
            >
              Open payroll
            </button>
          </div>

          <div className="mt-6 h-64 w-full">
            {data.payrollTrend.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                Generate payroll to populate monthly trend data.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.payrollTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="month"
                    tick={{ fill: '#64748B', fontSize: 12 }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#64748B', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(value) => [formatMoney(Number(value)), 'Net Payroll']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      boxShadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="total" fill="#1D4ED8" radius={[6, 6, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4">
          <h2 className="text-base font-semibold text-slate-900">Headcount by department</h2>
          <p className="mt-0.5 text-xs text-slate-500">Active employees per unit</p>
          <div className="mt-5 divide-y divide-slate-100">
            {data.departmentBreakdown.map((dept) => {
              const pct = data.totalEmployees
                ? Math.round((dept.count / data.totalEmployees) * 100)
                : 0;
              return (
                <div key={dept.code} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-800">{dept.name}</span>
                    <span className="font-mono text-xs text-slate-600 tabular-nums">
                      {dept.count} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#1D4ED8]"
                      style={{ width: `${Math.max(pct, dept.count > 0 ? 6 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Team Directory Snapshot */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">Employee roster preview</h2>
          <button
            type="button"
            onClick={() => onNavigate('employees')}
            className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
          >
            View all
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-6 py-3">Employee</th>
                <th className="px-6 py-3">Code</th>
                <th className="px-6 py-3">Department</th>
                <th className="px-6 py-3">Role</th>
                <th className="px-6 py-3 text-right">Hired</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.recentEmployees.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3">
                    <div className="flex items-center gap-3">
                      {emp.avatarUrl ? (
                        <img
                          src={emp.avatarUrl}
                          alt={emp.fullName}
                          referrerPolicy="no-referrer"
                          className="h-8 w-8 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                          {getInitials(emp.fullName)}
                        </div>
                      )}
                      <div>
                        <p className="font-medium text-slate-900">{emp.fullName}</p>
                        <p className="text-xs text-slate-500">{emp.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-3 font-mono text-xs text-slate-600 tabular-nums">
                    {emp.employeeCode}
                  </td>
                  <td className="px-6 py-3 text-slate-700">{emp.departmentName}</td>
                  <td className="px-6 py-3 text-slate-700">{emp.jobTitle}</td>
                  <td className="px-6 py-3 text-right font-mono text-xs text-slate-500 tabular-nums">
                    {emp.hireDate}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
