export type UserRole = 'ADMIN' | 'EMPLOYEE';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type AuthProvider = 'LOCAL' | 'GOOGLE' | 'BOTH';
export type EmploymentStatus = 'ACTIVE' | 'INACTIVE';
export type PayrollStatus = 'DRAFT' | 'FINALIZED';

export interface UserEntity {
  id: number;
  full_name: string;
  email: string;
  password_hash: string | null;
  google_sub: string | null;
  auth_provider: AuthProvider;
  role: UserRole;
  approval_status: ApprovalStatus;
  created_at: string;
  updated_at: string;
}

export interface DepartmentEntity {
  id: number;
  name: string;
  code: string;
  description: string | null;
  created_at: string;
  updated_at: string;
  employee_count?: number;
}

export interface EmployeeEntity {
  id: number;
  employee_code: string;
  user_id: number | null;
  department_id: number;
  department_name?: string;
  department_code?: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  job_title: string;
  hire_date: string;
  employment_status: EmploymentStatus;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface SalaryStructureEntity {
  id: number;
  employee_id: number;
  basic_salary_cents: number;
  allowances_cents: number;
  deductions_cents: number;
  effective_from: string;
  created_at: string;
  updated_at: string;
}

export interface BonusEntity {
  id: number;
  employee_id: number;
  employee_name?: string;
  employee_code?: string;
  title: string;
  amount_cents: number;
  payroll_month: string;
  notes: string | null;
  created_at: string;
}

export interface IncentiveEntity {
  id: number;
  employee_id: number;
  employee_name?: string;
  employee_code?: string;
  title: string;
  amount_cents: number;
  payroll_month: string;
  notes: string | null;
  created_at: string;
}

export interface PerkEntity {
  id: number;
  employee_id: number;
  employee_name?: string;
  employee_code?: string;
  title: string;
  amount_cents: number;
  paid_in_cash: number;
  payroll_month: string;
  notes: string | null;
  created_at: string;
}

export interface PayrollEntity {
  id: number;
  employee_id: number;
  employee_name?: string;
  employee_code?: string;
  department_name?: string;
  job_title?: string;
  payroll_month: string;
  basic_salary_cents: number;
  allowances_cents: number;
  bonus_total_cents: number;
  incentive_total_cents: number;
  cash_perks_total_cents: number;
  non_cash_perks_total_cents: number;
  deductions_cents: number;
  net_pay_cents: number;
  status: PayrollStatus;
  generated_at: string;
  finalized_at: string | null;
  finalized_by: number | null;
}

export interface SessionEntity {
  id_hash: string;
  user_id: number;
  csrf_token: string;
  expires_at: number;
  created_at: string;
}
