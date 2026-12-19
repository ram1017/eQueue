import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { inArray, or, type DbHandle, users } from '@equeue/db';
import { OTP_MAX_TRIES, OTP_SEND_LIMITS, parseContact } from '@equeue/domain';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { EmailSender } from '../src/auth/email.sender.js';
import { otpKey } from '../src/auth/otp.service.js';
import { SmsProvider } from '../src/auth/sms.provider.js';
import { DB_HANDLE } from '../src/database/database.module.js';
import { RedisService } from '../src/redis/redis.service.js';

// Real Postgres and Redis (infra/docker-compose.yml, migrations applied). Run with REDIS_URL on database 15
// (see package.json test:e2e): this file empties that database first.
/** Codes "sent" by SMS or email, by stored address (E.164 phone or lower-case email). */
const sent = new Map<string, { channel: 'phone' | 'email'; code: string }>();

class CapturingSms extends SmsProvider {
  sendOtp(phoneE164: string, code: string): Promise<void> {
    sent.set(phoneE164, { channel: 'phone', code });
    return Promise.resolve();
  }
}

class CapturingEmail extends EmailSender {
  failNext = false;
  sendOtp(email: string, code: string): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      return Promise.reject(new Error('worker down'));
    }
    sent.set(email, { channel: 'email', code });
    return Promise.resolve();
  }
}

/** Fresh contacts per test, so tests never share Redis or Postgres state. */
let counter = 0;
const usedPhones: string[] = [];
const usedEmails: string[] = [];
function newPhone(): string {
  counter += 1;
  const digits = `9${String(Date.now()).slice(-6)}${String(counter).padStart(3, '0')}`;
  usedPhones.push(`+91${digits}`);
  return digits;
}
function newEmail(): string {
  counter += 1;
  const email = `e2e-${Date.now()}-${counter}@example.com`;
  usedEmails.push(email);
  return email;
}
const stored = (contact: string) => parseContact(contact)!;

describe('auth (e2e)', () => {
  let app: INestApplication<App>;
  let server: App;
  const email = new CapturingEmail();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SmsProvider)
      .useValue(new CapturingSms())
      .overrideProvider(EmailSender)
      .useValue(email)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    server = app.getHttpServer();
    await app.get(RedisService).client.flushdb();
  });

  // Every request here comes from 127.0.0.1, so the per-IP limits (20 sends an hour) would trip part-way through the
  // suite. Reset them before each test; the per-contact limit has its own test.
  beforeEach(async () => {
    const redis = app.get(RedisService).client;
    const keys = await redis.keys('rl:otp-*:ip:*');
    if (keys.length) await redis.del(...keys);
  });

  afterAll(async () => {
    await app
      .get<DbHandle>(DB_HANDLE)
      .db.delete(users)
      .where(or(inArray(users.phone, ['', ...usedPhones]), inArray(users.email, ['', ...usedEmails])));
    await app.close();
  });

  const send = (contact: string) => request(server).post('/auth/otp/send').send({ contact });
  const verify = (contact: string, code: string) => request(server).post('/auth/otp/verify').send({ contact, code });
  const sentTo = (contact: string) => sent.get(stored(contact).address);
  const codeFor = (contact: string) => sentTo(contact)!.code;
  const wrong = (code: string) => (code === '000000' ? '111111' : '000000');
  /** Lets the next send through the 30-second resend gate, as if time had passed. */
  const forgetCode = (contact: string) => app.get(RedisService).client.del(otpKey(stored(contact)));

  async function signIn(contact = newPhone()): Promise<{ cookie: string; body: Record<string, unknown> }> {
    await send(contact).expect(200);
    const res = await verify(contact, codeFor(contact)).expect(200);
    const cookie = res.get('Set-Cookie')?.[0]?.split(';')[0];
    if (!cookie) throw new Error('No session cookie');
    return { cookie, body: res.body as Record<string, unknown> };
  }

  describe('POST /auth/otp/send', () => {
    it('sends a code by SMS to a phone and says when to resend', async () => {
      const phone = newPhone();
      await send(phone).expect(200).expect({ channel: 'phone', resendAfterSec: 30, expiresInSec: 300 });
      expect(sentTo(phone)).toEqual({ channel: 'phone', code: expect.stringMatching(/^\d{6}$/) });
    });

    it('sends a code by email to an email address', async () => {
      const address = newEmail();
      await send(address).expect(200).expect({ channel: 'email', resendAfterSec: 30, expiresInSec: 300 });
      expect(sentTo(address)).toEqual({ channel: 'email', code: expect.stringMatching(/^\d{6}$/) });
    });

    it.each(['12345', 'asha@example', 'not a contact'])('refuses %j with 400 VALIDATION_FAILED', async (contact) => {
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
      const phone = newPhone();
      await send(phone).expect(200);
      const res = await send(phone).expect(429);
      expect(res.body).toMatchObject({ code: 'RESEND_TOO_SOON' });
      expect(res.body.retryAfterSec).toBeGreaterThan(0);
    });

    it('stops after the hourly limit per contact', async () => {
      const phone = newPhone();
      for (let i = 0; i < OTP_SEND_LIMITS.perContact.max; i++) {
        await forgetCode(phone);
        await send(phone).expect(200);
      }
      await forgetCode(phone);
      const res = await send(phone).expect(429);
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

    it('keeps a phone and an email as separate accounts', async () => {
      const byPhone = await signIn(newPhone());
      const byEmail = await signIn(newEmail());
      expect(byEmail.body.id).not.toBe(byPhone.body.id);
    });

    it('does not accept a phone code for an email', async () => {
      const phone = newPhone();
      await send(phone).expect(200);
      const res = await verify(newEmail(), codeFor(phone)).expect(401);
      expect(res.body).toMatchObject({ code: 'OTP_EXPIRED' });
    });

    it('finds the same user on the next sign-in', async () => {
      const phone = newPhone();
      const first = await signIn(phone);
      await forgetCode(phone);
      const second = await signIn(phone);
      expect(second.body.id).toBe(first.body.id);
    });

    it('refuses a wrong code and counts down the tries', async () => {
      const phone = newPhone();
      await send(phone).expect(200);
      const res = await verify(phone, wrong(codeFor(phone))).expect(401);
      expect(res.body).toMatchObject({ code: 'OTP_INVALID', triesLeft: OTP_MAX_TRIES - 1 });
    });

    it('refuses even the right code after too many wrong ones', async () => {
      const phone = newPhone();
      await send(phone).expect(200);
      const code = codeFor(phone);
      for (let i = 0; i < OTP_MAX_TRIES; i++) await verify(phone, wrong(code)).expect(401);
      const res = await verify(phone, code).expect(429);
      expect(res.body).toMatchObject({ code: 'OTP_TOO_MANY_TRIES' });
    });

    it('does not accept the same code twice', async () => {
      const phone = newPhone();
      await send(phone).expect(200);
      const code = codeFor(phone);
      await verify(phone, code).expect(200);
      const res = await verify(phone, code).expect(401);
      expect(res.body).toMatchObject({ code: 'OTP_EXPIRED' });
    });

    it('says expired when no code was sent (or it ran out)', async () => {
      const res = await verify(newPhone(), '123456').expect(401);
      expect(res.body).toMatchObject({ code: 'OTP_EXPIRED' });
    });

    it('refuses a sign-in posted from another site (login CSRF)', async () => {
      const phone = newPhone();
      await send(phone).expect(200);
      await request(server)
        .post('/auth/otp/verify')
        .set('Origin', 'https://evil.example')
        .send({ contact: phone, code: codeFor(phone) })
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
});
