import { z } from 'zod';
import { parseStrictJson } from '../_shared/validation.js';
import type { CallerContext, InMemorySupabaseDb } from '../_shared/rlsSimulator.js';

export const DeleteAccountSchema = z
  .object({
    confirmation: z.literal('DELETE'),
  })
  .strict();

export interface DeleteAccountResponse {
  readonly status: number;
  readonly body:
    | { readonly ok: true; readonly deletedUserId: string }
    | { readonly ok: false; readonly error: string };
}

const SERVICE_CTX: CallerContext = { role: 'service_role', uid: null };

/**
 * Cascading account deletion Edge Function (H07).
 * Requires explicit confirmation === "DELETE".
 */
export function handleDeleteAccount(
  db: InMemorySupabaseDb,
  userId: string | null,
  rawBody: string,
): DeleteAccountResponse {
  if (!userId) {
    return { status: 401, body: { ok: false, error: 'Unauthorized' } };
  }

  const parsed = parseStrictJson(rawBody, DeleteAccountSchema);
  if (!parsed.ok) {
    return { status: parsed.status, body: { ok: false, error: parsed.error } };
  }

  db.deleteAllUserData(SERVICE_CTX, userId);

  return {
    status: 200,
    body: { ok: true, deletedUserId: userId },
  };
}
