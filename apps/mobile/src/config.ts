/**
 * Public runtime config. Only EXPO_PUBLIC_* values are inlined into the client bundle,
 * so nothing here may ever be a secret (no service-role keys).
 */
export interface AppConfig {
  readonly supabaseUrl: string | null;
  readonly supabaseAnonKey: string | null;
}

function clean(v: string | undefined): string | null {
  const t = (v ?? '').trim();
  return t.length > 0 ? t : null;
}

export function readConfig(env: Record<string, string | undefined>): AppConfig {
  const url = clean(env['EXPO_PUBLIC_SUPABASE_URL']);
  const key = clean(env['EXPO_PUBLIC_SUPABASE_ANON_KEY']);
  if (url !== null && !/^https:\/\//.test(url)) {
    throw new Error('EXPO_PUBLIC_SUPABASE_URL must start with https://');
  }
  return { supabaseUrl: url, supabaseAnonKey: key };
}

export function isBackendConfigured(c: AppConfig): boolean {
  return c.supabaseUrl !== null && c.supabaseAnonKey !== null;
}
