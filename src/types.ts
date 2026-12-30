export type UserRole = 'ADMIN' | 'EMPLOYEE';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type AuthProvider = 'LOCAL' | 'GOOGLE' | 'BOTH';
export type EmploymentStatus = 'ACTIVE' | 'INACTIVE';
export type PayrollStatus = 'DRAFT' | 'FINALIZED';

export interface EmployeeDto {
  id: number;
  employeeCode: string;
  userId: number | null;
  departmentId: number;
  departmentName: string;
  departmentCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  jobTitle: string;
  hireDate: string;
  employmentStatus: EmploymentStatus;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserDto {
  id: number;
  fullName: string;
  email: string;
  authProvider: AuthProvider;
  role: UserRole;
  approvalStatus: ApprovalStatus;
  createdAt: string;
  employee: EmployeeDto | null;
}

export interface DepartmentDto {
  id: number;
  name: string;
  code: string;
  description: string;
  employeeCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SalaryStructureDto {
  id: number;
  employeeId: number;
  basicSalary: string;
  allowances: string;
  deductions: string;
  effectiveFrom: string;
  updatedAt: string;
}

export interface BonusDto {
  id: number;
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  title: string;
  amount: string;
  payrollMonth: string;
  notes: string;
  createdAt: string;
}

export interface IncentiveDto {
  id: number;
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  title: string;
  amount: string;
  payrollMonth: string;
  notes: string;
  createdAt: string;
}

export interface PerkDto {
  id: number;
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  title: string;
  amount: string;
  paidInCash: boolean;
  payrollMonth: string;
  notes: string;
  createdAt: string;
}

export interface PayrollDto {
  id: number;
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  departmentName: string;
  jobTitle: string;
  payrollMonth: string;
  basicSalary: string;
  allowances: string;
  bonusTotal: string;
  incentiveTotal: string;
  cashPerksTotal: string;
  nonCashPerksTotal: string;
  deductions: string;
  netPay: string;
  status: PayrollStatus;
  generatedAt: string;
  finalizedAt: string | null;
}

export interface AuthConfigDto {
  needsAdminSetup: boolean;
  firebaseConfigured: boolean;
  googleConfigured: boolean;
  smtpConfigured: boolean;
  callbackUrl: string;
  appUrl: string;
}

export interface AdminDashboardDto {
  role: 'ADMIN';
  totalEmployees: number;
  totalDepartments: number;
  pendingApprovals: number;
  monthlyPayrollCost: string;
  payrollMonthLabel: string;
  payrollTrend: Array<{ month: string; total: number; headcount: number }>;
  departmentBreakdown: Array<{ name: string; code: string; count: number }>;
  recentEmployees: EmployeeDto[];
}

export interface EmployeeDashboardDto {
  role: 'EMPLOYEE';
  approvalStatus: ApprovalStatus;
  employee: EmployeeDto | null;
  salaryStructure?: SalaryStructureDto | null;
  latestPayslip: PayrollDto | null;
  payslipCount: number;
  recentPayslips: PayrollDto[];
}

export interface CompensationOverviewDto {
  month: string;
  salaries: Array<{
    employeeId: number;
    employeeCode: string;
    employeeName: string;
    departmentName: string;
    employmentStatus: EmploymentStatus;
    salaryStructure: SalaryStructureDto | null;
  }>;
  bonuses: BonusDto[];
  incentives: IncentiveDto[];
  perks: PerkDto[];
}

export interface PayrollListResponse {
  month: string;
  items: PayrollDto[];
  summary: {
    count: number;
    draftCount: number;
    finalizedCount: number;
    totalNetPay: string;
  };
}

export type AppPage =
  | 'dashboard'
  | 'employees'
  | 'departments'
  | 'approvals'
  | 'compensation'
  | 'payroll'
  | 'profile';
