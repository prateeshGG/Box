import type { AuthSession, AuthTransport } from './authClient.js';
import type { EconomyApiTransport } from '../monetization/economyClient.js';

export type FetchLike = (
  input: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface SupabaseTransportOptions {
  readonly url: string;
  readonly anonKey: string;
  readonly fetchImpl: FetchLike;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/** Guest sign-in through Supabase Auth (anonymous sign-ins must be enabled in the project). */
export class SupabaseAuthTransport implements AuthTransport {
  public constructor(private readonly opts: SupabaseTransportOptions) {}

  public async signInAnonymously(): Promise<AuthSession> {
    const res = await this.opts.fetchImpl(`${this.opts.url}/auth/v1/signup`, {
      method: 'POST',
      headers: { apikey: this.opts.anonKey, 'content-type': 'application/json' },
      body: '{}',
    });
    if (!res.ok) throw new Error(`guest sign-in failed (${res.status})`);
    const body = await res.json();
    if (!isRecord(body) || typeof body['access_token'] !== 'string' || !isRecord(body['user'])) {
      throw new Error('guest sign-in returned an unexpected response');
    }
    const userId = body['user']['id'];
    if (typeof userId !== 'string') throw new Error('guest sign-in returned no user id');
    return {
      userId,
      isGuest: true,
      provider: 'guest',
      displayName: 'Guest',
      accessToken: body['access_token'],
    };
  }

  public linkProvider(): Promise<AuthSession> {
    return Promise.reject(new Error('Account linking needs native Apple/Google sign-in, not configured yet'));
  }

  public signOut(): Promise<void> {
    return Promise.resolve();
  }
}

/** Authenticated POST to Edge Functions; the access token is only ever put in the header. */
export class SupabaseEconomyTransport implements EconomyApiTransport {
  public constructor(
    private readonly opts: SupabaseTransportOptions,
    private readonly getToken: () => string | null,
  ) {}

  public async post<TReq, TRes>(path: string, payload: TReq): Promise<TRes> {
    const token = this.getToken();
    if (token === null) throw new Error('not signed in');
    const res = await this.opts.fetchImpl(`${this.opts.url}${path}`, {
      method: 'POST',
      headers: {
        apikey: this.opts.anonKey,
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(`request failed (${res.status})`);
    return body as TRes;
  }
}
