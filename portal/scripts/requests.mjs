#!/usr/bin/env node
// Read and answer portal requests from the terminal.
//
//   npm run requests -- list [--all]              open requests (or every request)
//   npm run requests -- show 12                   one request and its conversation
//   npm run requests -- reply 12 "Done, have a look"
//   npm run requests -- status 12 done            new | in_progress | done
//   npm run requests -- time 12 15 "Menu prices"  log care minutes
//
// Add --local to use the local dev database instead of the live one.
// Replies and status changes email the client: the portal's cron sends them within five minutes.

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const wrangler = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

const args = process.argv.slice(2);
const local = args.includes('--local');
const all = args.includes('--all');
const [cmd, ...rest] = args.filter((a) => !a.startsWith('--'));
const PORTAL = local ? 'http://localhost:8788' : 'https://portal.simonrichardson.dev';
const STATUS = { new: 'New', in_progress: 'In progress', done: 'Done' };

// ── SQL helpers ────────────────────────────────────────
const q = (s) => (s == null ? 'NULL' : `'${String(s).replace(/'/g, "''")}'`);
function id(s) {
  if (!/^\d{1,9}$/.test(s ?? '')) fail('Give a request number, like 12.');
  return Number(s);
}
function sql(command) {
  const r = spawnSync(process.execPath, [wrangler, 'd1', 'execute', 'portal', local ? '--local' : '--remote', '--json', '--command', command], {
    cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
  });
  if (r.status !== 0) fail((r.stderr || r.stdout || 'wrangler failed').trim());
  const out = JSON.parse(r.stdout);
  return out.flatMap((x) => x.results ?? []);
}
function fail(msg) { console.error(msg); process.exit(1); }

// ── Formatting ─────────────────────────────────────────
const when = (ms) => new Date(ms).toLocaleString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const ref = (n) => String(n).padStart(3, '0');
const pad = (s, n) => String(s).slice(0, n).padEnd(n);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function mailSql(to, subject, lines, url) {
  const text = [...lines, '', `Open the request: ${url}`, '', 'Simon Richardson', 'simonrichardson.dev'].join('\n');
  const html = `<div style="font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif;font-size:16px;line-height:1.55;color:#0c0c0b;max-width:560px">
${lines.map((l) => `<p style="margin:0 0 14px">${esc(l).replace(/\n/g, '<br>')}</p>`).join('\n')}
<p style="margin:24px 0"><a href="${esc(url)}" style="display:inline-block;padding:12px 20px;background:#1b4332;color:#ffffff;text-decoration:none;font-weight:600">Open the request</a></p>
<p style="margin:28px 0 0;color:#6b6a65;font-size:14px">Simon Richardson<br>simonrichardson.dev</p>
</div>`;
  return `INSERT INTO outbox (to_email, subject, text, html, created_at) VALUES (${q(to)}, ${q(subject)}, ${q(text)}, ${q(html)}, ${Date.now()});`;
}
function notifySql(requestId, clientId, subject, lines) {
  return sql(`SELECT email FROM users WHERE client_id = ${clientId}`)
    .map((u) => mailSql(u.email, subject, lines, `${PORTAL}/requests/${requestId}`)).join('\n');
}
function load(n) {
  const r = sql(`SELECT r.*, c.business FROM requests r JOIN clients c ON c.id = r.client_id WHERE r.id = ${n}`)[0];
  if (!r) fail(`No request ${ref(n)}.`);
  return r;
}

// ── Commands ───────────────────────────────────────────
switch (cmd) {
  case 'list': {
    const rows = sql(`SELECT r.id, r.title, r.status, r.urgency, r.updated_at, c.business
      FROM requests r JOIN clients c ON c.id = r.client_id ${all ? '' : "WHERE r.status != 'done'"}
      ORDER BY r.urgency = 'urgent' AND r.status != 'done' DESC, r.updated_at DESC LIMIT 100`);
    if (!rows.length) { console.log(all ? 'No requests yet.' : 'Nothing open. Nice.'); break; }
    for (const r of rows) {
      console.log(`${ref(r.id)}  ${pad(STATUS[r.status], 11)}  ${pad(r.business, 22)}  ${r.urgency === 'urgent' ? 'URGENT ' : ''}${r.title}  (${when(r.updated_at)})`);
    }
    break;
  }
  case 'show': {
    const n = id(rest[0]);
    const r = load(n);
    const msgs = sql(`SELECT m.id, m.body, m.created_at, u.name, u.is_admin,
        (SELECT GROUP_CONCAT(a.filename || ' -> ${PORTAL}/files/' || a.id, char(10)) FROM attachments a WHERE a.message_id = m.id) AS files
      FROM messages m LEFT JOIN users u ON u.id = m.author_id WHERE m.request_id = ${n} ORDER BY m.created_at, m.id`);
    const mins = sql(`SELECT COALESCE(SUM(minutes), 0) AS n FROM time_entries WHERE request_id = ${n}`)[0].n;
    console.log(`\n${ref(r.id)}  ${r.title}`);
    console.log(`${r.business} · ${STATUS[r.status]} · ${r.urgency}${r.page ? ` · page: ${r.page}` : ''} · ${mins} mins logged`);
    console.log(`${PORTAL}/requests/${r.id}\n`);
    for (const m of msgs) {
      console.log(`── ${m.is_admin ? 'Simon' : m.name ?? 'Client'}, ${when(m.created_at)}`);
      console.log(m.body);
      if (m.files) console.log(`\nFiles:\n${m.files}`);
      console.log();
    }
    break;
  }
  case 'reply': {
    const n = id(rest[0]);
    const body = rest.slice(1).join(' ').trim();
    if (!body) fail('Write the reply after the number, in quotes.');
    const r = load(n);
    const admin = sql('SELECT id FROM users WHERE is_admin = 1 LIMIT 1')[0];
    if (!admin) fail('Sign in to the portal once first, so your admin account exists.');
    const now = Date.now();
    sql(`INSERT INTO messages (request_id, author_id, body, created_at) VALUES (${n}, ${admin.id}, ${q(body)}, ${now});
      UPDATE requests SET updated_at = ${now} WHERE id = ${n};
      ${notifySql(n, r.client_id, `Simon replied: ${r.title}`, ['Simon replied to your request.', body])}`);
    console.log(`Replied to ${ref(n)}. ${r.business} will get an email.`);
    break;
  }
  case 'status': {
    const n = id(rest[0]);
    const s = rest[1];
    if (!STATUS[s]) fail('Status is one of: new, in_progress, done.');
    const r = load(n);
    if (r.status === s) { console.log(`${ref(n)} is already ${STATUS[s]}.`); break; }
    const done = s === 'done';
    sql(`UPDATE requests SET status = ${q(s)}, updated_at = ${Date.now()} WHERE id = ${n};
      ${s === 'new' ? '' : notifySql(n, r.client_id, `${done ? 'Done' : 'On it'}: ${r.title}`,
        [done ? "Your change is done and live. Have a look, and reply if anything isn't quite right." : "I'm working on your request now."])}`);
    console.log(`${ref(n)} is now ${STATUS[s]}.`);
    break;
  }
  case 'time': {
    const n = id(rest[0]);
    const mins = Number(rest[1]);
    if (!Number.isInteger(mins) || mins < 1 || mins > 600) fail('Minutes is a whole number from 1 to 600.');
    load(n);
    sql(`INSERT INTO time_entries (request_id, minutes, note, logged_at) VALUES (${n}, ${mins}, ${q(rest.slice(2).join(' ') || null)}, ${Date.now()})`);
    console.log(`Logged ${mins} mins on ${ref(n)}.`);
    break;
  }
  default:
    console.log(`Usage:
  npm run requests -- list [--all]
  npm run requests -- show 12
  npm run requests -- reply 12 "Your message"
  npm run requests -- status 12 new|in_progress|done
  npm run requests -- time 12 15 "What you did"
Add --local to use the local dev database.`);
}
