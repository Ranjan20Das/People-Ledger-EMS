import { z } from 'zod';

const payrollMonthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;
const dateRegex = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const moneySchema = z
  .union([z.number(), z.string()])
  .transform((val) => {
    const str = typeof val === 'number' ? val.toFixed(2) : val.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(str)) {
      throw new Error('Enter a valid positive amount with up to 2 decimal places.');
    }
    return str;
  });

export const signupSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(150),
    email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(190),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .max(128, 'Password is too long.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

export const firebaseAuthSchema = z.object({
  idToken: z.string().trim().min(20, 'Missing Firebase ID token.'),
  intent: z.enum(['signup', 'login']),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(190),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(32, 'Invalid or missing reset link.').max(256),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .max(128, 'Password is too long.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const adminSetupSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required.').max(150),
    email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(190),
    password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const departmentSchema = z.object({
  name: z.string().trim().min(2, 'Department name is required.').max(120),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, 'Department code must be 2–20 characters.')
    .max(20)
    .regex(/^[A-Z0-9_-]+$/, 'Code may only contain letters, numbers, hyphens, or underscores.'),
  description: z.string().trim().max(500).optional().nullable(),
});

export const employeeCreateSchema = z.object({
  employeeCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, 'Employee code is required.')
    .max(32),
  firstName: z.string().trim().min(1, 'First name is required.').max(100),
  lastName: z.string().trim().min(1, 'Last name is required.').max(100),
  email: z.string().trim().toLowerCase().email('Enter a valid work email.').max(190),
  phone: z.string().trim().max(40).optional().nullable(),
  jobTitle: z.string().trim().min(2, 'Job title is required.').max(120),
  departmentId: z.coerce.number().int().positive('Select a department.'),
  hireDate: z.string().regex(dateRegex, 'Use YYYY-MM-DD date format.'),
  basicSalary: moneySchema.optional(),
  allowances: moneySchema.optional(),
  deductions: moneySchema.optional(),
});

export const employeeUpdateSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required.').max(100),
  lastName: z.string().trim().min(1, 'Last name is required.').max(100),
  email: z.string().trim().toLowerCase().email('Enter a valid work email.').max(190),
  phone: z.string().trim().max(40).optional().nullable(),
  jobTitle: z.string().trim().min(2, 'Job title is required.').max(120),
  departmentId: z.coerce.number().int().positive('Select a department.'),
  hireDate: z.string().regex(dateRegex, 'Use YYYY-MM-DD date format.'),
  employmentStatus: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const approveUserSchema = z.object({
  employeeId: z.coerce.number().int().positive('Select an employee record to link.'),
  role: z.enum(['EMPLOYEE', 'ADMIN']).optional(),
});

export const salaryStructureSchema = z.object({
  employeeId: z.coerce.number().int().positive('Select an employee.'),
  basicSalary: moneySchema,
  allowances: moneySchema,
  deductions: moneySchema,
  effectiveFrom: z.string().regex(dateRegex, 'Use YYYY-MM-DD date format.'),
});

export const bonusSchema = z.object({
  employeeId: z.coerce.number().int().positive('Select an employee.'),
  title: z.string().trim().min(2, 'Bonus title is required.').max(160),
  amount: moneySchema,
  payrollMonth: z.string().regex(payrollMonthRegex, 'Use YYYY-MM format.'),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const incentiveSchema = z.object({
  employeeId: z.coerce.number().int().positive('Select an employee.'),
  title: z.string().trim().min(2, 'Incentive title is required.').max(160),
  amount: moneySchema,
  payrollMonth: z.string().regex(payrollMonthRegex, 'Use YYYY-MM format.'),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const perkSchema = z.object({
  employeeId: z.coerce.number().int().positive('Select an employee.'),
  title: z.string().trim().min(2, 'Perk title is required.').max(160),
  amount: moneySchema,
  paidInCash: z.boolean(),
  payrollMonth: z.string().regex(payrollMonthRegex, 'Use YYYY-MM format.'),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const payrollMonthSchema = z.object({
  month: z.string().regex(payrollMonthRegex, 'Use YYYY-MM format.'),
});
