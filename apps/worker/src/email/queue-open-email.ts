import type { AlertEmail } from './alert-email.sender.js';

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

/** "The queue you asked about is open", with a link straight to the event page. */
export function queueOpenEmail(to: string, event: { name: string; place: string; code: string }, webUrl: string): AlertEmail {
  const link = `${webUrl.replace(/\/$/, '')}/e/${event.code}`;
  const subject = `The queue for ${event.name} is open`;
  const text = [
    `The queue for ${event.name} (${event.place}) is open now.`,
    `Join from here: ${link}`,
    'You asked to be told when it opens. Places go in the order people join.',
  ].join('\n\n');
  const html = `<p>The queue for <strong>${escapeHtml(event.name)}</strong> (${escapeHtml(event.place)}) is open now.</p>
<p><a href="${escapeHtml(link)}">Join the queue</a></p>
<p style="color:#666">You asked to be told when it opens. Places go in the order people join.</p>`;
  return { to, subject, text, html };
}
