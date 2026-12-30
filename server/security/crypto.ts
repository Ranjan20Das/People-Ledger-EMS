import crypto from 'node:crypto';
import { getExpectedOrigin } from '../config/env.ts';

const SCRYPT_KEYLEN = 64;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(password, salt, SCRYPT_KEYLEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P })
    .toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
    });
    const expected = Buffer.from(keyHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

export function isAllowedRequestOrigin(
  originHeader: string | undefined,
  hostHeader: string | undefined,
): boolean {
  if (!originHeader) return false;
  const expected = getExpectedOrigin();
  if (originHeader === expected) return true;
  if (hostHeader) {
    try {
      const originUrl = new URL(originHeader);
      if (originUrl.host === hostHeader) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Exact BigDecimal-equivalent monetary arithmetic using integer cents.
 * Prevents floating-point rounding drift in payroll calculations.
 */
export const Money = {
  toCents(value: string | number): number {
    const str = typeof value === 'number' ? value.toFixed(2) : value.trim();
    const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(str);
    if (!match) {
      throw new Error(`Invalid monetary value: ${str}`);
    }
    const sign = match[1] === '-' ? -1 : 1;
    const whole = Number(match[2]);
    const frac = (match[3] || '').padEnd(2, '0');
    return sign * (whole * 100 + Number(frac));
  },

  fromCents(cents: number): string {
    const safe = Math.round(cents);
    const sign = safe < 0 ? '-' : '';
    const abs = Math.abs(safe);
    const dollars = Math.floor(abs / 100);
    const remainder = String(abs % 100).padStart(2, '0');
    return `${sign}${dollars}.${remainder}`;
  },

  toNumber(cents: number): number {
    return Math.round(cents) / 100;
  },

  formatCurrency(cents: number): string {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Math.round(cents) / 100);
  },

  /**
   * Net pay = basic + allowances + bonus + incentives + cash perks - deductions.
   * Non-cash perks are excluded from net pay.
   */
  computeNetPayCents(parts: {
    basicSalaryCents: number;
    allowancesCents: number;
    bonusTotalCents: number;
    incentiveTotalCents: number;
    cashPerksTotalCents: number;
    deductionsCents: number;
  }): number {
    const gross =
      Math.round(parts.basicSalaryCents) +
      Math.round(parts.allowancesCents) +
      Math.round(parts.bonusTotalCents) +
      Math.round(parts.incentiveTotalCents) +
      Math.round(parts.cashPerksTotalCents);
    return gross - Math.round(parts.deductionsCents);
  },
};
