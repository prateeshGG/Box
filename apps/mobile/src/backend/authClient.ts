export type AuthProvider = 'guest' | 'apple' | 'google' | 'email';

export interface AuthSession {
  readonly userId: string;
  readonly isGuest: boolean;
  readonly provider: AuthProvider;
  readonly displayName: string;
  readonly accessToken: string;
}

export interface AuthTransport {
  signInAnonymously(): Promise<AuthSession>;
  linkProvider(
    currentSession: AuthSession,
    provider: Exclude<AuthProvider, 'guest'>,
    credential: string,
  ): Promise<AuthSession>;
  signOut(currentSession: AuthSession): Promise<void>;
}

/**
 * Client-side auth manager supporting instant guest sign-in and later
 * Apple/Google/email account linking without ever logging access tokens.
 */
export class AuthClient {
  private readonly transport: AuthTransport;
  private session: AuthSession | null = null;

  public constructor(transport: AuthTransport) {
    this.transport = transport;
  }

  public getSession(): AuthSession | null {
    return this.session;
  }

  public async ensureGuestSession(): Promise<AuthSession> {
    if (this.session) {
      return this.session;
    }
    this.session = await this.transport.signInAnonymously();
    return this.session;
  }

  public async linkAccount(
    provider: Exclude<AuthProvider, 'guest'>,
    credential: string,
  ): Promise<AuthSession> {
    const active = await this.ensureGuestSession();
    const linked = await this.transport.linkProvider(active, provider, credential);
    this.session = linked;
    return linked;
  }

  public async signOut(): Promise<void> {
    if (!this.session) return;
    await this.transport.signOut(this.session);
    this.session = null;
  }
}
