import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Pencil,
  Plus,
  Search,
  UserX,
  X,
} from 'lucide-react';
import { apiRequest, downloadPayslipPdf, formatMoney, formatMonthLabel, getInitials } from '../api';
import { ConfirmDialog } from './ConfirmDialog';
import type {
  BonusDto,
  DepartmentDto,
  EmployeeDto,
  IncentiveDto,
  PayrollDto,
  PerkDto,
  SalaryStructureDto,
} from '../types';

interface EmployeesPageProps {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

interface EmployeeDetail {
  employee: EmployeeDto;
  salaryStructure: SalaryStructureDto | null;
  payslips: PayrollDto[];
  bonuses: BonusDto[];
  incentives: IncentiveDto[];
  perks: PerkDto[];
}

export function EmployeesPage({ onSuccess, onError }: EmployeesPageProps) {
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [employees, setEmployees] = useState<EmployeeDto[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Add/Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeDto | null>(null);
  const [saving, setSaving] = useState(false);

  const [employeeCode, setEmployeeCode] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [hireDate, setHireDate] = useState(new Date().toISOString().slice(0, 10));
  const [basicSalary, setBasicSalary] = useState('6500.00');
  const [allowances, setAllowances] = useState('800.00');
  const [deductions, setDeductions] = useState('1100.00');

  // Deactivate confirm
  const [deactivateTarget, setDeactivateTarget] = useState<EmployeeDto | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  // Detail drawer
  const [detail, setDetail] = useState<EmployeeDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    apiRequest<DepartmentDto[]>('/api/departments')
      .then(setDepartments)
      .catch(() => {
        // handled when listing employees
      });
  }, []);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '8' });
      if (search.trim()) params.set('search', search.trim());
      if (deptFilter) params.set('departmentId', deptFilter);
      if (statusFilter) params.set('status', statusFilter);

      const res = await apiRequest<{
        items: EmployeeDto[];
        total: number;
        totalPages: number;
      }>(`/api/employees?${params.toString()}`);

      setEmployees(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load employees.');
    } finally {
      setLoading(false);
    }
  }, [page, search, deptFilter, statusFilter, onError]);

  useEffect(() => {
    const timer = window.setTimeout(loadEmployees, 180);
    return () => window.clearTimeout(timer);
  }, [loadEmployees]);

  const openCreate = () => {
    setEditing(null);
    setEmployeeCode(`EMP-${Math.floor(1010 + Math.random() * 8900)}`);
    setFirstName('');
    setLastName('');
    setEmail('');
    setPhone('');
    setJobTitle('');
    setDepartmentId(departments[0] ? String(departments[0].id) : '');
    setHireDate(new Date().toISOString().slice(0, 10));
    setBasicSalary('6500.00');
    setAllowances('800.00');
    setDeductions('1100.00');
    setModalOpen(true);
  };

  const openEdit = (emp: EmployeeDto) => {
    setEditing(emp);
    setEmployeeCode(emp.employeeCode);
    setFirstName(emp.firstName);
    setLastName(emp.lastName);
    setEmail(emp.email);
    setPhone(emp.phone || '');
    setJobTitle(emp.jobTitle);
    setDepartmentId(String(emp.departmentId));
    setHireDate(emp.hireDate);
    setModalOpen(true);
  };

  const openDetail = async (emp: EmployeeDto) => {
    setDetailLoading(true);
    setDetail({
      employee: emp,
      salaryStructure: null,
      payslips: [],
      bonuses: [],
      incentives: [],
      perks: [],
    });
    try {
      const data = await apiRequest<EmployeeDetail>(`/api/employees/${emp.id}`);
      setDetail(data);
    } catch (err) {
      setDetail(null);
      onError(err instanceof Error ? err.message : 'Failed to load employee profile.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/api/employees/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            firstName,
            lastName,
            email,
            phone,
            jobTitle,
            departmentId: Number(departmentId),
            hireDate,
          }),
        });
        onSuccess(`Updated profile for ${firstName} ${lastName}.`);
      } else {
        await apiRequest('/api/employees', {
          method: 'POST',
          body: JSON.stringify({
            employeeCode,
            firstName,
            lastName,
            email,
            phone,
            jobTitle,
            departmentId: Number(departmentId),
            hireDate,
            basicSalary,
            allowances,
            deductions,
          }),
        });
        onSuccess(`Added ${firstName} ${lastName} to the directory.`);
      }
      setModalOpen(false);
      loadEmployees();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save employee.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDeactivate = async () => {
    if (!deactivateTarget) return;
    setDeactivating(true);
    try {
      await apiRequest(`/api/employees/${deactivateTarget.id}/deactivate`, {
        method: 'POST',
      });
      onSuccess(`Deactivated ${deactivateTarget.fullName}.`);
      setDeactivateTarget(null);
      loadEmployees();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to deactivate employee.');
    } finally {
      setDeactivating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-slate-600">
          Directory of all personnel records ({total} total).
        </p>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Add employee
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, email, code, or role..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
          />
        </div>

        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => {
            setDeptFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#1D4ED8] focus:outline-none"
        >
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#1D4ED8] focus:outline-none"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4, 5].map((k) => (
              <div key={k} className="h-12 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : employees.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-900">No matching employees</p>
            <p className="mt-1 text-sm text-slate-500">
              Try adjusting your filters or add a new employee record.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Employee</th>
                    <th className="px-6 py-3">Code</th>
                    <th className="px-6 py-3">Department</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {employees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-3">
                          {emp.avatarUrl ? (
                            <img
                              src={emp.avatarUrl}
                              alt={emp.fullName}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 rounded-full object-cover"
                            />
                          ) : (
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                              {getInitials(emp.fullName)}
                            </div>
                          )}
                          <div>
                            <p className="font-medium text-slate-900">{emp.fullName}</p>
                            <p className="text-xs text-slate-500">
                              {emp.jobTitle} · {emp.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-3.5 font-mono text-xs text-slate-600 tabular-nums">
                        {emp.employeeCode}
                      </td>
                      <td className="px-6 py-3.5 text-slate-700">{emp.departmentName}</td>
                      <td className="px-6 py-3.5 text-xs font-medium">
                        <span
                          className={
                            emp.employmentStatus === 'ACTIVE'
                              ? 'text-emerald-700'
                              : 'text-slate-500'
                          }
                        >
                          {emp.employmentStatus === 'ACTIVE' ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => openDetail(emp)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(emp)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          {emp.employmentStatus === 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => setDeactivateTarget(emp)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline whitespace-nowrap"
                            >
                              <UserX className="h-3.5 w-3.5" />
                              Deactivate
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 px-6 py-3 text-xs text-slate-600">
              <span className="tabular-nums">
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                {editing ? 'Edit employee' : 'Add employee'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {!editing && (
                <div>
                  <label className="block text-sm font-medium text-slate-700">Employee code</label>
                  <input
                    type="text"
                    required
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
                    className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700">Department</label>
                <select
                  required
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">First name</label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Last name</label>
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Work email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Job title</label>
                <input
                  type="text"
                  required
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Hire date</label>
                <input
                  type="date"
                  required
                  value={hireDate}
                  onChange={(e) => setHireDate(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              {!editing && (
                <>
                  <div className="sm:col-span-2 border-t border-slate-100 pt-3">
                    <p className="text-xs font-semibold text-slate-700">
                      Initial monthly salary structure (USD)
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Basic salary</label>
                    <input
                      type="text"
                      value={basicSalary}
                      onChange={(e) => setBasicSalary(e.target.value)}
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Allowances</label>
                    <input
                      type="text"
                      value={allowances}
                      onChange={(e) => setAllowances(e.target.value)}
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Deductions</label>
                    <input
                      type="text"
                      value={deductions}
                      onChange={(e) => setDeductions(e.target.value)}
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                </>
              )}

              <div className="sm:col-span-2 mt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Save changes' : 'Create employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Employee Profile Slide-Over Drawer */}
      {detail && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">Employee profile</h2>
              <button
                type="button"
                onClick={() => setDetail(null)}
                aria-label="Close profile"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="flex items-center gap-4">
                {detail.employee.avatarUrl ? (
                  <img
                    src={detail.employee.avatarUrl}
                    alt={detail.employee.fullName}
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-base font-semibold text-slate-700">
                    {getInitials(detail.employee.fullName)}
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    {detail.employee.fullName}
                  </h3>
                  <p className="text-sm text-slate-600">{detail.employee.jobTitle}</p>
                  <p className="text-xs text-slate-500">
                    {detail.employee.employeeCode} · {detail.employee.departmentName}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border-y border-slate-100 py-4 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Email</p>
                  <p className="mt-0.5 break-all font-medium text-slate-800">
                    {detail.employee.email}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Phone</p>
                  <p className="mt-0.5 font-medium text-slate-800">
                    {detail.employee.phone || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Hire date</p>
                  <p className="mt-0.5 font-mono text-slate-800 tabular-nums">
                    {detail.employee.hireDate}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Status</p>
                  <p className="mt-0.5 font-medium text-slate-800">
                    {detail.employee.employmentStatus === 'ACTIVE' ? 'Active' : 'Inactive'}
                  </p>
                </div>
              </div>

              {detailLoading ? (
                <div className="h-24 animate-pulse rounded bg-slate-100" />
              ) : (
                <>
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">Salary structure</h4>
                    {detail.salaryStructure ? (
                      <div className="mt-2 grid grid-cols-3 gap-3 rounded-lg border border-slate-100 bg-slate-50 p-3.5 text-xs">
                        <div>
                          <span className="text-slate-500">Basic</span>
                          <p className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
                            {formatMoney(detail.salaryStructure.basicSalary)}
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500">Allowances</span>
                          <p className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
                            {formatMoney(detail.salaryStructure.allowances)}
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500">Deductions</span>
                          <p className="mt-1 font-mono font-semibold text-red-700 tabular-nums">
                            -{formatMoney(detail.salaryStructure.deductions)}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">No salary structure assigned yet.</p>
                    )}
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">Payslip history</h4>
                    {detail.payslips.length === 0 ? (
                      <p className="mt-1 text-xs text-slate-500">No payslips generated yet.</p>
                    ) : (
                      <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {detail.payslips.map((slip) => (
                          <div
                            key={slip.id}
                            className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                          >
                            <div>
                              <p className="font-medium text-slate-900">
                                {formatMonthLabel(slip.payrollMonth)}
                              </p>
                              <p className="text-slate-500">{slip.status}</p>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                {formatMoney(slip.netPay)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadPayslipPdf(
                                    slip.id,
                                    `payslip-${detail.employee.employeeCode}-${slip.payrollMonth}.pdf`,
                                  ).catch((e) => onError(e.message))
                                }
                                className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] hover:underline"
                              >
                                <Download className="h-3.5 w-3.5" />
                                PDF
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        title="Deactivate employee?"
        description={
          deactivateTarget
            ? `${deactivateTarget.fullName} (${deactivateTarget.employeeCode}) will be marked inactive and excluded from future payroll runs. Past payslips remain preserved.`
            : ''
        }
        confirmLabel="Deactivate"
        busy={deactivating}
        onConfirm={confirmDeactivate}
        onCancel={() => setDeactivateTarget(null)}
      />
    </div>
  );
}
