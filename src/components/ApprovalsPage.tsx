import { useCallback, useEffect, useState } from 'react';
import { Check, UserCheck, X } from 'lucide-react';
import { apiRequest } from '../api';
import type { EmployeeDto, UserDto } from '../types';

interface ApprovalsPageProps {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export function ApprovalsPage({ onSuccess, onError }: ApprovalsPageProps) {
  const [users, setUsers] = useState<UserDto[]>([]);
  const [employees, setEmployees] = useState<EmployeeDto[]>([]);
  const [selectedEmp, setSelectedEmp] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [userList, empRes] = await Promise.all([
        apiRequest<UserDto[]>('/api/users'),
        apiRequest<{ items: EmployeeDto[] }>('/api/employees?all=true'),
      ]);
      setUsers(userList);
      setEmployees(empRes.items);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load user accounts.');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const unlinkedEmployees = employees.filter((e) => e.userId === null);

  const handleApprove = async (user: UserDto) => {
    const empId = selectedEmp[user.id] || user.employee?.id;
    if (!empId) {
      onError('Select an employee record to link before approving.');
      return;
    }
    setBusyId(user.id);
    try {
      await apiRequest(`/api/users/${user.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ employeeId: empId, role: 'EMPLOYEE' }),
      });
      onSuccess(`Approved ${user.fullName} and linked employee record.`);
      loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (user: UserDto) => {
    setBusyId(user.id);
    try {
      await apiRequest(`/api/users/${user.id}/reject`, { method: 'POST' });
      onSuccess(`Marked ${user.fullName} as rejected.`);
      loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = users.filter((u) => u.approvalStatus === 'PENDING').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-slate-600">
          Review newly registered accounts and link each approved employee to their HR record.
          {pendingCount > 0 ? ` ${pendingCount} waiting for review.` : ''}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-14 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : users.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            No registered user accounts yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Account</th>
                  <th className="px-6 py-3">Sign-in</th>
                  <th className="px-6 py-3">Role / Status</th>
                  <th className="px-6 py-3">Linked employee record</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isAdmin = u.role === 'ADMIN';
                  const currentEmpId = selectedEmp[u.id] || u.employee?.id || '';
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <p className="font-medium text-slate-900">{u.fullName}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-6 py-3.5 text-xs text-slate-600">
                        {u.authProvider === 'GOOGLE'
                          ? 'Google'
                          : u.authProvider === 'BOTH'
                            ? 'Email & Google'
                            : 'Email'}
                      </td>
                      <td className="px-6 py-3.5 text-xs">
                        <span className="font-medium text-slate-900">
                          {isAdmin ? 'Admin / HR' : 'Employee'}
                        </span>
                        <span className="mx-1.5 text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={
                            u.approvalStatus === 'APPROVED'
                              ? 'text-emerald-700'
                              : u.approvalStatus === 'REJECTED'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }
                        >
                          {u.approvalStatus === 'APPROVED'
                            ? 'Approved'
                            : u.approvalStatus === 'REJECTED'
                              ? 'Rejected'
                              : 'Pending'}
                        </span>
                      </td>
                      <td className="px-6 py-3.5">
                        {isAdmin ? (
                          <span className="text-xs text-slate-400">Administrator access</span>
                        ) : u.employee ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800">
                            <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                            {u.employee.employeeCode} — {u.employee.fullName}
                          </span>
                        ) : (
                          <select
                            aria-label={`Link employee record for ${u.fullName}`}
                            value={currentEmpId}
                            onChange={(e) =>
                              setSelectedEmp((prev) => ({
                                ...prev,
                                [u.id]: Number(e.target.value),
                              }))
                            }
                            className="w-full max-w-xs rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
                          >
                            <option value="">Select employee record...</option>
                            {unlinkedEmployees.map((emp) => (
                              <option key={emp.id} value={emp.id}>
                                {emp.employeeCode} — {emp.fullName} ({emp.departmentName})
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        {!isAdmin && u.approvalStatus !== 'APPROVED' ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleApprove(u)}
                              disabled={busyId === u.id}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60 whitespace-nowrap"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </button>
                            {u.approvalStatus !== 'REJECTED' && (
                              <button
                                type="button"
                                onClick={() => handleReject(u)}
                                disabled={busyId === u.id}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                              >
                                <X className="h-3.5 w-3.5" />
                                Decline
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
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
