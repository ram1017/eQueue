import { Inject, Injectable } from '@nestjs/common';
import { AuthenticationStorage, type MfaState, type SessionRecord, type SessionStore } from '@nestjs/authentication';
import { and, type DbHandle, eq, lt, type Session, sessions, users } from '@equeue/db';
import { DB_HANDLE } from '../database/database.module.js';

/**
 * Where @nestjs/authentication keeps browser sessions: the `sessions` table (decision 2026-12-19).
 * Registers itself in its constructor, so the module never falls back to its in-memory store.
 * Each method follows the rule written on `SessionStore`; `authenticationStoreContract()` checks them in
 * test/session-store.e2e-spec.ts.
 */
@Injectable()
export class PostgresSessionStore implements SessionStore {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(AuthenticationStorage) storage: AuthenticationStorage,
  ) {
    storage.registerSource({ sessions: this });
  }

  /** The session with its user, in one query, so each signed-in request costs one read. */
  async getSession(id: string): Promise<SessionRecord | undefined> {
    const [row] = await this.handle.db
      .select({ session: sessions, user: users })
      .from(sessions)
      .leftJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.id, id))
      .limit(1);
    return row ? { ...toRecord(row.session), extra: { user: row.user } } : undefined;
  }

  async createSession(record: SessionRecord): Promise<void> {
    // Keeps the table bounded: a sign-in clears sessions that have run out (times come from the service's clock).
    await this.handle.db.delete(sessions).where(lt(sessions.expiresAt, record.createdAt));
    await this.handle.db.insert(sessions).values({
      id: record.id,
      userId: record.userId,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      lastActiveAt: record.lastActiveAt,
      mfa: record.mfa ?? null,
      metadata: record.metadata ?? null,
    });
  }

  /** One conditional write: never revives a deleted session, never moves the time back. */
  async touchSession(id: string, lastActiveAt: Date): Promise<void> {
    await this.handle.db
      .update(sessions)
      .set({ lastActiveAt })
      .where(and(eq(sessions.id, id), lt(sessions.lastActiveAt, lastActiveAt)));
  }

  async deleteSession(id: string): Promise<boolean> {
    const deleted = await this.handle.db.delete(sessions).where(eq(sessions.id, id)).returning({ id: sessions.id });
    return deleted.length > 0;
  }

  async listUserSessions(userId: string): Promise<SessionRecord[]> {
    const rows = await this.handle.db.select().from(sessions).where(eq(sessions.userId, userId));
    return rows.map(toRecord);
  }

  async deleteUserSessions(userId: string): Promise<void> {
    await this.handle.db.delete(sessions).where(eq(sessions.userId, userId));
  }
}

/** Optional fields come back absent, never `null` (the store contract). */
function toRecord(row: Session): SessionRecord {
  return {
    id: row.id,
    userId: row.userId,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    lastActiveAt: row.lastActiveAt,
    ...(row.mfa ? { mfa: row.mfa as MfaState } : {}),
    ...(row.metadata ? { metadata: row.metadata } : {}),
  };
}
