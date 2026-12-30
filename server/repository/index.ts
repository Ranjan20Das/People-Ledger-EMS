import { getDb } from '../config/database.ts';
import type {
  AuthProvider,
  BonusEntity,
  DepartmentEntity,
  EmployeeEntity,
  IncentiveEntity,
  PayrollEntity,
  PerkEntity,
  SalaryStructureEntity,
  SessionEntity,
  UserEntity,
  UserRole,
  ApprovalStatus,
} from '../entity/types.ts';

export const userRepo = {
  countAdmins(): number {
    const row = getDb().prepare("SELECT COUNT(*) as c FROM users WHERE role = 'ADMIN'").get() as {
      c: number;
    };
    return row.c;
  },

  findById(id: number): UserEntity | undefined {
    return getDb().prepare('SELECT * FROM users WHERE id = ?').get(id) as UserEntity | undefined;
  },

  findByEmail(email: string): UserEntity | undefined {
    return getDb().prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase()) as
      | UserEntity
      | undefined;
  },

  findByGoogleSub(sub: string): UserEntity | undefined {
    return getDb().prepare('SELECT * FROM users WHERE google_sub = ?').get(sub) as
      | UserEntity
      | undefined;
  },

  findAll(): UserEntity[] {
    return getDb().prepare('SELECT * FROM users ORDER BY created_at DESC').all() as unknown as UserEntity[];
  },

  create(params: {
    fullName: string;
    email: string;
    passwordHash: string | null;
    googleSub?: string | null;
    authProvider: AuthProvider;
    role: UserRole;
    approvalStatus: ApprovalStatus;
  }): UserEntity {
    const info = getDb()
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, google_sub, auth_provider, role, approval_status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        params.fullName,
        params.email.toLowerCase(),
        params.passwordHash,
        params.googleSub ?? null,
        params.authProvider,
        params.role,
        params.approvalStatus,
      );
    return this.findById(Number(info.lastInsertRowid))!;
  },

  attachGoogle(id: number, googleSub: string, provider: AuthProvider): UserEntity {
    getDb()
      .prepare(
        `UPDATE users SET google_sub = ?, auth_provider = ?, updated_at = datetime('now') WHERE id = ?`,
      )
      .run(googleSub, provider, id);
    return this.findById(id)!;
  },

  updateApprovalAndRole(id: number, approvalStatus: ApprovalStatus, role: UserRole): UserEntity {
    getDb()
      .prepare(
        `UPDATE users SET approval_status = ?, role = ?, updated_at = datetime('now') WHERE id = ?`,
      )
      .run(approvalStatus, role, id);
    return this.findById(id)!;
  },

  updatePasswordHash(id: number, passwordHash: string, provider: AuthProvider): UserEntity {
    getDb()
      .prepare(
        `UPDATE users SET password_hash = ?, auth_provider = ?, updated_at = datetime('now') WHERE id = ?`,
      )
      .run(passwordHash, provider, id);
    return this.findById(id)!;
  },
};

export const sessionRepo = {
  create(idHash: string, userId: number, csrfToken: string, expiresAt: number): void {
    const db = getDb();
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
    db.prepare(
      'INSERT INTO sessions (id_hash, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)',
    ).run(idHash, userId, csrfToken, expiresAt);
  },

  findByHash(idHash: string): SessionEntity | undefined {
    const session = getDb()
      .prepare('SELECT * FROM sessions WHERE id_hash = ?')
      .get(idHash) as SessionEntity | undefined;
    if (!session) return undefined;
    if (session.expires_at <= Date.now()) {
      this.deleteByHash(idHash);
      return undefined;
    }
    return session;
  },

  deleteByHash(idHash: string): void {
    getDb().prepare('DELETE FROM sessions WHERE id_hash = ?').run(idHash);
  },

  deleteAllForUser(userId: number): void {
    getDb().prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  },
};

export interface PasswordResetTokenRow {
  token_hash: string;
  user_id: number;
  expires_at: number;
  used_at: string | null;
  created_at: string;
}

export const passwordResetRepo = {
  create(tokenHash: string, userId: number, expiresAt: number): void {
    const db = getDb();
    db.prepare('DELETE FROM password_reset_tokens WHERE expires_at <= ? OR used_at IS NOT NULL').run(
      Date.now(),
    );
    // Invalidate any prior unused tokens for this user
    db.prepare('UPDATE password_reset_tokens SET used_at = datetime(\'now\') WHERE user_id = ? AND used_at IS NULL').run(
      userId,
    );
    db.prepare(
      'INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
    ).run(tokenHash, userId, expiresAt);
  },

  findValid(tokenHash: string): PasswordResetTokenRow | undefined {
    const row = getDb()
      .prepare('SELECT * FROM password_reset_tokens WHERE token_hash = ?')
      .get(tokenHash) as unknown as PasswordResetTokenRow | undefined;
    if (!row) return undefined;
    if (row.used_at !== null || row.expires_at <= Date.now()) {
      return undefined;
    }
    return row;
  },

  consume(tokenHash: string): boolean {
    const info = getDb()
      .prepare(
        `UPDATE password_reset_tokens SET used_at = datetime('now')
         WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`,
      )
      .run(tokenHash, Date.now());
    return Number(info.changes) > 0;
  },
};

export const departmentRepo = {
  findAll(): DepartmentEntity[] {
    return getDb()
      .prepare(
        `SELECT d.*,
                COUNT(CASE WHEN e.employment_status = 'ACTIVE' THEN 1 END) as employee_count
         FROM departments d
         LEFT JOIN employees e ON e.department_id = d.id
         GROUP BY d.id
         ORDER BY d.name ASC`,
      )
      .all() as unknown as DepartmentEntity[];
  },

  findById(id: number): DepartmentEntity | undefined {
    return getDb()
      .prepare(
        `SELECT d.*,
                COUNT(CASE WHEN e.employment_status = 'ACTIVE' THEN 1 END) as employee_count
         FROM departments d
         LEFT JOIN employees e ON e.department_id = d.id
         WHERE d.id = ?
         GROUP BY d.id`,
      )
      .get(id) as DepartmentEntity | undefined;
  },

  create(name: string, code: string, description: string | null): DepartmentEntity {
    const info = getDb()
      .prepare('INSERT INTO departments (name, code, description) VALUES (?, ?, ?)')
      .run(name, code.toUpperCase(), description);
    return this.findById(Number(info.lastInsertRowid))!;
  },

  update(id: number, name: string, code: string, description: string | null): DepartmentEntity {
    getDb()
      .prepare(
        `UPDATE departments SET name = ?, code = ?, description = ?, updated_at = datetime('now') WHERE id = ?`,
      )
      .run(name, code.toUpperCase(), description, id);
    return this.findById(id)!;
  },
};

export const employeeRepo = {
  findById(id: number): EmployeeEntity | undefined {
    return getDb()
      .prepare(
        `SELECT e.*, d.name as department_name, d.code as department_code
         FROM employees e
         JOIN departments d ON d.id = e.department_id
         WHERE e.id = ?`,
      )
      .get(id) as EmployeeEntity | undefined;
  },

  findByUserId(userId: number): EmployeeEntity | undefined {
    return getDb()
      .prepare(
        `SELECT e.*, d.name as department_name, d.code as department_code
         FROM employees e
         JOIN departments d ON d.id = e.department_id
         WHERE e.user_id = ?`,
      )
      .get(userId) as EmployeeEntity | undefined;
  },

  search(params: {
    search?: string;
    departmentId?: number;
    status?: string;
    page: number;
    pageSize: number;
  }): { items: EmployeeEntity[]; total: number } {
    const conditions: string[] = [];
    const args: (string | number)[] = [];

    if (params.search && params.search.trim()) {
      const q = `%${params.search.trim().toLowerCase()}%`;
      conditions.push(
        '(LOWER(e.first_name || " " || e.last_name) LIKE ? OR LOWER(e.email) LIKE ? OR LOWER(e.employee_code) LIKE ? OR LOWER(e.job_title) LIKE ?)',
      );
      args.push(q, q, q, q);
    }
    if (params.departmentId) {
      conditions.push('e.department_id = ?');
      args.push(params.departmentId);
    }
    if (params.status && (params.status === 'ACTIVE' || params.status === 'INACTIVE')) {
      conditions.push('e.employment_status = ?');
      args.push(params.status);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const totalRow = getDb()
      .prepare(`SELECT COUNT(*) as c FROM employees e ${where}`)
      .get(...args) as { c: number };

    const offset = (params.page - 1) * params.pageSize;
    const items = getDb()
      .prepare(
        `SELECT e.*, d.name as department_name, d.code as department_code
         FROM employees e
         JOIN departments d ON d.id = e.department_id
         ${where}
         ORDER BY e.employee_code ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...args, params.pageSize, offset) as unknown as EmployeeEntity[];

    return { items, total: totalRow.c };
  },

  findAllActive(): EmployeeEntity[] {
    return getDb()
      .prepare(
        `SELECT e.*, d.name as department_name, d.code as department_code
         FROM employees e
         JOIN departments d ON d.id = e.department_id
         WHERE e.employment_status = 'ACTIVE'
         ORDER BY e.employee_code ASC`,
      )
      .all() as unknown as EmployeeEntity[];
  },

  findAll(): EmployeeEntity[] {
    return getDb()
      .prepare(
        `SELECT e.*, d.name as department_name, d.code as department_code
         FROM employees e
         JOIN departments d ON d.id = e.department_id
         ORDER BY e.employee_code ASC`,
      )
      .all() as unknown as EmployeeEntity[];
  },

  create(params: {
    employeeCode: string;
    departmentId: number;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    jobTitle: string;
    hireDate: string;
  }): EmployeeEntity {
    const info = getDb()
      .prepare(
        `INSERT INTO employees
          (employee_code, department_id, first_name, last_name, email, phone, job_title, hire_date, employment_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
      )
      .run(
        params.employeeCode.toUpperCase(),
        params.departmentId,
        params.firstName,
        params.lastName,
        params.email.toLowerCase(),
        params.phone,
        params.jobTitle,
        params.hireDate,
      );
    return this.findById(Number(info.lastInsertRowid))!;
  },

  update(
    id: number,
    params: {
      firstName: string;
      lastName: string;
      email: string;
      phone: string | null;
      jobTitle: string;
      departmentId: number;
      hireDate: string;
      employmentStatus?: 'ACTIVE' | 'INACTIVE';
    },
  ): EmployeeEntity {
    const current = this.findById(id)!;
    getDb()
      .prepare(
        `UPDATE employees
         SET first_name = ?, last_name = ?, email = ?, phone = ?, job_title = ?,
             department_id = ?, hire_date = ?, employment_status = ?, updated_at = datetime('now')
         WHERE id = ?`,
      )
      .run(
        params.firstName,
        params.lastName,
        params.email.toLowerCase(),
        params.phone,
        params.jobTitle,
        params.departmentId,
        params.hireDate,
        params.employmentStatus ?? current.employment_status,
        id,
      );
    return this.findById(id)!;
  },

  setStatus(id: number, status: 'ACTIVE' | 'INACTIVE'): EmployeeEntity {
    getDb()
      .prepare(
        `UPDATE employees SET employment_status = ?, updated_at = datetime('now') WHERE id = ?`,
      )
      .run(status, id);
    return this.findById(id)!;
  },

  linkUser(employeeId: number, userId: number): EmployeeEntity {
    const db = getDb();
    // Ensure a user is linked to at most one employee record
    db.prepare('UPDATE employees SET user_id = NULL WHERE user_id = ?').run(userId);
    db.prepare(
      `UPDATE employees SET user_id = ?, updated_at = datetime('now') WHERE id = ?`,
    ).run(userId, employeeId);
    return this.findById(employeeId)!;
  },
};

export const compensationRepo = {
  getSalaryByEmployee(employeeId: number): SalaryStructureEntity | undefined {
    return getDb()
      .prepare('SELECT * FROM salary_structures WHERE employee_id = ?')
      .get(employeeId) as SalaryStructureEntity | undefined;
  },

  upsertSalary(params: {
    employeeId: number;
    basicSalaryCents: number;
    allowancesCents: number;
    deductionsCents: number;
    effectiveFrom: string;
  }): SalaryStructureEntity {
    const existing = this.getSalaryByEmployee(params.employeeId);
    if (existing) {
      getDb()
        .prepare(
          `UPDATE salary_structures
           SET basic_salary_cents = ?, allowances_cents = ?, deductions_cents = ?,
               effective_from = ?, updated_at = datetime('now')
           WHERE employee_id = ?`,
        )
        .run(
          params.basicSalaryCents,
          params.allowancesCents,
          params.deductionsCents,
          params.effectiveFrom,
          params.employeeId,
        );
    } else {
      getDb()
        .prepare(
          `INSERT INTO salary_structures (employee_id, basic_salary_cents, allowances_cents, deductions_cents, effective_from)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run(
          params.employeeId,
          params.basicSalaryCents,
          params.allowancesCents,
          params.deductionsCents,
          params.effectiveFrom,
        );
    }
    return this.getSalaryByEmployee(params.employeeId)!;
  },

  listBonuses(month?: string, employeeId?: number): BonusEntity[] {
    const conds: string[] = [];
    const args: (string | number)[] = [];
    if (month) {
      conds.push('b.payroll_month = ?');
      args.push(month);
    }
    if (employeeId) {
      conds.push('b.employee_id = ?');
      args.push(employeeId);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    return getDb()
      .prepare(
        `SELECT b.*, (e.first_name || ' ' || e.last_name) as employee_name, e.employee_code
         FROM bonuses b
         JOIN employees e ON e.id = b.employee_id
         ${where}
         ORDER BY b.created_at DESC`,
      )
      .all(...args) as unknown as BonusEntity[];
  },

  createBonus(params: {
    employeeId: number;
    title: string;
    amountCents: number;
    payrollMonth: string;
    notes: string | null;
  }): BonusEntity {
    const info = getDb()
      .prepare(
        'INSERT INTO bonuses (employee_id, title, amount_cents, payroll_month, notes) VALUES (?, ?, ?, ?, ?)',
      )
      .run(params.employeeId, params.title, params.amountCents, params.payrollMonth, params.notes);
    return getDb()
      .prepare(
        `SELECT b.*, (e.first_name || ' ' || e.last_name) as employee_name, e.employee_code
         FROM bonuses b JOIN employees e ON e.id = b.employee_id WHERE b.id = ?`,
      )
      .get(Number(info.lastInsertRowid)) as unknown as BonusEntity;
  },

  deleteBonus(id: number): boolean {
    const info = getDb().prepare('DELETE FROM bonuses WHERE id = ?').run(id);
    return info.changes > 0;
  },

  listIncentives(month?: string, employeeId?: number): IncentiveEntity[] {
    const conds: string[] = [];
    const args: (string | number)[] = [];
    if (month) {
      conds.push('i.payroll_month = ?');
      args.push(month);
    }
    if (employeeId) {
      conds.push('i.employee_id = ?');
      args.push(employeeId);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    return getDb()
      .prepare(
        `SELECT i.*, (e.first_name || ' ' || e.last_name) as employee_name, e.employee_code
         FROM incentives i
         JOIN employees e ON e.id = i.employee_id
         ${where}
         ORDER BY i.created_at DESC`,
      )
      .all(...args) as unknown as IncentiveEntity[];
  },

  createIncentive(params: {
    employeeId: number;
    title: string;
    amountCents: number;
    payrollMonth: string;
    notes: string | null;
  }): IncentiveEntity {
    const info = getDb()
      .prepare(
        'INSERT INTO incentives (employee_id, title, amount_cents, payroll_month, notes) VALUES (?, ?, ?, ?, ?)',
      )
      .run(params.employeeId, params.title, params.amountCents, params.payrollMonth, params.notes);
    return getDb()
      .prepare(
        `SELECT i.*, (e.first_name || ' ' || e.last_name) as employee_name, e.employee_code
         FROM incentives i JOIN employees e ON e.id = i.employee_id WHERE i.id = ?`,
      )
      .get(Number(info.lastInsertRowid)) as unknown as IncentiveEntity;
  },

  deleteIncentive(id: number): boolean {
    const info = getDb().prepare('DELETE FROM incentives WHERE id = ?').run(id);
    return info.changes > 0;
  },

  listPerks(month?: string, employeeId?: number): PerkEntity[] {
    const conds: string[] = [];
    const args: (string | number)[] = [];
    if (month) {
      conds.push('p.payroll_month = ?');
      args.push(month);
    }
    if (employeeId) {
      conds.push('p.employee_id = ?');
      args.push(employeeId);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    return getDb()
      .prepare(
        `SELECT p.*, (e.first_name || ' ' || e.last_name) as employee_name, e.employee_code
         FROM perks p
         JOIN employees e ON e.id = p.employee_id
         ${where}
         ORDER BY p.created_at DESC`,
      )
      .all(...args) as unknown as PerkEntity[];
  },

  createPerk(params: {
    employeeId: number;
    title: string;
    amountCents: number;
    paidInCash: boolean;
    payrollMonth: string;
    notes: string | null;
  }): PerkEntity {
    const info = getDb()
      .prepare(
        'INSERT INTO perks (employee_id, title, amount_cents, paid_in_cash, payroll_month, notes) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(
        params.employeeId,
        params.title,
        params.amountCents,
        params.paidInCash ? 1 : 0,
        params.payrollMonth,
        params.notes,
      );
    return getDb()
      .prepare(
        `SELECT p.*, (e.first_name || ' ' || e.last_name) as employee_name, e.employee_code
         FROM perks p JOIN employees e ON e.id = p.employee_id WHERE p.id = ?`,
      )
      .get(Number(info.lastInsertRowid)) as unknown as PerkEntity;
  },

  deletePerk(id: number): boolean {
    const info = getDb().prepare('DELETE FROM perks WHERE id = ?').run(id);
    return info.changes > 0;
  },
};

export const payrollRepo = {
  findByMonth(month: string): PayrollEntity[] {
    return getDb()
      .prepare(
        `SELECT p.*,
                (e.first_name || ' ' || e.last_name) as employee_name,
                e.employee_code,
                e.job_title,
                d.name as department_name
         FROM payrolls p
         JOIN employees e ON e.id = p.employee_id
         JOIN departments d ON d.id = e.department_id
         WHERE p.payroll_month = ?
         ORDER BY e.employee_code ASC`,
      )
      .all(month) as unknown as PayrollEntity[];
  },

  findByEmployee(employeeId: number): PayrollEntity[] {
    return getDb()
      .prepare(
        `SELECT p.*,
                (e.first_name || ' ' || e.last_name) as employee_name,
                e.employee_code,
                e.job_title,
                d.name as department_name
         FROM payrolls p
         JOIN employees e ON e.id = p.employee_id
         JOIN departments d ON d.id = e.department_id
         WHERE p.employee_id = ?
         ORDER BY p.payroll_month DESC`,
      )
      .all(employeeId) as unknown as PayrollEntity[];
  },

  findById(id: number): PayrollEntity | undefined {
    return getDb()
      .prepare(
        `SELECT p.*,
                (e.first_name || ' ' || e.last_name) as employee_name,
                e.employee_code,
                e.job_title,
                d.name as department_name
         FROM payrolls p
         JOIN employees e ON e.id = p.employee_id
         JOIN departments d ON d.id = e.department_id
         WHERE p.id = ?`,
      )
      .get(id) as PayrollEntity | undefined;
  },

  findByEmployeeAndMonth(employeeId: number, month: string): PayrollEntity | undefined {
    return getDb()
      .prepare('SELECT * FROM payrolls WHERE employee_id = ? AND payroll_month = ?')
      .get(employeeId, month) as PayrollEntity | undefined;
  },

  upsertDraft(params: {
    employeeId: number;
    payrollMonth: string;
    basicSalaryCents: number;
    allowancesCents: number;
    bonusTotalCents: number;
    incentiveTotalCents: number;
    cashPerksTotalCents: number;
    nonCashPerksTotalCents: number;
    deductionsCents: number;
    netPayCents: number;
  }): PayrollEntity {
    const existing = this.findByEmployeeAndMonth(params.employeeId, params.payrollMonth);
    if (existing) {
      if (existing.status === 'FINALIZED') {
        return this.findById(existing.id)!;
      }
      getDb()
        .prepare(
          `UPDATE payrolls
           SET basic_salary_cents = ?, allowances_cents = ?, bonus_total_cents = ?,
               incentive_total_cents = ?, cash_perks_total_cents = ?, non_cash_perks_total_cents = ?,
               deductions_cents = ?, net_pay_cents = ?, generated_at = datetime('now')
           WHERE id = ?`,
        )
        .run(
          params.basicSalaryCents,
          params.allowancesCents,
          params.bonusTotalCents,
          params.incentiveTotalCents,
          params.cashPerksTotalCents,
          params.nonCashPerksTotalCents,
          params.deductionsCents,
          params.netPayCents,
          existing.id,
        );
      return this.findById(existing.id)!;
    }

    const info = getDb()
      .prepare(
        `INSERT INTO payrolls
          (employee_id, payroll_month, basic_salary_cents, allowances_cents, bonus_total_cents,
           incentive_total_cents, cash_perks_total_cents, non_cash_perks_total_cents,
           deductions_cents, net_pay_cents, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT')`,
      )
      .run(
        params.employeeId,
        params.payrollMonth,
        params.basicSalaryCents,
        params.allowancesCents,
        params.bonusTotalCents,
        params.incentiveTotalCents,
        params.cashPerksTotalCents,
        params.nonCashPerksTotalCents,
        params.deductionsCents,
        params.netPayCents,
      );
    return this.findById(Number(info.lastInsertRowid))!;
  },

  finalizeMonth(month: string, adminUserId: number): number {
    const info = getDb()
      .prepare(
        `UPDATE payrolls
         SET status = 'FINALIZED', finalized_at = datetime('now'), finalized_by = ?
         WHERE payroll_month = ? AND status = 'DRAFT'`,
      )
      .run(adminUserId, month);
    return Number(info.changes);
  },

  getMonthlyTotals(): Array<{ payroll_month: string; total_cents: number; headcount: number }> {
    return getDb()
      .prepare(
        `SELECT payroll_month, SUM(net_pay_cents) as total_cents, COUNT(*) as headcount
         FROM payrolls
         GROUP BY payroll_month
         ORDER BY payroll_month ASC`,
      )
      .all() as unknown as Array<{ payroll_month: string; total_cents: number; headcount: number }>;
  },
};
