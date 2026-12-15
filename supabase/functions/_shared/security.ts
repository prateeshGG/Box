import crypto from 'node:crypto';

const SENSITIVE_KEY_PATTERN =
  /token|receipt|authorization|secret|password|signature|apikey|api_key|bearer|cookie|jwt/i;

/**
 * Recursively scrubs tokens, receipts, signatures, and secrets from structured log objects.
 */
export function redactSecrets(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (value.startsWith('Bearer ') || value.length > 64) {
      return '[REDACTED]';
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactSecrets(val);
      }
    }
    return out;
  }
  return value;
}

/**
 * Computes HMAC-SHA256 hex digest for webhook/callback signature verification.
 */
export function computeHmacSha256(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

/**
 * Constant-time HMAC-SHA256 verification.
 */
export function verifyHmacSha256(payload: string, signatureHex: string, secret: string): boolean {
  if (!signatureHex || !secret) return false;
  const expected = computeHmacSha256(payload, secret);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(signatureHex, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
