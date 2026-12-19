import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { inArray, type DbHandle, users } from '@equeue/db';
import { OTP_MAX_TRIES, OTP_SEND_LIMITS, toE164 } from '@equeue/domain';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { SmsProvider } from '../src/auth/sms.provider.js';
import { DB_HANDLE } from '../src/database/database.module.js';
import { RedisService } from '../src/redis/redis.service.js';

// Real Postgres and Redis (infra/docker-compose.yml, migrations applied). Run with REDIS_URL on database 15
// (see package.json test:e2e): this file empties that database first.
class CapturingSms extends SmsProvider {
  readonly codes = new Map<string, string>();
  sendOtp(phoneE164: string, code: string): Promise<void> {
    this.codes.set(phoneE164, code);
    return Promise.resolve();
  }
}

/** A fresh, valid number per test, so tests never share Redis or Postgres state. */
let counter = 0;
const usedPhones: string[] = [];
function newPhone(): string {
  counter += 1;
  const digits = `9${String(Date.now()).slice(-6)}${String(counter).padStart(3, '0')}`;
  usedPhones.push(toE164(digits)!);
  return digits;
}

describe('auth (e2e)', () => {
  let app: INestApplication<App>;
  let server: App;
  const sms = new CapturingSms();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SmsProvider)
      .useValue(sms)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    server = app.getHttpServer();
    await app.get(RedisService).client.flushdb();
  });

  afterAll(async () => {
    if (usedPhones.length) await app.get<DbHandle>(DB_HANDLE).db.delete(users).where(inArray(users.phone, usedPhones));
    await app.close();
  });

  const send = (phone: string) => request(server).post('/auth/otp/send').send({ phone });
  const verify = (phone: string, code: string) => request(server).post('/auth/otp/verify').send({ phone, code });
  const codeFor = (phone: string) => sms.codes.get(toE164(phone)!)!;
  const wrong = (code: string) => (code === '000000' ? '111111' : '000000');
  /** Lets the next send through the 30-second resend gate, as if time had passed. */
  const forgetCode = (phone: string) => app.get(RedisService).client.del(`otp:${toE164(phone)}`);

  async function signIn(phone = newPhone()): Promise<{ cookie: string; body: Record<string, unknown> }> {
    await send(phone).expect(200);
    const res = await verify(phone, codeFor(phone)).expect(200);
    const cookie = res.get('Set-Cookie')?.[0]?.split(';')[0];
    if (!cookie) throw new Error('No session cookie');
    return { cookie, body: res.body as Record<string, unknown> };
  }

  describe('POST /auth/otp/send', () => {
    it('sends a code and says when to resend', async () => {
      const phone = newPhone();
      await send(phone).expect(200).expect({ resendAfterSec: 30, expiresInSec: 300 });
      expect(codeFor(phone)).toMatch(/^\d{6}$/);
    });

    it('refuses an invalid phone with 400 VALIDATION_FAILED', async () => {
      const res = await send('12345').expect(400);
      expect(res.body).toMatchObject({ code: 'VALIDATION_FAILED' });
    });

    it('refuses a resend within 30 seconds', async () => {
      const phone = newPhone();
      await send(phone).expect(200);
      const res = await send(phone).expect(429);
      expect(res.body).toMatchObject({ code: 'RESEND_TOO_SOON' });
      expect(res.body.retryAfterSec).toBeGreaterThan(0);
    });

    it('stops after the hourly limit per phone', async () => {
      const phone = newPhone();
      for (let i = 0; i < OTP_SEND_LIMITS.perPhone.max; i++) {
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
      expect(body).toMatchObject({ name: null, phoneVerified: true });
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
        .send({ phone, code: codeFor(phone) })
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
