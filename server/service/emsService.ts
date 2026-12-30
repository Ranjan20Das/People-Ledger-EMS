import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../exception/errors.ts';
import {
  toBonusDto,
  toDepartmentDto,
  toEmployeeDto,
  toIncentiveDto,
  toPayrollDto,
  toPerkDto,
  toSalaryDto,
  toUserDto,
} from '../mapper/mappers.ts';
import {
  compensationRepo,
  departmentRepo,
  employeeRepo,
  payrollRepo,
  userRepo,
} from '../repository/index.ts';
import { Money } from '../security/crypto.ts';
import type { UserEntity } from '../entity/types.ts';

export function getCurrentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export const emsService = {
  // Dashboard
  getDashboard(currentUser: UserEntity, linkedEmployeeId: number | null) {
    const activeMonth = getCurrentMonth();

    if (currentUser.role === 'ADMIN') {
      const departments = departmentRepo.findAll();
      const activeEmployees = employeeRepo.findAllActive();
      const pendingUsers = userRepo.findAll().filter((u) => u.approval_status === 'PENDING');
      const monthlyTotals = payrollRepo.getMonthlyTotals();
      const currentMonthPayrolls = payrollRepo.findByMonth(activeMonth);

      const monthlyPayrollCents =
        currentMonthPayrolls.length > 0
          ? currentMonthPayrolls.reduce((sum, p) => sum + p.net_pay_cents, 0)
          : monthlyTotals.length > 0
            ? monthlyTotals[monthlyTotals.length - 1].total_cents
            : 0;

      const latestPayrollMonth =
        currentMonthPayrolls.length > 0
          ? activeMonth
          : monthlyTotals.length > 0
            ? monthlyTotals[monthlyTotals.length - 1].payroll_month
            : activeMonth;

      const chartSeries = monthlyTotals.map((row) => ({
        month: row.payroll_month,
        total: Money.toNumber(row.total_cents),
        headcount: row.headcount,
      }));

      const deptBreakdown = departments.map((d) => ({
        name: d.name,
        code: d.code,
        count: Number(d.employee_count ?? 0),
      }));

      return {
        role: 'ADMIN' as const,
        totalEmployees: activeEmployees.length,
        totalDepartments: departments.length,
        pendingApprovals: pendingUsers.length,
        monthlyPayrollCost: Money.fromCents(monthlyPayrollCents),
        payrollMonthLabel: latestPayrollMonth,
        payrollTrend: chartSeries,
        departmentBreakdown: deptBreakdown,
        recentEmployees: activeEmployees.slice(0, 5).map(toEmployeeDto),
      };
    }

    if (!linkedEmployeeId) {
      return {
        role: 'EMPLOYEE' as const,
        approvalStatus: currentUser.approval_status,
        employee: null,
        latestPayslip: null,
        payslipCount: 0,
        recentPayslips: [],
      };
    }

    const employee = employeeRepo.findById(linkedEmployeeId)!;
    const payslips = payrollRepo.findByEmployee(linkedEmployeeId);
    const salary = compensationRepo.getSalaryByEmployee(linkedEmployeeId);

    return {
      role: 'EMPLOYEE' as const,
      approvalStatus: currentUser.approval_status,
      employee: toEmployeeDto(employee),
      salaryStructure: salary ? toSalaryDto(salary) : null,
      latestPayslip: payslips[0] ? toPayrollDto(payslips[0]) : null,
      payslipCount: payslips.length,
      recentPayslips: payslips.slice(0, 6).map(toPayrollDto),
    };
  },

  // Users & Approvals (Admin)
  listUsers() {
    const users = userRepo.findAll();
    return users.map((u) => {
      const emp = employeeRepo.findByUserId(u.id) ?? null;
      return toUserDto(u, emp);
    });
  },

  approveUser(userId: number, employeeId: number, role?: 'EMPLOYEE' | 'ADMIN') {
    const user = userRepo.findById(userId);
    if (!user) throw new NotFoundError('User account not found.');
    const emp = employeeRepo.findById(employeeId);
    if (!emp) throw new NotFoundError('Employee record not found.');
    if (emp.user_id !== null && emp.user_id !== user.id) {
      throw new ConflictError('This employee record is already linked to another user.');
    }
    employeeRepo.linkUser(employeeId, userId);
    const nextRole = role ?? user.role;
    const updatedUser = userRepo.updateApprovalAndRole(userId, 'APPROVED', nextRole);
    const linkedEmp = employeeRepo.findById(employeeId)!;
    return toUserDto(updatedUser, linkedEmp);
  },

  rejectUser(userId: number) {
    const user = userRepo.findById(userId);
    if (!user) throw new NotFoundError('User account not found.');
    if (user.role === 'ADMIN') {
      throw new ForbiddenError('Cannot reject an administrator account.');
    }
    const updated = userRepo.updateApprovalAndRole(userId, 'REJECTED', 'EMPLOYEE');
    return toUserDto(updated, employeeRepo.findByUserId(userId) ?? null);
  },

  // Departments
  listDepartments() {
    return departmentRepo.findAll().map(toDepartmentDto);
  },

  createDepartment(data: { name: string; code: string; description?: string | null }) {
    return toDepartmentDto(departmentRepo.create(data.name, data.code, data.description ?? null));
  },

  updateDepartment(id: number, data: { name: string; code: string; description?: string | null }) {
    if (!departmentRepo.findById(id)) throw new NotFoundError('Department not found.');
    return toDepartmentDto(
      departmentRepo.update(id, data.name, data.code, data.description ?? null),
    );
  },

  // Employees
  searchEmployees(params: {
    search?: string;
    departmentId?: number;
    status?: string;
    page: number;
    pageSize: number;
  }) {
    const { items, total } = employeeRepo.search(params);
    return {
      items: items.map(toEmployeeDto),
      total,
      page: params.page,
      pageSize: params.pageSize,
      totalPages: Math.max(1, Math.ceil(total / params.pageSize)),
    };
  },

  listAllEmployees() {
    return employeeRepo.findAll().map(toEmployeeDto);
  },

  getEmployeeDetail(id: number) {
    const emp = employeeRepo.findById(id);
    if (!emp) throw new NotFoundError('Employee not found.');
    const salary = compensationRepo.getSalaryByEmployee(id);
    const payslips = payrollRepo.findByEmployee(id);
    const bonuses = compensationRepo.listBonuses(undefined, id);
    const incentives = compensationRepo.listIncentives(undefined, id);
    const perks = compensationRepo.listPerks(undefined, id);
    return {
      employee: toEmployeeDto(emp),
      salaryStructure: salary ? toSalaryDto(salary) : null,
      payslips: payslips.map(toPayrollDto),
      bonuses: bonuses.map(toBonusDto),
      incentives: incentives.map(toIncentiveDto),
      perks: perks.map(toPerkDto),
    };
  },

  createEmployee(data: {
    employeeCode: string;
    firstName: string;
    lastName: string;
    email: string;
    phone?: string | null;
    jobTitle: string;
    departmentId: number;
    hireDate: string;
    basicSalary?: string;
    allowances?: string;
    deductions?: string;
  }) {
    if (!departmentRepo.findById(data.departmentId)) {
      throw new BadRequestError('Selected department does not exist.');
    }
    const emp = employeeRepo.create({
      employeeCode: data.employeeCode,
      departmentId: data.departmentId,
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
      phone: data.phone ?? null,
      jobTitle: data.jobTitle,
      hireDate: data.hireDate,
    });

    if (data.basicSalary !== undefined) {
      compensationRepo.upsertSalary({
        employeeId: emp.id,
        basicSalaryCents: Money.toCents(data.basicSalary),
        allowancesCents: Money.toCents(data.allowances || '0.00'),
        deductionsCents: Money.toCents(data.deductions || '0.00'),
        effectiveFrom: data.hireDate,
      });
    }
    return toEmployeeDto(emp);
  },

  updateEmployee(
    id: number,
    data: {
      firstName: string;
      lastName: string;
      email: string;
      phone?: string | null;
      jobTitle: string;
      departmentId: number;
      hireDate: string;
      employmentStatus?: 'ACTIVE' | 'INACTIVE';
    },
  ) {
    if (!employeeRepo.findById(id)) throw new NotFoundError('Employee not found.');
    if (!departmentRepo.findById(data.departmentId)) {
      throw new BadRequestError('Selected department does not exist.');
    }
    return toEmployeeDto(
      employeeRepo.update(id, {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone ?? null,
        jobTitle: data.jobTitle,
        departmentId: data.departmentId,
        hireDate: data.hireDate,
        employmentStatus: data.employmentStatus,
      }),
    );
  },

  deactivateEmployee(id: number) {
    if (!employeeRepo.findById(id)) throw new NotFoundError('Employee not found.');
    return toEmployeeDto(employeeRepo.setStatus(id, 'INACTIVE'));
  },

  // Compensation
  getCompensationOverview(month?: string) {
    const activeMonth = month || getCurrentMonth();
    const employees = employeeRepo.findAll();
    const salaries = employees.map((emp) => {
      const sal = compensationRepo.getSalaryByEmployee(emp.id);
      return {
        employeeId: emp.id,
        employeeCode: emp.employee_code,
        employeeName: `${emp.first_name} ${emp.last_name}`.trim(),
        departmentName: emp.department_name || '',
        employmentStatus: emp.employment_status,
        salaryStructure: sal ? toSalaryDto(sal) : null,
      };
    });
    return {
      month: activeMonth,
      salaries,
      bonuses: compensationRepo.listBonuses(activeMonth).map(toBonusDto),
      incentives: compensationRepo.listIncentives(activeMonth).map(toIncentiveDto),
      perks: compensationRepo.listPerks(activeMonth).map(toPerkDto),
    };
  },

  upsertSalary(data: {
    employeeId: number;
    basicSalary: string;
    allowances: string;
    deductions: string;
    effectiveFrom: string;
  }) {
    if (!employeeRepo.findById(data.employeeId)) throw new NotFoundError('Employee not found.');
    return toSalaryDto(
      compensationRepo.upsertSalary({
        employeeId: data.employeeId,
        basicSalaryCents: Money.toCents(data.basicSalary),
        allowancesCents: Money.toCents(data.allowances),
        deductionsCents: Money.toCents(data.deductions),
        effectiveFrom: data.effectiveFrom,
      }),
    );
  },

  addBonus(data: {
    employeeId: number;
    title: string;
    amount: string;
    payrollMonth: string;
    notes?: string | null;
  }) {
    if (!employeeRepo.findById(data.employeeId)) throw new NotFoundError('Employee not found.');
    this.assertMonthEditable(data.employeeId, data.payrollMonth);
    return toBonusDto(
      compensationRepo.createBonus({
        employeeId: data.employeeId,
        title: data.title,
        amountCents: Money.toCents(data.amount),
        payrollMonth: data.payrollMonth,
        notes: data.notes ?? null,
      }),
    );
  },

  deleteBonus(id: number) {
    if (!compensationRepo.deleteBonus(id)) throw new NotFoundError('Bonus not found.');
  },

  addIncentive(data: {
    employeeId: number;
    title: string;
    amount: string;
    payrollMonth: string;
    notes?: string | null;
  }) {
    if (!employeeRepo.findById(data.employeeId)) throw new NotFoundError('Employee not found.');
    this.assertMonthEditable(data.employeeId, data.payrollMonth);
    return toIncentiveDto(
      compensationRepo.createIncentive({
        employeeId: data.employeeId,
        title: data.title,
        amountCents: Money.toCents(data.amount),
        payrollMonth: data.payrollMonth,
        notes: data.notes ?? null,
      }),
    );
  },

  deleteIncentive(id: number) {
    if (!compensationRepo.deleteIncentive(id)) throw new NotFoundError('Incentive not found.');
  },

  addPerk(data: {
    employeeId: number;
    title: string;
    amount: string;
    paidInCash: boolean;
    payrollMonth: string;
    notes?: string | null;
  }) {
    if (!employeeRepo.findById(data.employeeId)) throw new NotFoundError('Employee not found.');
    this.assertMonthEditable(data.employeeId, data.payrollMonth);
    return toPerkDto(
      compensationRepo.createPerk({
        employeeId: data.employeeId,
        title: data.title,
        amountCents: Money.toCents(data.amount),
        paidInCash: data.paidInCash,
        payrollMonth: data.payrollMonth,
        notes: data.notes ?? null,
      }),
    );
  },

  deletePerk(id: number) {
    if (!compensationRepo.deletePerk(id)) throw new NotFoundError('Perk not found.');
  },

  assertMonthEditable(employeeId: number, month: string) {
    const existing = payrollRepo.findByEmployeeAndMonth(employeeId, month);
    if (existing && existing.status === 'FINALIZED') {
      throw new ConflictError(
        `Payroll for ${month} is already finalized and cannot be modified.`,
      );
    }
  },

  // Payroll
  listPayrollsByMonth(month: string) {
    const rows = payrollRepo.findByMonth(month);
    const totalNetCents = rows.reduce((sum, r) => sum + r.net_pay_cents, 0);
    const draftCount = rows.filter((r) => r.status === 'DRAFT').length;
    const finalizedCount = rows.filter((r) => r.status === 'FINALIZED').length;
    return {
      month,
      items: rows.map(toPayrollDto),
      summary: {
        count: rows.length,
        draftCount,
        finalizedCount,
        totalNetPay: Money.fromCents(totalNetCents),
      },
    };
  },

  generatePayrollForMonth(month: string) {
    const activeEmployees = employeeRepo.findAllActive();
    if (activeEmployees.length === 0) {
      throw new BadRequestError('No active employees found to generate payroll.');
    }

    let generated = 0;
    let skippedFinalized = 0;

    for (const emp of activeEmployees) {
      const existing = payrollRepo.findByEmployeeAndMonth(emp.id, month);
      if (existing && existing.status === 'FINALIZED') {
        skippedFinalized += 1;
        continue;
      }

      const salary = compensationRepo.getSalaryByEmployee(emp.id);
      const basicSalaryCents = salary?.basic_salary_cents ?? 0;
      const allowancesCents = salary?.allowances_cents ?? 0;
      const deductionsCents = salary?.deductions_cents ?? 0;

      const bonusTotalCents = compensationRepo
        .listBonuses(month, emp.id)
        .reduce((sum, b) => sum + b.amount_cents, 0);
      const incentiveTotalCents = compensationRepo
        .listIncentives(month, emp.id)
        .reduce((sum, i) => sum + i.amount_cents, 0);
      const perks = compensationRepo.listPerks(month, emp.id);
      const cashPerksTotalCents = perks
        .filter((p) => Boolean(p.paid_in_cash))
        .reduce((sum, p) => sum + p.amount_cents, 0);
      const nonCashPerksTotalCents = perks
        .filter((p) => !p.paid_in_cash)
        .reduce((sum, p) => sum + p.amount_cents, 0);

      const netPayCents = Money.computeNetPayCents({
        basicSalaryCents,
        allowancesCents,
        bonusTotalCents,
        incentiveTotalCents,
        cashPerksTotalCents,
        deductionsCents,
      });

      payrollRepo.upsertDraft({
        employeeId: emp.id,
        payrollMonth: month,
        basicSalaryCents,
        allowancesCents,
        bonusTotalCents,
        incentiveTotalCents,
        cashPerksTotalCents,
        nonCashPerksTotalCents,
        deductionsCents,
        netPayCents,
      });
      generated += 1;
    }

    return {
      ...this.listPayrollsByMonth(month),
      generated,
      skippedFinalized,
    };
  },

  finalizePayrollForMonth(month: string, adminUserId: number) {
    const rows = payrollRepo.findByMonth(month);
    if (rows.length === 0) {
      throw new BadRequestError(`No payroll records exist for ${month}. Generate payroll first.`);
    }
    const updated = payrollRepo.finalizeMonth(month, adminUserId);
    if (updated === 0) {
      throw new ConflictError(`All payroll records for ${month} are already finalized.`);
    }
    return {
      finalizedCount: updated,
      ...this.listPayrollsByMonth(month),
    };
  },

  getMyProfile(user: UserEntity, employeeId: number | null) {
    const employee = employeeId ? employeeRepo.findById(employeeId) ?? null : null;
    const salary = employeeId ? compensationRepo.getSalaryByEmployee(employeeId) ?? null : null;
    const payslips = employeeId ? payrollRepo.findByEmployee(employeeId) : [];
    return {
      user: toUserDto(user, employee),
      salaryStructure: salary ? toSalaryDto(salary) : null,
      payslips: payslips.map(toPayrollDto),
    };
  },

  getPayrollForPdf(payrollId: number, user: UserEntity, linkedEmployeeId: number | null) {
    const payroll = payrollRepo.findById(payrollId);
    if (!payroll) throw new NotFoundError('Payslip not found.');
    if (user.role !== 'ADMIN' && payroll.employee_id !== linkedEmployeeId) {
      throw new ForbiddenError('You can only download your own payslips.');
    }
    return payroll;
  },
};
