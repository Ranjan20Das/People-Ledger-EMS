import { useCallback, useEffect, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { AlertCircle, CheckCircle2, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { ApiError, apiRequest, setCsrfToken } from '../api';
import { auth, googleProvider } from '../firebase';
import type { AuthConfigDto, UserDto } from '../types';

type AuthView = 'signup' | 'login' | 'admin-setup' | 'forgot' | 'reset';

interface AuthScreenProps {
  onAuthenticated: (user: UserDto, csrfToken: string) => void;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function describeFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in window was closed before completing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Popups were blocked by your browser. Please allow popups and try again.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Another sign-in popup is already open.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while contacting Google Sign-In. Please check your connection and try again.';
  }
  if (err instanceof ApiError || err instanceof Error) {
    return err.message;
  }
  return 'Could not complete Google Sign-In. Please try again.';
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [view, setView] = useState<AuthView>('signup');
  const [config, setConfig] = useState<AuthConfigDto | null>(null);
  const [imageError, setImageError] = useState(false);

  // Form states
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [smtpHint, setSmtpHint] = useState<string | null>(null);

  // Reset password link states
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [resetEmail, setResetEmail] = useState<string | null>(null);
  const [verifyingToken, setVerifyingToken] = useState(false);

  const loadConfig = useCallback(async () => {
    try {
      const cfg = await apiRequest<AuthConfigDto>('/api/auth/config');
      setConfig(cfg);
    } catch {
      // Keep UI functional even if config call temporarily fails
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  // Detect ?resetToken=... from emailed verification link
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('resetToken');
    if (!token) return;

    // Immediately strip token from address bar so it cannot leak via referrers
    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, document.title, cleanUrl);

    setResetToken(token);
    setView('reset');
    setVerifyingToken(true);
    setError(null);
    setNotice(null);

    apiRequest<{ valid: boolean; email: string | null }>(
      `/api/auth/reset-password/verify?token=${encodeURIComponent(token)}`,
    )
      .then((res) => {
        if (res.valid) {
          setResetEmail(res.email);
        } else {
          setResetToken(null);
          setError('This password reset link is invalid or has expired. Please request a new one.');
          setView('forgot');
        }
      })
      .catch(() => {
        setResetToken(null);
        setError('Could not verify this reset link. Please request a new one.');
        setView('forgot');
      })
      .finally(() => {
        setVerifyingToken(false);
      });
  }, []);

  const switchView = (next: AuthView) => {
    setView(next);
    setError(null);
    setSmtpHint(null);
    if (next !== 'login') {
      setNotice(null);
    }
    setPassword('');
    setConfirmPassword('');
  };

  const handleFirebaseGoogleAuth = async (intent: 'signup' | 'login') => {
    setError(null);
    setNotice(null);
    setGoogleLoading(true);

    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const idToken = await credential.user.getIdToken();

      const result = await apiRequest<{
        outcome: 'signed_up' | 'already_registered' | 'logged_in';
        email: string;
        user: UserDto | null;
        csrfToken: string | null;
      }>('/api/auth/firebase', {
        method: 'POST',
        body: JSON.stringify({ idToken, intent }),
      });

      if (intent === 'signup') {
        // Keep session strictly gated behind Login per app flow
        await signOut(auth).catch(() => {});
        if (result.email) setEmail(result.email);
        setPassword('');
        setConfirmPassword('');
        setView('login');
        setNotice(
          result.outcome === 'already_registered'
            ? `An account for ${result.email} already exists. Click "Continue with Google" below to sign in.`
            : `Account created with Google (${result.email}). Now click "Continue with Google" to sign in.`,
        );
        return;
      }

      if (result.user && result.csrfToken) {
        setCsrfToken(result.csrfToken);
        onAuthenticated(result.user, result.csrfToken);
      } else {
        await signOut(auth).catch(() => {});
        setError('Could not start your session. Please try signing in again.');
      }
    } catch (err) {
      await signOut(auth).catch(() => {});
      setError(describeFirebaseAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSmtpHint(null);

    if (view === 'signup' || view === 'admin-setup') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
    }

    if (view === 'signup' || view === 'admin-setup' || view === 'reset') {
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (view === 'signup') {
        await apiRequest<{ message: string }>('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify({ fullName, email, password, confirmPassword }),
        });
        setPassword('');
        setConfirmPassword('');
        setView('login');
        setNotice('Account created successfully. Sign in below to continue.');
      } else if (view === 'admin-setup') {
        await apiRequest<{ message: string }>('/api/auth/admin-setup', {
          method: 'POST',
          body: JSON.stringify({ fullName, email, password, confirmPassword }),
        });
        await loadConfig();
        setPassword('');
        setConfirmPassword('');
        setView('login');
        setNotice('Initial Admin account created. Sign in below to access all HR & payroll tools.');
      } else if (view === 'forgot') {
        const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setNotice(res.message);
      } else if (view === 'reset') {
        if (!resetToken) {
          setError('Missing reset token. Please request a new reset link.');
          setView('forgot');
          return;
        }
        const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: resetToken, password, confirmPassword }),
        });
        setResetToken(null);
        setResetEmail(null);
        setPassword('');
        setConfirmPassword('');
        setView('login');
        setNotice(res.message);
      } else {
        const result = await apiRequest<{ user: UserDto; csrfToken: string }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setCsrfToken(result.csrfToken);
        onAuthenticated(result.user, result.csrfToken);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'SMTP_NOT_CONFIGURED') {
        setSmtpHint(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Request failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 bg-[#F6F7F9] lg:grid-cols-12">
      {/* Left Architectural Editorial Column */}
      <div className="relative hidden overflow-hidden bg-slate-900 lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
        {!imageError ? (
          <img
            src="/src/assets/images/auth_office_architecture_1798635380210.jpg"
            alt="Sunlit modern workplace interior"
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/35" />

        <div className="relative z-10 p-10">
          <span className="font-display text-lg font-bold tracking-tight text-white">
            PeopleLedger
          </span>
        </div>

        <div className="relative z-10 p-10">
          <h2 className="max-w-sm text-3xl font-semibold leading-tight tracking-tight text-white text-balance">
            Workforce records, compensation, and payroll in one ledger.
          </h2>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-200/90">
            Role-based HR operations with verified Google Sign-In, exact monthly net pay
            calculation, and downloadable employee payslips.
          </p>
          <div className="mt-8 flex items-center gap-3 text-xs text-slate-300">
            <span>Role-based access</span>
            <span aria-hidden="true">·</span>
            <span>Exact payroll ledger</span>
            <span aria-hidden="true">·</span>
            <span>PDF payslips</span>
          </div>
        </div>
      </div>

      {/* Right Authentication Form Column */}
      <div className="flex flex-col justify-center px-6 py-12 sm:px-10 lg:col-span-7 lg:px-16">
        <div className="mx-auto w-full max-w-[440px]">
          <div className="mb-8 lg:hidden">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              PeopleLedger
            </span>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">
            {view === 'signup'
              ? 'Create your account'
              : view === 'login'
                ? 'Sign in to PeopleLedger'
                : view === 'forgot'
                  ? 'Reset your password'
                  : view === 'reset'
                    ? 'Choose a new password'
                    : 'Claim initial Admin account'}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {view === 'signup'
              ? 'New accounts start as Employees pending administrator approval.'
              : view === 'login'
                ? 'Enter your credentials or continue with Google.'
                : view === 'forgot'
                  ? 'Enter your account email and we will send a single-use verification link.'
                  : view === 'reset'
                    ? resetEmail
                      ? `Setting a new password for ${resetEmail}.`
                      : 'Verifying your reset link...'
                    : 'Set up the first Admin/HR account. This one-time setup locks once claimed.'}
          </p>

          {notice && (
            <div
              role="status"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {smtpHint && (
            <div
              role="status"
              className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-950"
            >
              <p className="font-semibold">Email setup required</p>
              <p className="mt-1">{smtpHint}</p>
            </div>
          )}

          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6 sm:p-7">
            {(view === 'signup' || view === 'login') && (
              <>
                <button
                  type="button"
                  onClick={() => handleFirebaseGoogleAuth(view === 'signup' ? 'signup' : 'login')}
                  disabled={googleLoading || submitting}
                  className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1 disabled:opacity-60"
                >
                  <GoogleMark />
                  {googleLoading ? 'Waiting for Google...' : 'Continue with Google'}
                </button>

                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200" />
                  <span className="text-xs font-medium text-slate-400">or with email</span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>
              </>
            )}

            {view === 'reset' && verifyingToken ? (
              <div className="py-8 text-center text-sm text-slate-500">
                Verifying your reset link...
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {(view === 'signup' || view === 'admin-setup') && (
                  <div>
                    <label htmlFor="auth-fullname" className="block text-sm font-medium text-slate-700">
                      Full name
                    </label>
                    <input
                      id="auth-fullname"
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
                    />
                  </div>
                )}

                {view !== 'reset' && (
                  <div>
                    <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700">
                      Email address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
                    />
                  </div>
                )}

                {view !== 'forgot' && (
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700">
                        {view === 'reset' ? 'New password' : 'Password'}
                      </label>
                      {view === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchView('forgot')}
                          className="text-xs font-medium text-[#1D4ED8] hover:underline"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative mt-1.5">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete={view === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={view === 'login' ? 'Enter your password' : 'At least 8 characters'}
                        className="block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {(view === 'signup' || view === 'admin-setup' || view === 'reset') && (
                  <div>
                    <label htmlFor="auth-confirm" className="block text-sm font-medium text-slate-700">
                      Confirm password
                    </label>
                    <input
                      id="auth-confirm"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || googleLoading}
                  className="w-full rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1 disabled:opacity-60"
                >
                  {submitting
                    ? 'Please wait...'
                    : view === 'signup'
                      ? 'Create account'
                      : view === 'login'
                        ? 'Sign in'
                        : view === 'forgot'
                          ? 'Send reset link'
                          : view === 'reset'
                            ? 'Update password'
                            : 'Create Admin account'}
                </button>
              </form>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
            {view === 'signup' ? (
              <p>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchView('login')}
                  className="font-semibold text-[#1D4ED8] hover:underline"
                >
                  Login
                </button>
              </p>
            ) : view === 'forgot' || view === 'reset' ? (
              <p>
                Remembered your password?{' '}
                <button
                  type="button"
                  onClick={() => switchView('login')}
                  className="font-semibold text-[#1D4ED8] hover:underline"
                >
                  Back to Login
                </button>
              </p>
            ) : (
              <p>
                Need an employee account?{' '}
                <button
                  type="button"
                  onClick={() => switchView('signup')}
                  className="font-semibold text-[#1D4ED8] hover:underline"
                >
                  Sign up
                </button>
              </p>
            )}

            {config?.needsAdminSetup && view !== 'admin-setup' && view !== 'reset' && (
              <button
                type="button"
                onClick={() => switchView('admin-setup')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                First-time Admin setup
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
