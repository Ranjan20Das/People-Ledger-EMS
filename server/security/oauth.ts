import { sha256Hex, randomToken, safeEqualStrings } from './crypto.ts';

export type OAuthIntent = 'signup' | 'login';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;

interface PendingStateEntry {
  nonceHash: string;
  intent: OAuthIntent;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __emsOAuthPendingStates?: Map<string, PendingStateEntry>;
};

const pendingStates = (globalStore.__emsOAuthPendingStates ??= new Map());

export const OAUTH_STATE_COOKIE = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'ems_session';
export const CSRF_COOKIE_NAME = 'ems_csrf';

export function createGoogleOAuthState(intent: OAuthIntent): {
  state: string;
  nonce: string;
} {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }

  const state = randomToken(32);
  const nonce = randomToken(32);
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    intent,
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeGoogleOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): { valid: boolean; intent: OAuthIntent } {
  if (!incomingState || !cookieNonce) {
    return { valid: false, intent: 'login' };
  }
  const entry = pendingStates.get(incomingState);
  if (!entry) {
    return { valid: false, intent: 'login' };
  }
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) {
    return { valid: false, intent: entry.intent };
  }

  const valid = safeEqualStrings(entry.nonceHash, sha256Hex(cookieNonce));
  return { valid, intent: entry.intent };
}

export interface OAuthCallbackPayload {
  type: 'OAUTH_AUTH_SUCCESS' | 'OAUTH_AUTH_ERROR';
  intent?: OAuthIntent;
  outcome?: 'signed_up' | 'already_registered' | 'logged_in';
  email?: string;
  error?: string;
}

export function renderOAuthCallbackHtml(payload: OAuthCallbackPayload): string {
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const isSuccess = payload.type === 'OAUTH_AUTH_SUCCESS';
  const heading = isSuccess ? 'Google authentication complete' : 'Could not complete sign-in';
  const detail = isSuccess
    ? 'This window will close automatically and return you to PeopleLedger.'
    : payload.error || 'Please close this window and try again.';

  const safeHeading = heading.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const safeDetail = detail.replace(/</g, '&lt;').replace(/>/g, '&gt;');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>PeopleLedger — Google Sign-In</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f6f7f9; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
      .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px 32px; max-width: 400px; text-align: center; }
      h1 { font-size: 18px; margin: 0 0 8px; }
      p { font-size: 14px; color: #475569; margin: 0; line-height: 1.5; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${safeHeading}</h1>
      <p>${safeDetail}</p>
    </div>
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(msg, window.location.origin);
          window.setTimeout(function () { window.close(); }, 180);
        } else {
          window.location.href = '/';
        }
      })();
    </script>
  </body>
</html>`;
}
