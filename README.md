# PeopleLedger — Employee Management System

A modern full-stack Employee Management & Payroll System with role-based access control, Firebase Google Sign-In, email/password authentication with password reset links, compensation management, monthly payroll calculation, and downloadable PDF payslips.

---

## Features

### Authentication & Access Control
- **Sign Up & Login**: Opens to **Sign Up** (full name, email, password, confirm password, and **Continue with Google**), redirects to **Login** after sign-up, and to **Dashboard** after login.
- **Firebase Google Sign-In**: Uses Firebase Authentication popup flow (`signInWithPopup`) with server-side ID token verification (`firebase-admin` `verifyIdToken`).
- **Forgot / Reset Password**: Sends a single-use, 30-minute expiring verification link via SMTP (`nodemailer`). Only SHA-256 token hashes are stored, and resetting revokes all active sessions.
- **Session Security**: `scrypt` password hashing, `HttpOnly; Secure; SameSite=None` session cookies, CSRF token & `Origin` validation, and strict server-side role/approval checks.
- **Admin Bootstrap & Approvals**:
  - New accounts default to `EMPLOYEE` (`PENDING`) and see a **Waiting for approval** screen until an Admin links their employee record and approves them.
  - Create the first Admin via the one-time **First-time Admin setup** flow on the Login screen (or via `ADMIN_EMAIL` / `ADMIN_PASSWORD` environment variables).

### HR, Compensation & Payroll
- **Dashboard**: Org-wide headcount, department count, pending approvals, monthly payroll cost, interactive payroll trend chart, and department distribution. Employees see their personal summary and recent payslips.
- **Employees**: Search, department filter, status filter, pagination, add/edit modal, deactivate confirmation, and slide-over profile drawer.
- **Departments**: List, add, edit, and active employee counts.
- **Approvals**: Review pending email/Google accounts, link to an employee record, and approve or decline.
- **Compensation**: Manage monthly salary structures, bonuses, incentives, and perks (with a **Paid in cash** flag).
- **Payroll**: Pick month, generate draft payrolls (one per employee per month), review itemized net pay, finalize with confirmation (locks edits), and download PDF payslips.
- **My Profile**: Personal details, salary overview, and downloadable PDF payslips.

### Net Pay Formula
Uses exact integer-cents arithmetic to avoid floating-point drift:

```text
Net Pay = Basic Salary + Allowances + Bonuses + Incentives + Cash Perks - Deductions
```

Non-cash perks are displayed for visibility only and excluded from Net Pay.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, Vite, Tailwind CSS v4, TypeScript, Recharts, Lucide Icons |
| **Backend** | Node.js 22+, Express, TypeScript (`tsx` in dev), Zod validation, PDFKit, Nodemailer |
| **Auth** | Firebase Authentication (Google Sign-In) + custom `scrypt` password auth with HttpOnly cookies |
| **Database** | SQLite (`node:sqlite`, persistent file at `data/ems.db`) + MySQL 8.0 reference schema (`database/schema.sql`) |

---

## Folder Structure

```text
.
├── database/
│   └── schema.sql               # MySQL 8.0 reference schema (CREATE TABLE IF NOT EXISTS, DECIMAL(12,2))
├── server/
│   ├── config/
│   │   ├── database.ts          # SQLite initialization, migrations & seed data
│   │   └── env.ts               # Environment variable loader
│   ├── controller/
│   │   └── routes.ts            # REST API & OAuth callback routes
│   ├── dto/
│   │   └── schemas.ts           # Zod request validation schemas
│   ├── entity/
│   │   └── types.ts             # Database entity interfaces
│   ├── exception/
│   │   └── errors.ts            # Typed errors & Express error handler
│   ├── mapper/
│   │   └── mappers.ts           # Entity-to-DTO mappers
│   ├── repository/
│   │   └── index.ts             # Parameterized SQL repositories
│   ├── security/
│   │   ├── authMiddleware.ts    # Session, CSRF & RBAC middleware
│   │   ├── crypto.ts            # scrypt hashing, timing-safe checks & Money cents math
│   │   ├── firebaseAdmin.ts     # Firebase ID token verification
│   │   └── oauth.ts             # OAuth state/nonce helpers
│   └── service/
│       ├── authService.ts       # Auth, Firebase Google login & password reset logic
│       ├── emailService.ts      # SMTP email sender (Nodemailer)
│       ├── emsService.ts        # Departments, employees, compensation, payroll & dashboard
│       └── pdfService.ts        # PDF payslip generator (PDFKit)
├── src/
│   ├── api.ts                   # Typed fetch wrapper, CSRF headers & PDF download helper
│   ├── App.tsx                  # Auth routing, responsive sidebar & layout shell
│   ├── firebase.ts              # Firebase Web SDK initialization
│   ├── index.css                # Tailwind v4 theme & typography tokens
│   ├── types.ts                 # Shared frontend DTO types
│   └── components/
│       ├── ApprovalsPage.tsx
│       ├── AuthScreen.tsx
│       ├── CompensationPage.tsx
│       ├── ConfirmDialog.tsx
│       ├── DashboardPage.tsx
│       ├── DepartmentsPage.tsx
│       ├── EmployeesPage.tsx
│       ├── PayrollPage.tsx
│       ├── PendingApprovalView.tsx
│       ├── ProfilePage.tsx
│       └── Toast.tsx
├── firebase-applet-config.json  # Firebase Web configuration
├── firebase-blueprint.json      # Firestore schema blueprint
├── firestore.rules              # Hardened Firestore security rules
├── server.ts                    # Express + Vite server entry point
├── package.json
└── .env.example
```

---

## Database Schema

All 8 core HR/payroll tables plus session and password-reset tables:
- `departments`
- `users` (unique email, role `ADMIN` | `EMPLOYEE`, `approval_status`)
- `employees` (unique `employee_code`, optional unique `user_id`, belongs to a department)
- `salary_structures` (one per employee)
- `bonuses`
- `incentives`
- `perks` (`paid_in_cash` flag)
- `payrolls` (unique `(employee_id, payroll_month)`)
- `sessions`
- `password_reset_tokens` (SHA-256 hashed, single-use, 30-min expiry)

For MySQL 8.0 deployments, see `database/schema.sql`.

---

## Environment Variables

Copy `.env.example` to `.env` and fill in what you need:

```env
APP_URL="http://localhost:3000"

# Optional: pre-configure the initial Admin account (otherwise use First-time Admin setup in UI)
ADMIN_EMAIL=""
ADMIN_PASSWORD=""

# Optional: session signing secret
SESSION_SECRET=""

# Required for Forgot Password verification emails
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="587"
SMTP_USER="you@gmail.com"
SMTP_PASS="your_16_char_app_password"
SMTP_FROM="PeopleLedger <you@gmail.com>"

# Optional: direct Google OAuth fallback (Firebase Auth is used by default)
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
```

> **Note for Gmail SMTP:** Enable 2-Step Verification on your Google account and generate a 16-character **App Password** for `SMTP_PASS`. Do not use your regular Gmail password.

---

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```
2. **Ensure Node.js 22.x** is installed (required for built-in `node:sqlite`).
3. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
4. **Run in development**
   ```bash
   npm run dev
   ```
   Opens on `http://localhost:3000`.
5. **Type-check & build for production**
   ```bash
   npm run lint
   npm run build
   npm start
   ```

---

## API Endpoints

### Authentication
| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/auth/config` | Public | Returns bootstrap, Firebase & SMTP availability |
| `GET` | `/api/auth/me` | Public | Current session user & CSRF token |
| `POST` | `/api/auth/signup` | Public | Register a new pending Employee account |
| `POST` | `/api/auth/login` | Public | Sign in with email & password |
| `POST` | `/api/auth/firebase` | Public | Sign up or log in with verified Firebase Google ID token |
| `POST` | `/api/auth/logout` | Authenticated | Clear session & revoke server cookie |
| `POST` | `/api/auth/admin-setup` | One-time | Claim initial Admin account (locks once created) |
| `POST` | `/api/auth/forgot-password` | Public | Send password reset verification email |
| `GET` | `/api/auth/reset-password/verify` | Public | Validate a password reset token |
| `POST` | `/api/auth/reset-password` | Public | Set new password & revoke existing sessions |

### Dashboard & Profile
| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/dashboard` | Authenticated | Org overview (Admin) or personal summary (Employee) |
| `GET` | `/api/profile/me` | Authenticated | Own employee profile, salary overview & payslips |

### Users & Approvals (Admin)
| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/users` | Admin | List all registered accounts |
| `POST` | `/api/users/:id/approve` | Admin | Link employee record & approve account |
| `POST` | `/api/users/:id/reject` | Admin | Decline an account |

### Departments & Employees (Admin)
| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/departments` | Admin | List departments with active headcount |
| `POST` | `/api/departments` | Admin | Create department |
| `PUT` | `/api/departments/:id` | Admin | Update department |
| `GET` | `/api/employees` | Admin | Search, filter & paginate employees (`?all=true` for full list) |
| `GET` | `/api/employees/:id` | Admin | Employee detail, salary & payslip history |
| `POST` | `/api/employees` | Admin | Create employee (with optional initial salary) |
| `PUT` | `/api/employees/:id` | Admin | Update employee details |
| `POST` | `/api/employees/:id/deactivate` | Admin | Deactivate employee |

### Compensation & Payroll
| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/compensation?month=YYYY-MM` | Admin | Salaries, bonuses, incentives & perks |
| `PUT` | `/api/compensation/salary` | Admin | Upsert employee salary structure |
| `POST` / `DELETE` | `/api/compensation/bonuses[/:id]` | Admin | Assign or remove bonus |
| `POST` / `DELETE` | `/api/compensation/incentives[/:id]` | Admin | Assign or remove incentive |
| `POST` / `DELETE` | `/api/compensation/perks[/:id]` | Admin | Assign or remove perk (cash or non-cash) |
| `GET` | `/api/payrolls?month=YYYY-MM` | Admin | List payroll records for a month |
| `POST` | `/api/payrolls/generate` | Admin | Generate or refresh draft payrolls for active employees |
| `POST` | `/api/payrolls/finalize` | Admin | Finalize and lock all draft payrolls for a month |
| `GET` | `/api/payrolls/:id/pdf` | Admin / Owner | Download itemized PDF payslip |

---

## Deployment

Because this app runs a persistent Express server (`server.ts`) and writes to a local SQLite database (`data/ems.db`), deploy it to a **persistent Node.js 22 host** such as **Render**, **Railway**, or **Fly.io**:

- **Build command:** `npm run build`
- **Start command:** `npm start`
- **Persistent disk:** Mount a volume at `/app/data` so `ems.db` survives restarts.
- **Environment variables:** Set `APP_URL`, `SESSION_SECRET`, and (optional) `SMTP_*` / `ADMIN_*`.
- **Firebase Authorized Domains:** Add your live domain under **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works in production.

*(Note: Netlify alone hosts static frontends/serverless functions and cannot run `server.ts` or persist `data/ems.db`.)*

---

## License

Private / internal use unless otherwise specified.
