import type { INestApplication } from '@nestjs/common';
import { SessionService } from '@nestjs/authentication';
import { bookings, type DbHandle, eventNotify, events, inArray, or, users } from '@equeue/db';
import { randomUUID } from 'node:crypto';
import { DB_HANDLE } from '../../src/database/database.module.js';

/**
 * Signed-in test users without the OTP flow: a user row plus a real session (the same `SessionService` the sign-in
 * uses). Keeps feature tests independent of Redis, which auth.e2e-spec empties while other files run.
 */
export class TestUsers {
  private readonly ids: string[] = [];

  constructor(private readonly app: INestApplication) {}

  /** A new user and the `Cookie` header that signs them in. */
  async signedIn(name = 'Test Host'): Promise<{ id: string; cookie: string }> {
    const db = this.app.get<DbHandle>(DB_HANDLE).db;
    const [user] = await db
      .insert(users)
      .values({ name, email: `e2e-${randomUUID()}@example.com`, verifiedAt: new Date() })
      .returning();
    if (!user) throw new Error('No user');
    this.ids.push(user.id);
    const { token } = await this.app.get(SessionService).create(user.id);
    return { id: user.id, cookie: `sid=${token}` };
  }

  /** Deletes the users and what they made or joined (sessions go with them: ON DELETE CASCADE). */
  async cleanup(): Promise<void> {
    if (!this.ids.length) return;
    const db = this.app.get<DbHandle>(DB_HANDLE).db;
    const hosted = db.select({ id: events.id }).from(events).where(inArray(events.hostId, this.ids));
    await db.delete(bookings).where(or(inArray(bookings.userId, this.ids), inArray(bookings.eventId, hosted)));
    await db.delete(eventNotify).where(or(inArray(eventNotify.userId, this.ids), inArray(eventNotify.eventId, hosted)));
    await db.delete(events).where(inArray(events.hostId, this.ids));
    await db.delete(users).where(inArray(users.id, this.ids));
  }
}
