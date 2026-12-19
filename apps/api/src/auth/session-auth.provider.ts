import { Inject, Injectable } from '@nestjs/common';
import { AuthenticationRegistry, type SessionRecord, SessionCookieProvider } from '@nestjs/authentication';
import type { User } from '@equeue/db';
import { UsersService } from '../users/users.service.js';

/**
 * Signs requests in from the session cookie. The store already joined the user (`session.extra.user`), so this is
 * free; a missing user (deleted) returns null, which ends the session.
 */
@Injectable()
export class SessionAuth extends SessionCookieProvider<User> {
  constructor(
    @Inject(UsersService) private readonly users: UsersService,
    @Inject(AuthenticationRegistry) registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  protected validate(session: SessionRecord): Promise<User | null> | User | null {
    if (session.extra) return session.extra.user;
    return this.users.findById(session.userId);
  }
}
