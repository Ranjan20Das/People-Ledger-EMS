import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { apiRequest, downloadPayslipPdf, formatMoney, formatMonthLabel, getInitials } from '../api';
import type { PayrollDto, SalaryStructureDto, UserDto } from '../types';

interface ProfileResponse {
  user: UserDto;
  salaryStructure: SalaryStructureDto | null;
  payslips: PayrollDto[];
}

interface ProfilePageProps {
  onError: (msg: string) => void;
}

export function ProfilePage({ onError }: ProfilePageProps) {
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<ProfileResponse>('/api/profile/me')
      .then((res) => {
        if (active) setProfile(res);
      })
      .catch((err) => {
        if (active) onError(err instanceof Error ? err.message : 'Failed to load profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onError]);

  const handleDownload = async (slip: PayrollDto) => {
    setDownloadingId(slip.id);
    try {
      await downloadPayslipPdf(slip.id, `payslip-${slip.employeeCode}-${slip.payrollMonth}.pdf`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not download payslip PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (!profile) return null;

  const { user, salaryStructure, payslips } = profile;
  const emp = user.employee;

  return (
    <div className="space-y-6">
      {/* Personal Details Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center gap-4">
          {emp?.avatarUrl ? (
            <img
              src={emp.avatarUrl}
              alt={emp.fullName}
              referrerPolicy="no-referrer"
              className="h-16 w-16 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-lg font-semibold text-slate-700">
              {getInitials(emp?.fullName || user.fullName)}
            </div>
          )}
          <div>
            <h2 className="text-xl font-semibold text-slate-900">{emp?.fullName || user.fullName}</h2>
            <p className="text-sm text-slate-600">
              {emp ? `${emp.jobTitle} · ${emp.departmentName}` : user.role === 'ADMIN' ? 'Administrator / HR' : 'Employee'}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {user.email} · Signed in via {user.authProvider === 'GOOGLE' ? 'Google' : user.authProvider === 'BOTH' ? 'Email & Google' : 'Email'}
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs text-slate-500">Employee code</p>
            <p className="mt-1 font-mono font-medium text-slate-900 tabular-nums">
              {emp?.employeeCode || '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Department</p>
            <p className="mt-1 font-medium text-slate-900">{emp?.departmentName || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Phone</p>
            <p className="mt-1 font-medium text-slate-900">{emp?.phone || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Hire date</p>
            <p className="mt-1 font-mono font-medium text-slate-900 tabular-nums">
              {emp?.hireDate || '—'}
            </p>
          </div>
        </div>
      </div>

      {/* Salary Overview */}
      {salaryStructure && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Basic salary</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(salaryStructure.basicSalary)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Allowances</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(salaryStructure.allowances)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Standard deductions</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-red-700 tabular-nums">
              -{formatMoney(salaryStructure.deductions)}
            </p>
          </div>
        </div>
      )}

      {/* Payslips List */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-6 py-4">
          <h3 className="text-base font-semibold text-slate-900">My payslips</h3>
        </div>
        {payslips.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            {emp
              ? 'No payslips have been issued yet.'
              : 'Administrator account is not linked to an employee payroll record.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Month</th>
                  <th className="px-6 py-3 text-right">Basic</th>
                  <th className="px-6 py-3 text-right">Bonus &amp; incentives</th>
                  <th className="px-6 py-3 text-right">Cash perks</th>
                  <th className="px-6 py-3 text-right">Deductions</th>
                  <th className="px-6 py-3 text-right">Net pay</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payslips.map((slip) => {
                  const variable = Number(slip.bonusTotal) + Number(slip.incentiveTotal);
                  return (
                    <tr key={slip.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 font-medium text-slate-900">
                        {formatMonthLabel(slip.payrollMonth)}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                        {formatMoney(slip.basicSalary)}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                        {formatMoney(variable)}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                        {formatMoney(slip.cashPerksTotal)}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-xs tabular-nums text-red-700">
                        -{formatMoney(slip.deductions)}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                        {formatMoney(slip.netPay)}
                      </td>
                      <td className="px-6 py-3.5 text-xs font-medium text-slate-600">
                        {slip.status === 'FINALIZED' ? 'Finalized' : 'Draft'}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDownload(slip)}
                          disabled={downloadingId === slip.id}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:underline disabled:opacity-50 whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {downloadingId === slip.id ? '...' : 'Download'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
