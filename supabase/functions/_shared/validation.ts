import { z } from 'zod';

export const DEFAULT_MAX_PAYLOAD_BYTES = 16 * 1024; // 16 KiB

export const UserIdSchema = z.string().min(1).max(128);
export const IdempotencyKeySchema = z.string().min(4).max(128);

export type ParseResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly status: 400 | 413; readonly error: string };

/**
 * Parses and validates a raw JSON request body against a strict Zod schema
 * while enforcing a maximum payload size.
 */
export function parseStrictJson<T>(
  rawBody: string,
  schema: z.ZodType<T>,
  maxBytes: number = DEFAULT_MAX_PAYLOAD_BYTES,
): ParseResult<T> {
  const byteLength = Buffer.byteLength(rawBody, 'utf8');
  if (byteLength > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: `Payload exceeds maximum allowed size of ${maxBytes} bytes`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return {
      ok: false,
      status: 400,
      error: 'Malformed JSON body',
    };
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    const first = result.error.issues[0];
    return {
      ok: false,
      status: 400,
      error: first ? `${first.path.join('.') || 'body'}: ${first.message}` : 'Validation failed',
    };
  }

  return { ok: true, data: result.data };
}
