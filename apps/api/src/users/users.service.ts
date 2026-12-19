import { Inject, Injectable } from '@nestjs/common';
import type { Me } from '@equeue/contracts';
import type { Contact } from '@equeue/domain';
import { type DbHandle, eq, sql, type User, users } from '@equeue/db';
import { DB_HANDLE } from '../database/database.module.js';

@Injectable()
export class UsersService {
  constructor(@Inject(DB_HANDLE) private readonly handle: DbHandle) {}

  async findById(id: string): Promise<User | null> {
    const [user] = await this.handle.db.select().from(users).where(eq(users.id, id)).limit(1);
    return user ?? null;
  }

  /**
   * The user with this phone or email, created on their first sign-in, marked verified. One statement, so two
   * sign-ins of a new contact at the same moment cannot create two users (phone and email are each UNIQUE).
   */
  async upsertVerified(contact: Contact): Promise<User> {
    const column = contact.channel === 'email' ? users.email : users.phone;
    const [user] = await this.handle.db
      .insert(users)
      .values({ [contact.channel]: contact.address, verifiedAt: sql`now()` })
      .onConflictDoUpdate({ target: column, set: { verifiedAt: sql`now()` } })
      .returning();
    if (!user) throw new Error('Upsert returned no row');
    return user;
  }

  async setName(id: string, name: string): Promise<User> {
    const [user] = await this.handle.db.update(users).set({ name }).where(eq(users.id, id)).returning();
    if (!user) throw new Error(`No user ${id}`);
    return user;
  }
}

/** The contract shape of a user: never the phone, email or internal fields. */
export function toMe(user: User): Me {
  return { id: user.id, name: user.name, verified: user.verifiedAt !== null };
}
