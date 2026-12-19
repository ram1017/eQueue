import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { ConsoleEmailSender, RESEND_EMAILS_URL, ResendEmailSender } from './email.sender.js';

const config = (values: Record<string, string | undefined>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService<Env, true>;

const resendConfig = config({ RESEND_API_KEY: 're_test_key', EMAIL_FROM: 'eQueue <no-reply@equeue.test>' });

describe('ResendEmailSender', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('posts the code email to Resend with the API key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"id":"e-1"}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await new ResendEmailSender(resendConfig).sendOtp('asha@example.com', '123456', 300);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(RESEND_EMAILS_URL);
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ authorization: 'Bearer re_test_key' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    expect(body).toMatchObject({
      from: 'eQueue <no-reply@equeue.test>',
      to: ['asha@example.com'],
      subject: '123456 is your eQueue code',
    });
    expect(body.text).toMatch(/123456[\s\S]*5 minutes/);
    expect(body.html).toMatch(/123456/);
  });

  it('throws with Resend status and error when the email is refused', async () => {
    const refusal = '{"statusCode":403,"name":"validation_error","message":"domain is not verified"}';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(refusal, { status: 403 })));
    await expect(new ResendEmailSender(resendConfig).sendOtp('asha@example.com', '123456', 300)).rejects.toThrow(
      /403.*validation_error/,
    );
  });

  it('refuses to start without an API key', () => {
    expect(() => new ResendEmailSender(config({}))).toThrow(/RESEND_API_KEY/);
  });
});

describe('ConsoleEmailSender', () => {
  it('refuses to start in production', () => {
    expect(() => new ConsoleEmailSender(config({ NODE_ENV: 'production' }))).toThrow(/production/);
  });
});
