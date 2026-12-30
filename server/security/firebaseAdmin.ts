import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { BadRequestError, UnauthorizedError } from '../exception/errors.ts';

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

let cachedConfig: FirebaseAppletConfig | null = null;

function readFirebaseConfig(): FirebaseAppletConfig {
  if (cachedConfig) return cachedConfig;
  const configPath = path.resolve('firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    return {};
  }
  const raw = fs.readFileSync(configPath, 'utf8');
  cachedConfig = JSON.parse(raw) as FirebaseAppletConfig;
  return cachedConfig;
}

export function isFirebaseConfigured(): boolean {
  const cfg = readFirebaseConfig();
  return Boolean(cfg.projectId && cfg.projectId !== 'remixed-project-id');
}

export function getFirebaseProjectId(): string | null {
  const cfg = readFirebaseConfig();
  if (!cfg.projectId || cfg.projectId === 'remixed-project-id') return null;
  return cfg.projectId;
}

function getFirebaseAdminApp(): App {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new BadRequestError(
      'Firebase Authentication is not configured for this project yet.',
      'FIREBASE_NOT_CONFIGURED',
    );
  }
  return getApps().length ? getApp() : initializeApp({ projectId });
}

/**
 * Verifies a Firebase ID token signature & audience against the configured projectId.
 * Does not require IAM permissions or service account keys.
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  const app = getFirebaseAdminApp();
  try {
    const decoded = await getAuth(app).verifyIdToken(idToken);
    if (!decoded.uid || !decoded.email) {
      throw new UnauthorizedError('Google account did not return a valid email address.');
    }
    if (decoded.email_verified !== true) {
      throw new UnauthorizedError('Please verify your Google email address before continuing.');
    }
    return decoded;
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof BadRequestError) {
      throw err;
    }
    console.error('Firebase ID token verification failed:', err);
    throw new UnauthorizedError('Invalid or expired Google sign-in token. Please try again.');
  }
}
