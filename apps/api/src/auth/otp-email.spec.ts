import { otpEmail } from './otp-email.js';

describe('otpEmail', () => {
  const email = otpEmail('042917', 5);

  it('puts the code first in the subject, so it shows in notifications', () => {
    expect(email.subject).toBe('042917 is your eQueue code');
  });

  it('gives the code and its lifetime in both text and HTML', () => {
    for (const body of [email.text, email.html]) {
      expect(body).toContain('042917');
      expect(body).toContain('5 minutes');
    }
  });
});
