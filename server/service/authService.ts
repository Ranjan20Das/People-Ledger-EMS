import { getAdminEnvConfig, getAppUrl, getGoogleConfig, getRedirectUri } from '../config/env.ts';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
} from '../exception/errors.ts';
import { toUserDto } from '../mapper/mappers.ts';
import { employeeRepo, passwordResetRepo, sessionRepo, userRepo } from '../repository/index.ts';
import { hashPassword, randomToken, sha256Hex, verifyPassword } from '../security/crypto.ts';
import { createGoogleOAuthState, type OAuthIntent } from '../security/oauth.ts';
import { isFirebaseConfigured, verifyFirebaseIdToken } from '../security/firebaseAdmin.ts';
import { emailService } from './emailService.ts';

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

export const authService = {
  getBootstrapStatus() {
    const adminExists = userRepo.countAdmins() > 0;
    const envAdmin = getAdminEnvConfig();
    const google = getGoogleConfig();
    const appUrl = getAppUrl();
    return {
      needsAdminSetup: !adminExists && !envAdmin.configured,
      firebaseConfigured: isFirebaseConfigured(),
      googleConfigured: google.configured || isFirebaseConfigured(),
      smtpConfigured: emailService.isConfigured(),
      callbackUrl: getRedirectUri('/auth/callback'),
      appUrl,
    };
  },

  claimInitialAdmin(params: { fullName: string; email: string; password: string }) {
    const envAdmin = getAdminEnvConfig();
    if (envAdmin.configured) {
      throw new ForbiddenError('Admin account is already managed via environment configuration.');
    }
    if (userRepo.countAdmins() > 0) {
      throw new ConflictError('An administrator account has already been created.');
    }
    const existing = userRepo.findByEmail(params.email);
    if (existing) {
      throw new ConflictError('An account with this email already exists.');
    }
    const passwordHash = hashPassword(params.password);
    const admin = userRepo.create({
      fullName: params.fullName,
      email: params.email,
      passwordHash,
      authProvider: 'LOCAL',
      role: 'ADMIN',
      approvalStatus: 'APPROVED',
    });
    return toUserDto(admin, null);
  },

  signup(params: { fullName: string; email: string; password: string }) {
    const existing = userRepo.findByEmail(params.email);
    if (existing) {
      throw new ConflictError('An account with this email already exists. Please sign in.');
    }
    const passwordHash = hashPassword(params.password);
    const user = userRepo.create({
      fullName: params.fullName,
      email: params.email,
      passwordHash,
      authProvider: 'LOCAL',
      role: 'EMPLOYEE',
      approvalStatus: 'PENDING',
    });
    return toUserDto(user, null);
  },

  login(params: { email: string; password: string }) {
    const user = userRepo.findByEmail(params.email);
    if (!user) {
      throw new UnauthorizedError('Invalid email or password.');
    }
    if (!user.password_hash) {
      throw new UnauthorizedError(
        'This account uses Google Sign-In. Please click "Continue with Google".',
      );
    }
    if (!verifyPassword(params.password, user.password_hash)) {
      throw new UnauthorizedError('Invalid email or password.');
    }
    const session = this.createSession(user.id);
    const linked = employeeRepo.findByUserId(user.id) ?? null;
    return {
      user: toUserDto(user, linked),
      sessionToken: session.rawToken,
      csrfToken: session.csrfToken,
      maxAgeMs: SESSION_TTL_MS,
    };
  },

  createSession(userId: number) {
    const rawToken = randomToken(32);
    const csrfToken = randomToken(24);
    sessionRepo.create(sha256Hex(rawToken), userId, csrfToken, Date.now() + SESSION_TTL_MS);
    return { rawToken, csrfToken, maxAgeMs: SESSION_TTL_MS };
  },

  logout(sessionHash?: string) {
    if (sessionHash) {
      sessionRepo.deleteByHash(sessionHash);
    }
  },

  buildGoogleAuthUrl(intent: OAuthIntent) {
    const google = getGoogleConfig();
    if (!google.configured) {
      throw new BadRequestError(
        'Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Settings → Secrets.',
        'GOOGLE_OAUTH_NOT_CONFIGURED',
        { callbackUrl: getRedirectUri('/auth/callback') },
      );
    }

    const { state, nonce } = createGoogleOAuthState(intent);
    const params = new URLSearchParams({
      client_id: google.clientId,
      redirect_uri: getRedirectUri('/auth/callback'),
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
      access_type: 'online',
    });

    return {
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      nonce,
    };
  },

  async exchangeGoogleCode(code: string, intent: OAuthIntent) {
    const google = getGoogleConfig();
    if (!google.configured) {
      throw new BadRequestError('Google Sign-In credentials are missing on the server.');
    }

    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: google.clientId,
        client_secret: google.clientSecret,
        code,
        redirect_uri: getRedirectUri('/auth/callback'),
      }),
    });

    const tokenText = await tokenResp.text();
    let tokenData: { access_token?: string; error?: string; error_description?: string } = {};
    try {
      tokenData = JSON.parse(tokenText);
    } catch {
      throw new Error('Google returned an unexpected token response.');
    }

    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed.');
    }

    const profileResp = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: 'application/json',
      },
    });

    if (!profileResp.ok) {
      throw new Error('Could not fetch Google profile details.');
    }

    const profile = (await profileResp.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (!profile.sub || !profile.email) {
      throw new Error('Google profile did not include an email address.');
    }
    if (profile.email_verified === false) {
      throw new Error('Please verify your Google email address before continuing.');
    }

    const email = profile.email.toLowerCase();
    const fullName = (profile.name || email.split('@')[0] || 'Employee').trim();

    let user = userRepo.findByGoogleSub(profile.sub) ?? userRepo.findByEmail(email);

    if (intent === 'signup') {
      if (user) {
        if (!user.google_sub) {
          user = userRepo.attachGoogle(user.id, profile.sub, 'BOTH');
        }
        return {
          outcome: 'already_registered' as const,
          email,
          session: null,
        };
      }
      userRepo.create({
        fullName,
        email,
        passwordHash: null,
        googleSub: profile.sub,
        authProvider: 'GOOGLE',
        role: 'EMPLOYEE',
        approvalStatus: 'PENDING',
      });
      return {
        outcome: 'signed_up' as const,
        email,
        session: null,
      };
    }

    // intent === 'login'
    if (!user) {
      throw new BadRequestError(
        `No account found for ${email}. Please sign up with Google first.`,
        'ACCOUNT_NOT_FOUND',
      );
    }

    if (!user.google_sub) {
      user = userRepo.attachGoogle(user.id, profile.sub, user.password_hash ? 'BOTH' : 'GOOGLE');
    }

    const session = this.createSession(user.id);
    return {
      outcome: 'logged_in' as const,
      email,
      session,
    };
  },

  async authenticateWithFirebase(idToken: string, intent: OAuthIntent) {
    const decoded = await verifyFirebaseIdToken(idToken);
    const uid = decoded.uid;
    const email = (decoded.email || '').trim().toLowerCase();
    const fullName = (decoded.name || email.split('@')[0] || 'Employee').trim();

    let user = userRepo.findByGoogleSub(uid) ?? userRepo.findByEmail(email);

    if (intent === 'signup') {
      if (user) {
        if (!user.google_sub) {
          user = userRepo.attachGoogle(user.id, uid, user.password_hash ? 'BOTH' : 'GOOGLE');
        }
        return {
          outcome: 'already_registered' as const,
          email,
          user: null,
          sessionToken: null,
          csrfToken: null,
          maxAgeMs: SESSION_TTL_MS,
        };
      }

      userRepo.create({
        fullName,
        email,
        passwordHash: null,
        googleSub: uid,
        authProvider: 'GOOGLE',
        role: 'EMPLOYEE',
        approvalStatus: 'PENDING',
      });

      return {
        outcome: 'signed_up' as const,
        email,
        user: null,
        sessionToken: null,
        csrfToken: null,
        maxAgeMs: SESSION_TTL_MS,
      };
    }

    // intent === 'login'
    if (!user) {
      throw new BadRequestError(
        `No account found for ${email}. Please sign up with Google first.`,
        'ACCOUNT_NOT_FOUND',
      );
    }

    if (!user.google_sub) {
      user = userRepo.attachGoogle(user.id, uid, user.password_hash ? 'BOTH' : 'GOOGLE');
    }

    const session = this.createSession(user.id);
    const linked = employeeRepo.findByUserId(user.id) ?? null;
    return {
      outcome: 'logged_in' as const,
      email,
      user: toUserDto(user, linked),
      sessionToken: session.rawToken,
      csrfToken: session.csrfToken,
      maxAgeMs: SESSION_TTL_MS,
    };
  },

  async requestPasswordReset(emailInput: string) {
    if (!emailService.isConfigured()) {
      throw new BadRequestError(
        'Email delivery is not configured yet. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM in Settings → Secrets to send password reset links.',
        'SMTP_NOT_CONFIGURED',
      );
    }

    const email = emailInput.trim().toLowerCase();
    const user = userRepo.findByEmail(email);

    // Always return the same generic response to prevent account enumeration
    const genericMessage =
      'If an account with that email exists, a password reset link has been sent. Please check your inbox and spam folder.';

    if (!user) {
      return { message: genericMessage };
    }

    const rawToken = randomToken(32);
    const tokenHash = sha256Hex(rawToken);
    passwordResetRepo.create(tokenHash, user.id, Date.now() + RESET_TOKEN_TTL_MS);

    const resetUrl = `${getAppUrl()}/?resetToken=${encodeURIComponent(rawToken)}`;
    try {
      await emailService.sendPasswordResetEmail({
        to: user.email,
        fullName: user.full_name,
        resetUrl,
        expiresMinutes: 30,
      });
    } catch (err) {
      console.error('Failed to send password reset email:', err);
      throw new BadRequestError(
        'Could not send the reset email right now. Please verify your SMTP settings and try again.',
        'EMAIL_SEND_FAILED',
      );
    }

    return { message: genericMessage };
  },

  verifyResetToken(rawToken: string) {
    const tokenHash = sha256Hex(rawToken.trim());
    const row = passwordResetRepo.findValid(tokenHash);
    if (!row) {
      return { valid: false, email: null };
    }
    const user = userRepo.findById(row.user_id);
    if (!user) {
      return { valid: false, email: null };
    }
    return { valid: true, email: user.email };
  },

  resetPassword(params: { token: string; password: string }) {
    const tokenHash = sha256Hex(params.token.trim());
    const row = passwordResetRepo.findValid(tokenHash);
    if (!row) {
      throw new BadRequestError(
        'This password reset link is invalid or has expired. Please request a new one.',
        'RESET_TOKEN_INVALID',
      );
    }

    const user = userRepo.findById(row.user_id);
    if (!user) {
      throw new BadRequestError('Account no longer exists.', 'RESET_TOKEN_INVALID');
    }

    const consumed = passwordResetRepo.consume(tokenHash);
    if (!consumed) {
      throw new BadRequestError(
        'This password reset link has already been used. Please request a new one.',
        'RESET_TOKEN_INVALID',
      );
    }

    const nextHash = hashPassword(params.password);
    const nextProvider = user.google_sub ? 'BOTH' : 'LOCAL';
    userRepo.updatePasswordHash(user.id, nextHash, nextProvider);
    // Revoke all active sessions so old credentials cannot persist
    sessionRepo.deleteAllForUser(user.id);

    return {
      message: 'Password updated successfully. Please sign in with your new password.',
    };
  },
};
