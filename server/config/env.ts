import crypto from 'node:crypto';

const runtimeFallbackSecret = crypto.randomBytes(32).toString('hex');

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  try {
    return new URL(getAppUrl()).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

export function getGoogleConfig(): {
  clientId: string;
  clientSecret: string;
  configured: boolean;
} {
  const clientId = (process.env['GOOGLE_CLIENT_ID'] || '').trim();
  const clientSecret = (process.env['GOOGLE_CLIENT_SECRET'] || '').trim();
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

export function getAdminEnvConfig(): {
  email: string;
  password: string;
  configured: boolean;
} {
  const email = (process.env['ADMIN_EMAIL'] || '').trim().toLowerCase();
  const password = process.env['ADMIN_PASSWORD'] || '';
  return {
    email,
    password,
    configured: Boolean(email && password && password.length >= 8),
  };
}

export function getSessionSecret(): string {
  return (process.env['SESSION_SECRET'] || '').trim() || runtimeFallbackSecret;
}

export function getPort(): number {
  const parsed = Number(process.env['PORT'] || 3000);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 3000;
}

export function getSmtpConfig(): {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
  configured: boolean;
} {
  const host = (process.env['SMTP_HOST'] || '').trim();
  const portRaw = Number(process.env['SMTP_PORT'] || 587);
  const port = Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 587;
  const user = (process.env['SMTP_USER'] || '').trim();
  const pass = process.env['SMTP_PASS'] || '';
  const from = (process.env['SMTP_FROM'] || user || '').trim();
  return {
    host,
    port,
    user,
    pass,
    from,
    configured: Boolean(host && user && pass && from),
  };
}
