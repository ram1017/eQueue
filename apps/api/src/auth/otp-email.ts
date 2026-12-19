/**
 * The sign-in code email. Plain text plus a small HTML version with inline styles only (most email apps drop
 * <style> blocks). `code` is always 6 digits and `minutes` a number, so nothing here needs HTML escaping.
 */
export interface OtpEmail {
  subject: string;
  text: string;
  html: string;
}

export function otpEmail(code: string, minutes: number): OtpEmail {
  const notice = `It works for ${minutes} minutes. If you did not ask for it, ignore this email: nobody can sign in without the code.`;
  return {
    // The code first, so it shows in the phone's notification without opening the email.
    subject: `${code} is your eQueue code`,
    text: `Your eQueue sign-in code is ${code}.\n\n${notice}`,
    html: `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f4f5f0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#14160f">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;margin:0 auto;background:#ffffff;border-radius:16px">
      <tr><td style="padding:32px">
        <p style="margin:0 0 8px;font-size:14px;color:#5b6052">eQueue</p>
        <h1 style="margin:0 0 16px;font-size:22px">Your sign-in code</h1>
        <p style="margin:0 0 24px;font-size:36px;font-weight:700;letter-spacing:8px;font-family:ui-monospace,Menlo,monospace">${code}</p>
        <p style="margin:0;font-size:14px;line-height:1.5;color:#5b6052">${notice}</p>
      </td></tr>
    </table>
  </body>
</html>`,
  };
}
