import express from 'express';
import {
  adminSetupSchema,
  approveUserSchema,
  bonusSchema,
  departmentSchema,
  employeeCreateSchema,
  employeeUpdateSchema,
  firebaseAuthSchema,
  forgotPasswordSchema,
  incentiveSchema,
  loginSchema,
  payrollMonthSchema,
  perkSchema,
  resetPasswordSchema,
  salaryStructureSchema,
  signupSchema,
} from '../dto/schemas.ts';
import { BadRequestError } from '../exception/errors.ts';
import { toUserDto } from '../mapper/mappers.ts';
import {
  requireAdmin,
  requireApproved,
  requireAuth,
  verifyCsrf,
} from '../security/authMiddleware.ts';
import {
  CSRF_COOKIE_NAME,
  OAUTH_STATE_COOKIE,
  SESSION_COOKIE_NAME,
  consumeGoogleOAuthState,
  renderOAuthCallbackHtml,
  type OAuthIntent,
} from '../security/oauth.ts';
import { authService } from '../service/authService.ts';
import { emsService, getCurrentMonth } from '../service/emsService.ts';
import { buildPayslipPdf } from '../service/pdfService.ts';

const router = express.Router();

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const CSRF_COOKIE_OPTIONS = {
  httpOnly: false,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

// Apply CSRF protection to all state-changing API routes
router.use('/api', verifyCsrf);

// ---------- Auth & Bootstrap ----------

router.get('/api/auth/config', (_req, res) => {
  res.json(authService.getBootstrapStatus());
});

router.get('/api/auth/me', (req, res) => {
  if (!req.auth) {
    res.json({ authenticated: false, user: null, csrfToken: null });
    return;
  }
  res.json({
    authenticated: true,
    user: toUserDto(req.auth.user, req.auth.employee),
    csrfToken: req.auth.csrfToken,
  });
});

router.post('/api/auth/admin-setup', (req, res, next) => {
  try {
    const body = adminSetupSchema.parse(req.body);
    const admin = authService.claimInitialAdmin(body);
    res.status(201).json({
      message: 'Administrator account created. Please sign in to continue.',
      user: admin,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/api/auth/signup', (req, res, next) => {
  try {
    const body = signupSchema.parse(req.body);
    const user = authService.signup(body);
    res.status(201).json({
      message: 'Account created! Please sign in to continue.',
      user,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/api/auth/login', (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const result = authService.login(body);
    res.cookie(SESSION_COOKIE_NAME, result.sessionToken, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: result.maxAgeMs,
    });
    res.cookie(CSRF_COOKIE_NAME, result.csrfToken, {
      ...CSRF_COOKIE_OPTIONS,
      maxAge: result.maxAgeMs,
    });
    res.json({
      user: result.user,
      csrfToken: result.csrfToken,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/api/auth/logout', (req, res) => {
  authService.logout(req.auth?.sessionHash);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.clearCookie(CSRF_COOKIE_NAME, CSRF_COOKIE_OPTIONS);
  res.json({ ok: true });
});

router.post('/api/auth/firebase', async (req, res, next) => {
  try {
    const body = firebaseAuthSchema.parse(req.body);
    const result = await authService.authenticateWithFirebase(body.idToken, body.intent);
    if (result.sessionToken && result.csrfToken && result.user) {
      res.cookie(SESSION_COOKIE_NAME, result.sessionToken, {
        ...BASE_COOKIE_OPTIONS,
        maxAge: result.maxAgeMs,
      });
      res.cookie(CSRF_COOKIE_NAME, result.csrfToken, {
        ...CSRF_COOKIE_OPTIONS,
        maxAge: result.maxAgeMs,
      });
      res.json({
        outcome: result.outcome,
        email: result.email,
        user: result.user,
        csrfToken: result.csrfToken,
      });
      return;
    }
    res.status(result.outcome === 'signed_up' ? 201 : 200).json({
      outcome: result.outcome,
      email: result.email,
      user: null,
      csrfToken: null,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/api/auth/forgot-password', async (req, res, next) => {
  try {
    const body = forgotPasswordSchema.parse(req.body);
    const result = await authService.requestPasswordReset(body.email);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/api/auth/reset-password/verify', (req, res) => {
  const token = typeof req.query['token'] === 'string' ? req.query['token'] : '';
  if (!token || token.length < 32) {
    res.json({ valid: false, email: null });
    return;
  }
  res.json(authService.verifyResetToken(token));
});

router.post('/api/auth/reset-password', (req, res, next) => {
  try {
    const body = resetPasswordSchema.parse(req.body);
    const result = authService.resetPassword({ token: body.token, password: body.password });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/api/auth/google/url', (req, res, next) => {
  try {
    const rawIntent = req.query['intent'];
    const intent: OAuthIntent = rawIntent === 'signup' ? 'signup' : 'login';
    const { url, nonce } = authService.buildGoogleAuthUrl(intent);
    res.cookie(OAUTH_STATE_COOKIE, nonce, {
      ...STATE_COOKIE_OPTIONS,
      maxAge: 10 * 60 * 1000,
    });
    res.json({ url });
  } catch (err) {
    next(err);
  }
});

// Register both with and without trailing slash
router.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const cookieNonce = req.cookies?.[OAUTH_STATE_COOKIE] as string | undefined;

  res.clearCookie(OAUTH_STATE_COOKIE, STATE_COOKIE_OPTIONS);

  const stateCheck = consumeGoogleOAuthState(state, cookieNonce);
  if (error || !code || !stateCheck.valid) {
    res.status(400).type('html').send(
      renderOAuthCallbackHtml({
        type: 'OAUTH_AUTH_ERROR',
        intent: stateCheck.intent,
        error: error || 'Security validation failed. Please try Google Sign-In again.',
      }),
    );
    return;
  }

  try {
    const result = await authService.exchangeGoogleCode(code, stateCheck.intent);
    if (result.session) {
      res.cookie(SESSION_COOKIE_NAME, result.session.rawToken, {
        ...BASE_COOKIE_OPTIONS,
        maxAge: result.session.maxAgeMs,
      });
      res.cookie(CSRF_COOKIE_NAME, result.session.csrfToken, {
        ...CSRF_COOKIE_OPTIONS,
        maxAge: result.session.maxAgeMs,
      });
    }
    res.type('html').send(
      renderOAuthCallbackHtml({
        type: 'OAUTH_AUTH_SUCCESS',
        intent: stateCheck.intent,
        outcome: result.outcome,
        email: result.email,
      }),
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Google authentication failed.';
    const status = err instanceof BadRequestError ? 400 : 500;
    res.status(status).type('html').send(
      renderOAuthCallbackHtml({
        type: 'OAUTH_AUTH_ERROR',
        intent: stateCheck.intent,
        error: msg,
      }),
    );
  }
});

// ---------- Dashboard ----------

router.get('/api/dashboard', requireAuth, (req, res, next) => {
  try {
    const data = emsService.getDashboard(req.auth!.user, req.auth!.employee?.id ?? null);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// ---------- My Profile ----------

router.get('/api/profile/me', requireAuth, (req, res, next) => {
  try {
    res.json(emsService.getMyProfile(req.auth!.user, req.auth!.employee?.id ?? null));
  } catch (err) {
    next(err);
  }
});

// ---------- Users & Approvals (Admin Only) ----------

router.get('/api/users', requireAdmin, (_req, res, next) => {
  try {
    res.json(emsService.listUsers());
  } catch (err) {
    next(err);
  }
});

router.post('/api/users/:id/approve', requireAdmin, (req, res, next) => {
  try {
    const userId = Number(req.params['id']);
    const body = approveUserSchema.parse(req.body);
    res.json(emsService.approveUser(userId, body.employeeId, body.role));
  } catch (err) {
    next(err);
  }
});

router.post('/api/users/:id/reject', requireAdmin, (req, res, next) => {
  try {
    const userId = Number(req.params['id']);
    res.json(emsService.rejectUser(userId));
  } catch (err) {
    next(err);
  }
});

// ---------- Departments (Admin Only) ----------

router.get('/api/departments', requireAdmin, (_req, res, next) => {
  try {
    res.json(emsService.listDepartments());
  } catch (err) {
    next(err);
  }
});

router.post('/api/departments', requireAdmin, (req, res, next) => {
  try {
    const body = departmentSchema.parse(req.body);
    res.status(201).json(emsService.createDepartment(body));
  } catch (err) {
    next(err);
  }
});

router.put('/api/departments/:id', requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params['id']);
    const body = departmentSchema.parse(req.body);
    res.json(emsService.updateDepartment(id, body));
  } catch (err) {
    next(err);
  }
});

// ---------- Employees (Admin Only) ----------

router.get('/api/employees', requireAdmin, (req, res, next) => {
  try {
    if (req.query['all'] === 'true') {
      res.json({ items: emsService.listAllEmployees() });
      return;
    }
    const page = Math.max(1, Number(req.query['page'] || 1));
    const pageSize = Math.min(50, Math.max(1, Number(req.query['pageSize'] || 8)));
    const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
    const deptParam = Number(req.query['departmentId']);
    const departmentId = Number.isFinite(deptParam) && deptParam > 0 ? deptParam : undefined;
    const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;

    res.json(emsService.searchEmployees({ search, departmentId, status, page, pageSize }));
  } catch (err) {
    next(err);
  }
});

router.get('/api/employees/:id', requireAdmin, (req, res, next) => {
  try {
    res.json(emsService.getEmployeeDetail(Number(req.params['id'])));
  } catch (err) {
    next(err);
  }
});

router.post('/api/employees', requireAdmin, (req, res, next) => {
  try {
    const body = employeeCreateSchema.parse(req.body);
    res.status(201).json(emsService.createEmployee(body));
  } catch (err) {
    next(err);
  }
});

router.put('/api/employees/:id', requireAdmin, (req, res, next) => {
  try {
    const body = employeeUpdateSchema.parse(req.body);
    res.json(emsService.updateEmployee(Number(req.params['id']), body));
  } catch (err) {
    next(err);
  }
});

router.post('/api/employees/:id/deactivate', requireAdmin, (req, res, next) => {
  try {
    res.json(emsService.deactivateEmployee(Number(req.params['id'])));
  } catch (err) {
    next(err);
  }
});

// ---------- Compensation (Admin Only) ----------

router.get('/api/compensation', requireAdmin, (req, res, next) => {
  try {
    const rawMonth = typeof req.query['month'] === 'string' ? req.query['month'] : getCurrentMonth();
    const { month } = payrollMonthSchema.parse({ month: rawMonth });
    res.json(emsService.getCompensationOverview(month));
  } catch (err) {
    next(err);
  }
});

router.put('/api/compensation/salary', requireAdmin, (req, res, next) => {
  try {
    const body = salaryStructureSchema.parse(req.body);
    res.json(emsService.upsertSalary(body));
  } catch (err) {
    next(err);
  }
});

router.post('/api/compensation/bonuses', requireAdmin, (req, res, next) => {
  try {
    const body = bonusSchema.parse(req.body);
    res.status(201).json(emsService.addBonus(body));
  } catch (err) {
    next(err);
  }
});

router.delete('/api/compensation/bonuses/:id', requireAdmin, (req, res, next) => {
  try {
    emsService.deleteBonus(Number(req.params['id']));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/api/compensation/incentives', requireAdmin, (req, res, next) => {
  try {
    const body = incentiveSchema.parse(req.body);
    res.status(201).json(emsService.addIncentive(body));
  } catch (err) {
    next(err);
  }
});

router.delete('/api/compensation/incentives/:id', requireAdmin, (req, res, next) => {
  try {
    emsService.deleteIncentive(Number(req.params['id']));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/api/compensation/perks', requireAdmin, (req, res, next) => {
  try {
    const body = perkSchema.parse(req.body);
    res.status(201).json(emsService.addPerk(body));
  } catch (err) {
    next(err);
  }
});

router.delete('/api/compensation/perks/:id', requireAdmin, (req, res, next) => {
  try {
    emsService.deletePerk(Number(req.params['id']));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Payroll (Admin Only for run/list; Employee/Admin for own PDF) ----------

router.get('/api/payrolls', requireAdmin, (req, res, next) => {
  try {
    const rawMonth = typeof req.query['month'] === 'string' ? req.query['month'] : getCurrentMonth();
    const { month } = payrollMonthSchema.parse({ month: rawMonth });
    res.json(emsService.listPayrollsByMonth(month));
  } catch (err) {
    next(err);
  }
});

router.post('/api/payrolls/generate', requireAdmin, (req, res, next) => {
  try {
    const { month } = payrollMonthSchema.parse(req.body);
    res.json(emsService.generatePayrollForMonth(month));
  } catch (err) {
    next(err);
  }
});

router.post('/api/payrolls/finalize', requireAdmin, (req, res, next) => {
  try {
    const { month } = payrollMonthSchema.parse(req.body);
    res.json(emsService.finalizePayrollForMonth(month, req.auth!.user.id));
  } catch (err) {
    next(err);
  }
});

router.get('/api/payrolls/:id/pdf', requireApproved, async (req, res, next) => {
  try {
    const payrollId = Number(req.params['id']);
    const payroll = emsService.getPayrollForPdf(
      payrollId,
      req.auth!.user,
      req.auth!.employee?.id ?? null,
    );
    const pdfBuffer = await buildPayslipPdf(payroll);
    const filename = `payslip-${payroll.employee_code || payroll.employee_id}-${payroll.payroll_month}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(pdfBuffer.length));
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

export default router;
