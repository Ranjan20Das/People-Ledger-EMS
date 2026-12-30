import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getAdminEnvConfig } from './env.ts';
import { hashPassword, Money } from '../security/crypto.ts';

const DATA_DIR = path.resolve('data');
const DB_PATH = path.join(DATA_DIR, 'ems.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  runMigrations(db);
  syncEnvAdmin(db);
  seedDemoOrganization(db);

  dbInstance = db;
  return db;
}

function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL UNIQUE,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT,
      google_sub TEXT UNIQUE,
      auth_provider TEXT NOT NULL DEFAULT 'LOCAL' CHECK (auth_provider IN ('LOCAL', 'GOOGLE', 'BOTH')),
      role TEXT NOT NULL DEFAULT 'EMPLOYEE' CHECK (role IN ('ADMIN', 'EMPLOYEE')),
      approval_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      csrf_token TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_code TEXT NOT NULL UNIQUE,
      user_id INTEGER UNIQUE,
      department_id INTEGER NOT NULL,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT,
      job_title TEXT NOT NULL,
      hire_date TEXT NOT NULL,
      employment_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (employment_status IN ('ACTIVE', 'INACTIVE')),
      avatar_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
      FOREIGN KEY (department_id) REFERENCES departments (id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS salary_structures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL UNIQUE,
      basic_salary_cents INTEGER NOT NULL DEFAULT 0,
      allowances_cents INTEGER NOT NULL DEFAULT 0,
      deductions_cents INTEGER NOT NULL DEFAULT 0,
      effective_from TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (employee_id) REFERENCES employees (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS bonuses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      payroll_month TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (employee_id) REFERENCES employees (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS incentives (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      payroll_month TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (employee_id) REFERENCES employees (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS perks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      paid_in_cash INTEGER NOT NULL DEFAULT 0 CHECK (paid_in_cash IN (0, 1)),
      payroll_month TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (employee_id) REFERENCES employees (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payrolls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      payroll_month TEXT NOT NULL,
      basic_salary_cents INTEGER NOT NULL DEFAULT 0,
      allowances_cents INTEGER NOT NULL DEFAULT 0,
      bonus_total_cents INTEGER NOT NULL DEFAULT 0,
      incentive_total_cents INTEGER NOT NULL DEFAULT 0,
      cash_perks_total_cents INTEGER NOT NULL DEFAULT 0,
      non_cash_perks_total_cents INTEGER NOT NULL DEFAULT 0,
      deductions_cents INTEGER NOT NULL DEFAULT 0,
      net_pay_cents INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'FINALIZED')),
      generated_at TEXT NOT NULL DEFAULT (datetime('now')),
      finalized_at TEXT,
      finalized_by INTEGER,
      UNIQUE (employee_id, payroll_month),
      FOREIGN KEY (employee_id) REFERENCES employees (id) ON DELETE RESTRICT,
      FOREIGN KEY (finalized_by) REFERENCES users (id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
    CREATE INDEX IF NOT EXISTS idx_employees_dept ON employees (department_id);
    CREATE INDEX IF NOT EXISTS idx_employees_status ON employees (employment_status);
    CREATE INDEX IF NOT EXISTS idx_bonuses_emp_month ON bonuses (employee_id, payroll_month);
    CREATE INDEX IF NOT EXISTS idx_incentives_emp_month ON incentives (employee_id, payroll_month);
    CREATE INDEX IF NOT EXISTS idx_perks_emp_month ON perks (employee_id, payroll_month);
    CREATE INDEX IF NOT EXISTS idx_payrolls_month ON payrolls (payroll_month);
  `);
}

function syncEnvAdmin(db: DatabaseSync): void {
  const adminCfg = getAdminEnvConfig();
  if (!adminCfg.configured) return;

  const existing = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(adminCfg.email) as { id: number } | undefined;

  const hash = hashPassword(adminCfg.password);
  if (existing) {
    db.prepare(
      `UPDATE users
       SET password_hash = ?, role = 'ADMIN', approval_status = 'APPROVED', updated_at = datetime('now')
       WHERE id = ?`,
    ).run(hash, existing.id);
  } else {
    db.prepare(
      `INSERT INTO users (full_name, email, password_hash, auth_provider, role, approval_status)
       VALUES (?, ?, ?, 'LOCAL', 'ADMIN', 'APPROVED')`,
    ).run('System Administrator', adminCfg.email, hash);
  }
}

function getPreviousMonths(count: number): string[] {
  const now = new Date();
  const months: string[] = [];
  for (let i = count; i >= 1; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return months;
}

function currentMonthStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function seedDemoOrganization(db: DatabaseSync): void {
  const deptCountRow = db.prepare('SELECT COUNT(*) as count FROM departments').get() as {
    count: number;
  };
  if (deptCountRow.count > 0) return;

  const insertDept = db.prepare(
    'INSERT INTO departments (name, code, description) VALUES (?, ?, ?)',
  );
  const engId = Number(
    insertDept.run('Engineering', 'ENG', 'Platform architecture, web systems, and cloud infrastructure.')
      .lastInsertRowid,
  );
  const peopleId = Number(
    insertDept.run('People & HR', 'HR', 'Talent acquisition, onboarding, policies, and payroll operations.')
      .lastInsertRowid,
  );
  const finId = Number(
    insertDept.run('Finance', 'FIN', 'Budgeting, statutory compliance, accounting, and compensation planning.')
      .lastInsertRowid,
  );
  const salesId = Number(
    insertDept.run('Revenue & Sales', 'REV', 'Enterprise partnerships, account growth, and customer expansion.')
      .lastInsertRowid,
  );
  const opsId = Number(
    insertDept.run('Operations', 'OPS', 'Workplace logistics, procurement, and business continuity.')
      .lastInsertRowid,
  );

  const insertEmp = db.prepare(`
    INSERT INTO employees
      (employee_code, department_id, first_name, last_name, email, phone, job_title, hire_date, employment_status, avatar_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)
  `);

  const insertSalary = db.prepare(`
    INSERT INTO salary_structures (employee_id, basic_salary_cents, allowances_cents, deductions_cents, effective_from)
    VALUES (?, ?, ?, ?, ?)
  `);

  const seededEmployees = [
    {
      code: 'EMP-1001',
      deptId: peopleId,
      first: 'Ananya',
      last: 'Nair',
      email: 'ananya.nair@peopleledger.example',
      phone: '+1 (415) 555-0142',
      title: 'Director of People Operations',
      hireDate: '2022-03-14',
      basic: 950000,
      allowances: 140000,
      deductions: 165000,
      avatar: '/src/assets/images/avatar_admin_lead_1798635380456.jpg',
    },
    {
      code: 'EMP-1002',
      deptId: engId,
      first: 'Daniel',
      last: 'Cho',
      email: 'daniel.cho@peopleledger.example',
      phone: '+1 (415) 555-0188',
      title: 'Staff Software Engineer',
      hireDate: '2021-11-01',
      basic: 1120000,
      allowances: 150000,
      deductions: 210000,
      avatar: '/src/assets/images/avatar_eng_member_1798635380611.jpg',
    },
    {
      code: 'EMP-1003',
      deptId: finId,
      first: 'Hannah',
      last: 'Bennett',
      email: 'hannah.bennett@peopleledger.example',
      phone: '+1 (415) 555-0117',
      title: 'Senior Financial Analyst',
      hireDate: '2023-01-09',
      basic: 840000,
      allowances: 110000,
      deductions: 145000,
      avatar: '/src/assets/images/avatar_finance_member_1798635381545.jpg',
    },
    {
      code: 'EMP-1004',
      deptId: engId,
      first: 'Priya',
      last: 'Kulkarni',
      email: 'priya.kulkarni@peopleledger.example',
      phone: '+1 (415) 555-0164',
      title: 'Backend Engineer',
      hireDate: '2023-06-20',
      basic: 880000,
      allowances: 100000,
      deductions: 152000,
      avatar: null,
    },
    {
      code: 'EMP-1005',
      deptId: salesId,
      first: 'Marcus',
      last: 'Delgado',
      email: 'marcus.delgado@peopleledger.example',
      phone: '+1 (415) 555-0191',
      title: 'Account Executive',
      hireDate: '2024-02-05',
      basic: 680000,
      allowances: 90000,
      deductions: 112000,
      avatar: null,
    },
    {
      code: 'EMP-1006',
      deptId: opsId,
      first: 'Claire',
      last: 'Osei',
      email: 'claire.osei@peopleledger.example',
      phone: '+1 (415) 555-0135',
      title: 'Operations Coordinator',
      hireDate: '2024-05-13',
      basic: 610000,
      allowances: 75000,
      deductions: 98000,
      avatar: null,
    },
    {
      code: 'EMP-1007',
      deptId: salesId,
      first: 'Rohan',
      last: 'Mehta',
      email: 'rohan.mehta@peopleledger.example',
      phone: '+1 (415) 555-0173',
      title: 'Solutions Consultant',
      hireDate: '2023-09-18',
      basic: 790000,
      allowances: 95000,
      deductions: 131000,
      avatar: null,
    },
    {
      code: 'EMP-1008',
      deptId: finId,
      first: 'Tessa',
      last: 'Lindholm',
      email: 'tessa.lindholm@peopleledger.example',
      phone: '+1 (415) 555-0129',
      title: 'Payroll Specialist',
      hireDate: '2022-08-22',
      basic: 720000,
      allowances: 85000,
      deductions: 118000,
      avatar: null,
    },
  ];

  const empIds: number[] = [];
  for (const emp of seededEmployees) {
    const id = Number(
      insertEmp.run(
        emp.code,
        emp.deptId,
        emp.first,
        emp.last,
        emp.email,
        emp.phone,
        emp.title,
        emp.hireDate,
        emp.avatar,
      ).lastInsertRowid,
    );
    insertSalary.run(id, emp.basic, emp.allowances, emp.deductions, emp.hireDate);
    empIds.push(id);
  }

  const thisMonth = currentMonthStr();
  const prevMonths = getPreviousMonths(4);

  // Seed sample compensation entries for current month
  db.prepare(
    'INSERT INTO bonuses (employee_id, title, amount_cents, payroll_month, notes) VALUES (?, ?, ?, ?, ?)',
  ).run(empIds[1], 'Release Milestone Bonus', 150000, thisMonth, 'Delivered multi-tenant payroll engine ahead of schedule.');

  db.prepare(
    'INSERT INTO incentives (employee_id, title, amount_cents, payroll_month, notes) VALUES (?, ?, ?, ?, ?)',
  ).run(empIds[4], 'Quarterly Quota Attainment', 120000, thisMonth, 'Exceeded Q4 enterprise revenue target by 18%.');

  db.prepare(
    'INSERT INTO perks (employee_id, title, amount_cents, paid_in_cash, payroll_month, notes) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(empIds[0], 'Home Office Stipend', 25000, 1, thisMonth, 'Monthly remote workspace cash reimbursement.');

  db.prepare(
    'INSERT INTO perks (employee_id, title, amount_cents, paid_in_cash, payroll_month, notes) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(empIds[1], 'Comprehensive Health Insurance', 65000, 0, thisMonth, 'Employer-paid benefit (non-cash).');

  // Seed finalized payroll history for the previous 4 months so dashboard chart is rich immediately
  const insertPayroll = db.prepare(`
    INSERT INTO payrolls
      (employee_id, payroll_month, basic_salary_cents, allowances_cents, bonus_total_cents, incentive_total_cents, cash_perks_total_cents, non_cash_perks_total_cents, deductions_cents, net_pay_cents, status, finalized_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'FINALIZED', datetime('now'))
  `);

  prevMonths.forEach((month, monthIdx) => {
    seededEmployees.forEach((emp, empIdx) => {
      const bonus = monthIdx === 3 && empIdx < 2 ? 75000 : 0;
      const incentive = empIdx === 4 ? (monthIdx + 1) * 25000 : 0;
      const cashPerk = empIdx === 0 ? 25000 : 0;
      const nonCashPerk = empIdx === 1 ? 65000 : 0;
      const net = Money.computeNetPayCents({
        basicSalaryCents: emp.basic,
        allowancesCents: emp.allowances,
        bonusTotalCents: bonus,
        incentiveTotalCents: incentive,
        cashPerksTotalCents: cashPerk,
        deductionsCents: emp.deductions,
      });
      insertPayroll.run(
        empIds[empIdx],
        month,
        emp.basic,
        emp.allowances,
        bonus,
        incentive,
        cashPerk,
        nonCashPerk,
        emp.deductions,
        net,
      );
    });
  });
}
