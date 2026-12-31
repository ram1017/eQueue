import { type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import {
  AuthenticationError,
  AuthenticationProvider,
  AuthenticationRegistry,
  type AuthenticationResult,
  type SessionRecord,
  SessionService,
} from '@nestjs/authentication';
import type { User } from '@equeue/db';

/**
 * Signs the phone app in from `Authorization: Bearer <token>`. The token opens a row in `sessions`, exactly like the
 * web's cookie, so expiry and sign-out work the same. The package only has bearer providers for JWTs and API keys.
 * No bearer header: null, so the request stays signed out. A bearer header with a bad token: 401.
 */
@Injectable()
export class BearerAuth extends AuthenticationProvider<User, SessionRecord> {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(AuthenticationRegistry) registry: AuthenticationRegistry,
  ) {
    super();
    // After the cookie (order 0), so nothing changes for the web.
    registry.registerProvider(this, { order: 1 });
  }

  async authenticate(context: ExecutionContext): Promise<AuthenticationResult<User, SessionRecord> | null> {
    const [scheme, ...rest] = this.header(context, 'authorization')?.trim().split(/\s+/) ?? [];
    if (scheme?.toLowerCase() !== 'bearer') return null;

    // Anything but exactly one token is invalid, which validate() answers with null.
    const session = await this.sessions.validate(rest.join(' '));
    // The store joined the user in the same query (see session.store.ts).
    const user = session?.extra?.user;
    if (!session || !user) throw new AuthenticationError('Sign in again', { code: 'invalid_token' });
    const { extra: _extra, ...stored } = session;
    return { user, session: stored };
  }
}
