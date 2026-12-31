import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppSessionSchema } from '@equeue/contracts';
import { eq, inArray, type DbHandle, sessions, users } from '@equeue/db';
import { OTP_MAX_TRIES, OTP_SEND_LIMITS, parseEmail } from '@equeue/domain';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { EmailSender } from '../src/auth/email.sender.js';
import { otpKey } from '../src/auth/otp.service.js';
import { DB_HANDLE } from '../src/database/database.module.js';
import { RedisService } from '../src/redis/redis.service.js';

// Real Postgres and Redis (infra/docker-compose.yml, migrations applied). Run with REDIS_URL on database 15
// (see package.json test:e2e): this file empties that database first.
/** Codes "sent" by email, by stored (lower-case) address. */
const sent = new Map<string, string>();

class CapturingEmail extends EmailSender {
  failNext = false;
  sendOtp(email: string, code: string): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      return Promise.reject(new Error('worker down'));
    }
    sent.set(email, code);
    return Promise.resolve();
  }
}

/** Fresh addresses per test, so tests never share Redis or Postgres state. */
let counter = 0;
const usedEmails: string[] = [];
function newEmail(): string {
  counter += 1;
  const email = `e2e-${Date.now()}-${counter}@example.com`;
  usedEmails.push(email);
  return email;
}
const stored = (typed: string) => parseEmail(typed)!;

describe('auth (e2e)', () => {
  let app: INestApplication<App>;
  let server: App;
  const email = new CapturingEmail();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailSender)
      .useValue(email)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    server = app.getHttpServer();
    await app.get(RedisService).client.flushdb();
  });

  // Every request here comes from 127.0.0.1, so the per-IP limits (20 sends an hour) would trip part-way through the
  // suite. Reset them before each test; the per-address limit has its own test.
  beforeEach(async () => {
    const redis = app.get(RedisService).client;
    const keys = await redis.keys('rl:otp-*:ip:*');
    if (keys.length) await redis.del(...keys);
  });

  afterAll(async () => {
    await app
      .get<DbHandle>(DB_HANDLE)
      .db.delete(users)
      .where(inArray(users.email, ['', ...usedEmails]));
    await app.close();
  });

  const send = (email: string) => request(server).post('/auth/otp/send').send({ email });
  const verify = (email: string, code: string) => request(server).post('/auth/otp/verify').send({ email, code });
  const sentTo = (typed: string) => sent.get(stored(typed));
  const codeFor = (typed: string) => sentTo(typed)!;
  const wrong = (code: string) => (code === '000000' ? '111111' : '000000');
  /** Lets the next send through the 30-second resend gate, as if time had passed. */
  const forgetCode = (typed: string) => app.get(RedisService).client.del(otpKey(stored(typed)));

  async function signIn(address = newEmail()): Promise<{ cookie: string; body: Record<string, unknown> }> {
    await send(address).expect(200);
    const res = await verify(address, codeFor(address)).expect(200);
    const cookie = res.get('Set-Cookie')?.[0]?.split(';')[0];
    if (!cookie) throw new Error('No session cookie');
    return { cookie, body: res.body as Record<string, unknown> };
  }

  describe('POST /auth/otp/send', () => {
    it('emails a code and says when to resend', async () => {
      const address = newEmail();
      await send(address).expect(200).expect({ resendAfterSec: 30, expiresInSec: 300 });
      expect(sentTo(address)).toMatch(/^\d{6}$/);
    });

    it.each(['9876543210', 'asha@example', 'not an email'])('refuses %j with 400 VALIDATION_FAILED', async (contact) => {
      const res = await send(contact).expect(400);
      expect(res.body).toMatchObject({ code: 'VALIDATION_FAILED' });
    });

    it('answers 503 SEND_FAILED when the email is not sent, and allows an immediate retry', async () => {
      const address = newEmail();
      email.failNext = true;
      const res = await send(address).expect(503);
      expect(res.body).toMatchObject({ code: 'SEND_FAILED' });
      await send(address).expect(200);
    });

    it('refuses a resend within 30 seconds', async () => {
      const address = newEmail();
      await send(address).expect(200);
      const res = await send(address).expect(429);
      expect(res.body).toMatchObject({ code: 'RESEND_TOO_SOON' });
      expect(res.body.retryAfterSec).toBeGreaterThan(0);
    });

    it('stops after the hourly limit per address', async () => {
      const address = newEmail();
      for (let i = 0; i < OTP_SEND_LIMITS.perEmail.max; i++) {
        await forgetCode(address);
        await send(address).expect(200);
      }
      await forgetCode(address);
      const res = await send(address).expect(429);
      expect(res.body).toMatchObject({ code: 'RATE_LIMITED' });
    });
  });

  describe('POST /auth/otp/verify', () => {
    it('signs a new user in: session cookie, name still empty', async () => {
      const { cookie, body } = await signIn();
      expect(cookie).toMatch(/^sid=/);
      expect(body).toMatchObject({ name: null, verified: true });
    });

    it('signs in with an email, whatever its letter case', async () => {
      const address = newEmail();
      const first = await signIn(address);
      expect(first.body).toMatchObject({ name: null, verified: true });
      await forgetCode(address);
      const second = await signIn(`  ${address.toUpperCase()} `);
      expect(second.body.id).toBe(first.body.id);
    });

    it("does not accept one address's code for another", async () => {
      const first = newEmail();
      await send(first).expect(200);
      const res = await verify(newEmail(), codeFor(first)).expect(401);
      expect(res.body).toMatchObject({ code: 'OTP_EXPIRED' });
    });

    it('finds the same user on the next sign-in', async () => {
      const address = newEmail();
      const first = await signIn(address);
      await forgetCode(address);
      const second = await signIn(address);
      expect(second.body.id).toBe(first.body.id);
    });

    it('refuses a wrong code and counts down the tries', async () => {
      const address = newEmail();
      await send(address).expect(200);
      const res = await verify(address, wrong(codeFor(address))).expect(401);
      expect(res.body).toMatchObject({ code: 'OTP_INVALID', triesLeft: OTP_MAX_TRIES - 1 });
    });

    it('refuses even the right code after too many wrong ones', async () => {
      const address = newEmail();
      await send(address).expect(200);
      const code = codeFor(address);
      for (let i = 0; i < OTP_MAX_TRIES; i++) await verify(address, wrong(code)).expect(401);
      const res = await verify(address, code).expect(429);
      expect(res.body).toMatchObject({ code: 'OTP_TOO_MANY_TRIES' });
    });

    it('does not accept the same code twice', async () => {
      const address = newEmail();
      await send(address).expect(200);
      const code = codeFor(address);
      await verify(address, code).expect(200);
      const res = await verify(address, code).expect(401);
      expect(res.body).toMatchObject({ code: 'OTP_EXPIRED' });
    });

    it('says expired when no code was sent (or it ran out)', async () => {
      const res = await verify(newEmail(), '123456').expect(401);
      expect(res.body).toMatchObject({ code: 'OTP_EXPIRED' });
    });

    it('refuses a sign-in posted from another site (login CSRF)', async () => {
      const address = newEmail();
      await send(address).expect(200);
      await request(server)
        .post('/auth/otp/verify')
        .set('Origin', 'https://evil.example')
        .send({ email: address, code: codeFor(address) })
        .expect(403);
    });
  });

  describe('session', () => {
    it('GET /me without a session is 401 UNAUTHENTICATED', async () => {
      const res = await request(server).get('/me').expect(401);
      expect(res.body).toMatchObject({ code: 'UNAUTHENTICATED' });
    });

    it('GET /me and PUT /me work with the cookie', async () => {
      const { cookie, body } = await signIn();
      await request(server).get('/me').set('Cookie', cookie).expect(200).expect(body);
      const res = await request(server).put('/me').set('Cookie', cookie).send({ name: '  Asha  ' }).expect(200);
      expect(res.body).toMatchObject({ id: body.id, name: 'Asha' });
    });

    it('PUT /me refuses an empty name', async () => {
      const { cookie } = await signIn();
      const res = await request(server).put('/me').set('Cookie', cookie).send({ name: '   ' }).expect(400);
      expect(res.body).toMatchObject({ code: 'VALIDATION_FAILED' });
    });

    it('logout ends the session', async () => {
      const { cookie } = await signIn();
      await request(server).post('/auth/logout').set('Cookie', cookie).expect(204);
      await request(server).get('/me').set('Cookie', cookie).expect(401);
    });
  });

  describe('phone app: POST /auth/app/verify and the bearer token', () => {
    const appVerify = (email: string, code: string) => request(server).post('/auth/app/verify').send({ email, code });
    const me = (token: string) => request(server).get('/me').set('Authorization', `Bearer ${token}`);

    async function appSignIn(address = newEmail()) {
      await send(address).expect(200);
      const res = await appVerify(address, codeFor(address)).expect(200);
      return { res, ...AppSessionSchema.parse(res.body) };
    }

    it('answers with a token and Me, and sets no cookie', async () => {
      const { res, me: person } = await appSignIn();
      expect(person).toMatchObject({ name: null, verified: true });
      expect(res.get('Set-Cookie')).toBeUndefined();
    });

    it('the token signs in reads and writes', async () => {
      const { token, me: person } = await appSignIn();
      await me(token).expect(200).expect(person);
      const res = await request(server).put('/me').set('Authorization', `Bearer ${token}`).send({ name: 'Asha' }).expect(200);
      expect(res.body).toMatchObject({ id: person.id, name: 'Asha' });
    });

    it('is the same person as on the web', async () => {
      const address = newEmail();
      const web = await signIn(address);
      await forgetCode(address);
      const { me: person } = await appSignIn(address);
      expect(person.id).toBe(web.body.id);
    });

    it('a wrong code gives no token and counts down the tries', async () => {
      const address = newEmail();
      await send(address).expect(200);
      const res = await appVerify(address, wrong(codeFor(address))).expect(401);
      expect(res.body).toMatchObject({ code: 'OTP_INVALID', triesLeft: OTP_MAX_TRIES - 1 });
      expect(res.body).not.toHaveProperty('token');
    });

    it.each(['Bearer', 'Bearer made-up', `Bearer ${'A'.repeat(43)}`, 'Bearer two parts'])(
      'refuses the header %j with 401 UNAUTHENTICATED',
      async (header) => {
        const res = await request(server).get('/me').set('Authorization', header).expect(401);
        expect(res.body).toMatchObject({ code: 'UNAUTHENTICATED' });
      },
    );

    it('refuses a token whose session has run out', async () => {
      const { token, me: person } = await appSignIn();
      const { db } = app.get<DbHandle>(DB_HANDLE);
      await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(sessions.userId, person.id));
      await me(token).expect(401);
    });

    it('logout ends this token at once, and leaves the web signed in', async () => {
      const address = newEmail();
      const { cookie } = await signIn(address);
      await forgetCode(address);
      const { token } = await appSignIn(address);
      await request(server).post('/auth/logout').set('Authorization', `Bearer ${token}`).expect(204);
      await me(token).expect(401);
      await request(server).get('/me').set('Cookie', cookie).expect(200);
    });

    it('never puts a token in the web answer', async () => {
      const { body } = await signIn();
      expect(body).not.toHaveProperty('token');
    });
  });
});
