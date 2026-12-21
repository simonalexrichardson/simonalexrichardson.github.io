// Every email is written to the outbox first, then sent. Anything that fails is
// retried by the cron every five minutes, so nothing is ever lost.

import { esc } from './html';

/** heading: the big line at the top. quote: someone's own words, set apart in a box. */
type Mail = {
  to: string; subject: string; heading?: string; lines: string[];
  quote?: { who?: string; text: string }; button?: { label: string; url: string };
};

export async function queue(env: Env, mails: Mail[]): Promise<number[]> {
  if (!mails.length) return [];
  const now = Date.now();
  const results = await env.DB.batch(
    mails.map((m) =>
      env.DB.prepare(
        'INSERT INTO outbox (to_email, subject, text, html, created_at) VALUES (?1, ?2, ?3, ?4, ?5) RETURNING id',
      ).bind(m.to, m.subject, toText(m), toHtml(m), now),
    ),
  );
  return results.map((r) => (r.results[0] as { id: number }).id);
}

/** Sends the given outbox rows, or every unsent one when no ids are given. */
export async function flush(env: Env, ids?: number[]): Promise<void> {
  const rows = ids?.length
    ? await env.DB.prepare(
        `SELECT * FROM outbox WHERE sent_at IS NULL AND id IN (${ids.map(() => '?').join(',')})`,
      ).bind(...ids).all<OutboxRow>()
    : await env.DB.prepare(
        'SELECT * FROM outbox WHERE sent_at IS NULL AND attempts < 5 ORDER BY id LIMIT 25',
      ).all<OutboxRow>();

  for (const row of rows.results) {
    try {
      await env.EMAIL.send({
        to: row.to_email,
        from: { email: env.FROM_EMAIL, name: 'Simon Richardson' },
        replyTo: { email: env.REPLY_TO, name: 'Simon Richardson' },
        subject: row.subject,
        text: row.text,
        html: row.html,
      });
      await env.DB.prepare('UPDATE outbox SET sent_at = ?2, attempts = attempts + 1, last_error = NULL WHERE id = ?1')
        .bind(row.id, Date.now()).run();
    } catch (err) {
      console.error('Email failed', row.id, err);
      await env.DB.prepare('UPDATE outbox SET attempts = attempts + 1, last_error = ?2 WHERE id = ?1')
        .bind(row.id, String(err).slice(0, 500)).run();
    }
  }
}

type OutboxRow = { id: number; to_email: string; subject: string; text: string; html: string };

function toText(m: Mail): string {
  const quote = m.quote ? [m.quote.who ? `${m.quote.who}:` : '', ...m.quote.text.split('\n').map((l) => `> ${l}`)] : [];
  return [m.heading ?? '', ...m.lines, '', ...quote, '', m.button ? `${m.button.label}: ${m.button.url}` : '', '', 'Simon Richardson', 'simonrichardson.dev']
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Email clients ignore stylesheets and most modern CSS, so this is tables and inline styles.
// Colours match the site: deep green, gold, warm cream. No images, so nothing is blocked.
const GREEN = '#1b4332', GOLD = '#d4b062', CREAM = '#f5efe2', PAPER = '#fffdf8', INK = '#13201a', SOFT = '#4d6156';
const SANS = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const SERIF = "Georgia,'Times New Roman',serif";

export function toHtml(m: Mail): string {
  const p = (s: string) => `<p style="margin:0 0 16px;font:16px/1.6 ${SANS};color:${INK}">${esc(s).replace(/\n/g, '<br>')}</p>`;
  const heading = m.heading
    ? `<h1 style="margin:0 0 18px;font:normal 26px/1.25 ${SERIF};color:${GREEN};letter-spacing:-0.01em">${esc(m.heading)}</h1>`
    : '';
  const quote = m.quote
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 8px"><tr><td style="background:${CREAM};border-left:3px solid ${GOLD};padding:16px 18px">
${m.quote.who ? `<p style="margin:0 0 6px;font:600 12px/1.4 ${SANS};letter-spacing:0.08em;text-transform:uppercase;color:${GREEN}">${esc(m.quote.who)}</p>` : ''}
<p style="margin:0;font:16px/1.6 ${SANS};color:${INK}">${esc(m.quote.text).replace(/\n/g, '<br>')}</p>
</td></tr></table>`
    : '';
  const button = m.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 4px"><tr><td style="background:${GREEN};border-bottom:3px solid ${GOLD}">
<a href="${esc(m.button.url)}" style="display:inline-block;padding:14px 24px;font:600 16px/1 ${SANS};color:#ffffff;text-decoration:none">${esc(m.button.label)} &rarr;</a>
</td></tr></table>`
    : '';
  const preheader = esc(m.quote?.text ?? m.lines[0] ?? '').slice(0, 140);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(m.subject)}</title></head>
<body style="margin:0;padding:0;background:${CREAM}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CREAM}"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px">
<tr><td style="background:${GREEN};border-bottom:3px solid ${GOLD};padding:18px 28px">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="width:38px;height:38px;border:1.5px solid ${GOLD};text-align:center;vertical-align:middle;font:bold 15px/38px ${SERIF};color:${GOLD}">SR</td>
    <td style="padding-left:14px;font:600 15px/1.3 ${SANS};color:#ffffff">Simon Richardson<br><span style="font-weight:400;font-size:13px;color:${GOLD}">Client portal</span></td>
  </tr></table>
</td></tr>
<tr><td style="background:${PAPER};padding:32px 28px 30px">
${heading}
${m.lines.map(p).join('\n')}
${quote}
${button}
</td></tr>
<tr><td style="padding:20px 28px 0;font:13px/1.6 ${SANS};color:${SOFT};text-align:center">
Simon Richardson &middot; <a href="https://simonrichardson.dev" style="color:${GREEN};text-decoration:none;font-weight:600">simonrichardson.dev</a><br>
Just reply to this email to get hold of me.
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}
