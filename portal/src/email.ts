// Every email is written to the outbox first, then sent. Anything that fails is
// retried by the cron every five minutes, so nothing is ever lost.

import { esc } from './html';

type Mail = { to: string; subject: string; lines: string[]; button?: { label: string; url: string } };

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
  return [...m.lines, '', m.button ? `${m.button.label}: ${m.button.url}` : '', '', 'Simon Richardson', 'simonrichardson.dev']
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function toHtml(m: Mail): string {
  const p = (s: string) => `<p style="margin:0 0 14px">${esc(s).replace(/\n/g, '<br>')}</p>`;
  const button = m.button
    ? `<p style="margin:24px 0"><a href="${esc(m.button.url)}" style="display:inline-block;padding:12px 20px;background:#1b4332;color:#ffffff;text-decoration:none;font-weight:600">${esc(m.button.label)}</a></p>`
    : '';
  return `<div style="font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif;font-size:16px;line-height:1.55;color:#0c0c0b;max-width:560px">
${m.lines.map(p).join('\n')}
${button}
<p style="margin:28px 0 0;color:#6b6a65;font-size:14px">Simon Richardson<br>simonrichardson.dev</p>
</div>`;
}
