import { randomUUID } from 'node:crypto';
import type { AuthenticationStorage, SessionRecord, SessionStore } from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { createDb, inArray, users } from '@equeue/db';
import { PostgresSessionStore } from '../src/auth/session.store.js';

// The package's own rules for a session store (expiry, conditional touch, delete counts, races), run against the
// real `sessions` table. Needs migration 0001.
const handle = createDb(process.env.DATABASE_URL ?? 'postgres://equeue:equeue@localhost:5432/equeue', {
  maxConnections: 4,
});
const noRegistry = { registerSource: () => undefined } as unknown as AuthenticationStorage;

/**
 * The suite invents user ids ("user-1"), but `sessions.user_id` is a uuid that must point at a real user (FK).
 * This wrapper gives each invented id a real test user and translates ids both ways; every query still runs
 * through PostgresSessionStore unchanged.
 */
const realIds = new Map<string, string>();
const createdUsers: string[] = [];

async function realUserId(fakeId: string): Promise<string> {
  let id = realIds.get(fakeId);
  if (!id) {
    id = randomUUID();
    realIds.set(fakeId, id);
    createdUsers.push(id);
    await handle.db.insert(users).values({ id, phone: `test-session-store-${id}` });
  }
  return id;
}

function fakeUserId(realId: string): string {
  for (const [fake, real] of realIds) if (real === realId) return fake;
  return realId;
}

function withFakeUser(record: SessionRecord): SessionRecord {
  const { extra: _extra, ...rest } = record;
  return { ...rest, userId: fakeUserId(record.userId) };
}

function mappedStore(store: PostgresSessionStore): SessionStore {
  return {
    getSession: async (id) => {
      const record = await store.getSession(id);
      return record && withFakeUser(record);
    },
    createSession: async (record) => store.createSession({ ...record, userId: await realUserId(record.userId) }),
    touchSession: (id, at) => store.touchSession(id, at),
    deleteSession: (id) => store.deleteSession(id),
    listUserSessions: async (userId) => (await store.listUserSessions(await realUserId(userId))).map(withFakeUser),
    deleteUserSessions: async (userId) => store.deleteUserSessions(await realUserId(userId)),
  };
}

describe('PostgresSessionStore contract', () => {
  afterAll(async () => {
    // Deleting the users deletes their sessions too (ON DELETE CASCADE).
    if (createdUsers.length) await handle.db.delete(users).where(inArray(users.id, createdUsers));
    await handle.close();
  });

  const cases = authenticationStoreContract(
    () => ({ sessions: mappedStore(new PostgresSessionStore(handle, noRegistry)) }),
    { contracts: ['sessions'], concurrent: true },
  );
  for (const testCase of cases) it(testCase.name, () => testCase.run());
});
