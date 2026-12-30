import type {
  BonusEntity,
  DepartmentEntity,
  EmployeeEntity,
  IncentiveEntity,
  PayrollEntity,
  PerkEntity,
  SalaryStructureEntity,
  UserEntity,
} from '../entity/types.ts';
import { Money } from '../security/crypto.ts';

export function toUserDto(user: UserEntity, linkedEmployee?: EmployeeEntity | null) {
  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    authProvider: user.auth_provider,
    role: user.role,
    approvalStatus: user.approval_status,
    createdAt: user.created_at,
    employee: linkedEmployee ? toEmployeeDto(linkedEmployee) : null,
  };
}

export function toDepartmentDto(dept: DepartmentEntity) {
  return {
    id: dept.id,
    name: dept.name,
    code: dept.code,
    description: dept.description || '',
    employeeCount: Number(dept.employee_count ?? 0),
    createdAt: dept.created_at,
    updatedAt: dept.updated_at,
  };
}

export function toEmployeeDto(emp: EmployeeEntity) {
  return {
    id: emp.id,
    employeeCode: emp.employee_code,
    userId: emp.user_id,
    departmentId: emp.department_id,
    departmentName: emp.department_name || '',
    departmentCode: emp.department_code || '',
    firstName: emp.first_name,
    lastName: emp.last_name,
    fullName: `${emp.first_name} ${emp.last_name}`.trim(),
    email: emp.email,
    phone: emp.phone || '',
    jobTitle: emp.job_title,
    hireDate: emp.hire_date,
    employmentStatus: emp.employment_status,
    avatarUrl: emp.avatar_url || null,
    createdAt: emp.created_at,
    updatedAt: emp.updated_at,
  };
}

export function toSalaryDto(sal: SalaryStructureEntity) {
  return {
    id: sal.id,
    employeeId: sal.employee_id,
    basicSalary: Money.fromCents(sal.basic_salary_cents),
    allowances: Money.fromCents(sal.allowances_cents),
    deductions: Money.fromCents(sal.deductions_cents),
    effectiveFrom: sal.effective_from,
    updatedAt: sal.updated_at,
  };
}

export function toBonusDto(row: BonusEntity) {
  return {
    id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name || '',
    employeeCode: row.employee_code || '',
    title: row.title,
    amount: Money.fromCents(row.amount_cents),
    payrollMonth: row.payroll_month,
    notes: row.notes || '',
    createdAt: row.created_at,
  };
}

export function toIncentiveDto(row: IncentiveEntity) {
  return {
    id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name || '',
    employeeCode: row.employee_code || '',
    title: row.title,
    amount: Money.fromCents(row.amount_cents),
    payrollMonth: row.payroll_month,
    notes: row.notes || '',
    createdAt: row.created_at,
  };
}

export function toPerkDto(row: PerkEntity) {
  return {
    id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name || '',
    employeeCode: row.employee_code || '',
    title: row.title,
    amount: Money.fromCents(row.amount_cents),
    paidInCash: Boolean(row.paid_in_cash),
    payrollMonth: row.payroll_month,
    notes: row.notes || '',
    createdAt: row.created_at,
  };
}

export function toPayrollDto(row: PayrollEntity) {
  return {
    id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name || '',
    employeeCode: row.employee_code || '',
    departmentName: row.department_name || '',
    jobTitle: row.job_title || '',
    payrollMonth: row.payroll_month,
    basicSalary: Money.fromCents(row.basic_salary_cents),
    allowances: Money.fromCents(row.allowances_cents),
    bonusTotal: Money.fromCents(row.bonus_total_cents),
    incentiveTotal: Money.fromCents(row.incentive_total_cents),
    cashPerksTotal: Money.fromCents(row.cash_perks_total_cents),
    nonCashPerksTotal: Money.fromCents(row.non_cash_perks_total_cents),
    deductions: Money.fromCents(row.deductions_cents),
    netPay: Money.fromCents(row.net_pay_cents),
    status: row.status,
    generatedAt: row.generated_at,
    finalizedAt: row.finalized_at,
  };
}
