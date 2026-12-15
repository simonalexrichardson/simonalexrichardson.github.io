// Every page of the portal. Same type, colours and square corners as simonrichardson.dev.

import { html, type Html, type Value } from './html';
import type { User } from './auth';
import { day, formatBytes, monthName, when } from './util';

export type Status = 'new' | 'in_progress' | 'done';
export type Urgency = 'low' | 'normal' | 'urgent';

export type RequestRow = {
  id: number; client_id: number; title: string; page: string | null; urgency: Urgency; status: Status;
  created_at: number; updated_at: number; business?: string; messages?: number;
};
export type MessageRow = { id: number; body: string; created_at: number; author_name: string | null; author_admin: number | null };
export type AttachmentRow = { id: number; message_id: number; filename: string; content_type: string; size: number };
export type TimeRow = { id: number; minutes: number; note: string | null; logged_at: number };
export type ClientRow = {
  id: number; business: string; website: string | null; care_minutes: number;
  used: number; open: number; people: string | null;
};
export type PersonRow = { id: number; name: string; email: string; last_seen: number | null };

const STATUS_LABEL: Record<Status, string> = { new: 'New', in_progress: 'In progress', done: 'Done' };
const URGENCY_LABEL: Record<Urgency, string> = { low: 'Whenever', normal: 'This week', urgent: 'Urgent' };

// ── Layout ──────────────────────────────────────────────────────────

export function page(opts: { title: string; user?: User | null; body: Html; narrow?: boolean; flash?: string }): Html {
  const { title, user, body, narrow, flash } = opts;
  const nav = user
    ? user.is_admin
      ? html`<a href="/admin">Requests</a><a href="/admin/clients">Clients</a>`
      : html`<a href="/">Your requests</a><a href="/requests/new">Ask for a change</a>`
    : '';
  return html`<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${title} · Client portal · Simon Richardson</title>
<link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/inter-tight-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/jetbrains-mono-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/portal.css">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#1b4332">
</head>
<body>
<header class="bar">
  <div class="wrap bar__inner">
    <a class="brand" href="/">Simon Richardson<span class="mono">Client portal</span></a>
    ${user ? html`<nav class="bar__nav" aria-label="Portal">${nav}
      <form method="post" action="/logout"><button class="linkish" type="submit">Sign out</button></form></nav>` : ''}
  </div>
</header>
<main class="${narrow ? 'wrap wrap--narrow' : 'wrap'}">
${flash ? html`<p class="flash" role="status">${flash}</p>` : ''}
${body}
</main>
<footer class="foot"><div class="wrap foot__inner mono">
  <span>Simon Richardson</span><a href="https://simonrichardson.dev">simonrichardson.dev</a>
</div></footer>
</body>
</html>`;
}

const head = (label: string, title: Value, sub?: Value) => html`
<div class="head">
  <p class="mono head__label">${label}</p>
  <h1>${title}</h1>
  ${sub ? html`<p class="head__sub">${sub}</p>` : ''}
</div>`;

export const badge = (s: Status) => html`<span class="badge badge--${s}">${STATUS_LABEL[s]}</span>`;

// ── Sign in ─────────────────────────────────────────────────────────

export const loginPage = (error?: string) => page({
  title: 'Sign in', narrow: true,
  body: html`
${head('Client portal', 'Sign in', "Enter the email address you use with me and I'll send you a link to sign in. No password needed.")}
<form class="card" method="post" action="/login">
  ${error ? html`<p class="error" role="alert">${error}</p>` : ''}
  <label for="email">Email</label>
  <input id="email" name="email" type="email" autocomplete="email" required autofocus>
  <button class="btn" type="submit">Email me a link <span aria-hidden="true">&rarr;</span></button>
</form>
<p class="note">Not a client yet? <a href="https://simonrichardson.dev/#review">Get a free website review</a>.</p>`,
});

export const checkEmailPage = (devLink?: string) => page({
  title: 'Check your email', narrow: true,
  body: html`
${head('Client portal', 'Check your email', "If that address has an account, a sign-in link is on its way. It works once, for 20 minutes.")}
${devLink ? html`<div class="card card--dev"><p class="mono">Local testing only: the email isn't sent, so here's the link.</p><a class="btn" href="${devLink}">Open sign-in link</a></div>` : ''}
<p class="note"><a href="/login">Try a different address</a></p>`,
});

export const confirmPage = (token: string) => page({
  title: 'Sign in', narrow: true,
  body: html`
${head('Client portal', 'One click to sign in')}
<form class="card card--center" method="post" action="/auth">
  <input type="hidden" name="token" value="${token}">
  <button class="btn" type="submit">Sign in <span aria-hidden="true">&rarr;</span></button>
</form>`,
});

export const expiredPage = () => page({
  title: 'Link expired', narrow: true,
  body: html`
${head('Client portal', 'That link has expired', 'Sign-in links work once, for 20 minutes. Ask for a fresh one and it will be with you in a moment.')}
<p class="center"><a class="btn" href="/login">Get a new link</a></p>`,
});

// ── Client dashboard ────────────────────────────────────────────────

export function carePanel(used: number, allowance: number): Html {
  const pct = Math.min(100, Math.round((used / Math.max(allowance, 1)) * 100));
  const over = used > allowance;
  return html`
<section class="care" aria-label="Care time this month">
  <div class="care__top">
    <p class="mono">Care time in ${monthName()}</p>
    <p class="care__nums"><b>${used}</b> of ${allowance} minutes used</p>
  </div>
  <svg class="meter${over ? ' meter--over' : ''}" viewBox="0 0 100 4" preserveAspectRatio="none" role="img" aria-label="${used} of ${allowance} minutes used"><rect class="meter__track" width="100" height="4"/><rect class="meter__fill" width="${pct}" height="4"/></svg>
  <p class="care__note">${over
    ? "You've gone over this month. Anything extra is quoted before I start, never a surprise."
    : 'Resets on the 1st. Small changes come out of this; anything bigger gets a quote first.'}</p>
</section>`;
}

function requestTable(rows: RequestRow[], opts: { showClient?: boolean } = {}): Html {
  if (!rows.length) return html`<p class="empty">Nothing here yet.</p>`;
  return html`
<table class="table${opts.showClient ? ' table--client' : ''}">
  <thead><tr><th class="num">#</th>${opts.showClient ? html`<th>Client</th>` : ''}<th>Request</th><th>Status</th><th class="right">Updated</th></tr></thead>
  <tbody>${rows.map((r) => html`
    <tr>
      <td class="num mono">${String(r.id).padStart(3, '0')}</td>
      ${opts.showClient ? html`<td data-label="Client">${r.business}</td>` : ''}
      <td data-label="Request"><a href="/requests/${r.id}">${r.title}</a>${r.urgency === 'urgent' ? html` <span class="mono urgent">Urgent</span>` : ''}</td>
      <td data-label="Status">${badge(r.status)}</td>
      <td class="right mono" data-label="Updated">${day(r.updated_at)}</td>
    </tr>`)}
  </tbody>
</table>`;
}

export const dashboardPage = (user: User, rows: RequestRow[], used: number, allowance: number, flash?: string) => page({
  title: 'Your requests', user, flash,
  body: html`
${head(user.business ?? 'Your website', html`Hi ${user.name.split(' ')[0]}. <span class="dim">What needs changing?</span>`)}
<p class="center"><a class="btn" href="/requests/new">Ask for a change <span aria-hidden="true">&rarr;</span></a></p>
${carePanel(used, allowance)}
<h2 class="h2">Your requests</h2>
${requestTable(rows)}`,
});

export const newRequestPage = (user: User, error?: string, values: Record<string, string> = {}) => page({
  title: 'Ask for a change', user, narrow: true,
  body: html`
${head(user.business ?? 'Your website', 'Ask for a change', "Tell me what you'd like, in your own words. I'll reply the same day.")}
<form class="card" method="post" action="/requests" enctype="multipart/form-data">
  ${error ? html`<p class="error" role="alert">${error}</p>` : ''}
  <label for="title">What needs changing?</label>
  <input id="title" name="title" maxlength="120" required value="${values.title ?? ''}" placeholder="New prices for 2027">
  <label for="page">Which page? <span class="optional">(optional)</span></label>
  <input id="page" name="page" maxlength="200" value="${values.page ?? ''}" placeholder="The prices page, or paste the link">
  <label for="body">The details</label>
  <textarea id="body" name="body" rows="7" maxlength="5000" required>${values.body ?? ''}</textarea>
  <fieldset class="choice">
    <legend>How soon?</legend>
    ${(['low', 'normal', 'urgent'] as Urgency[]).map((u) => html`
      <label class="choice__opt"><input type="radio" name="urgency" value="${u}"${(values.urgency ?? 'normal') === u ? html` checked` : ''}><span>${URGENCY_LABEL[u]}</span></label>`)}
  </fieldset>
  <label for="files">Photos or files <span class="optional">(optional, up to 5)</span></label>
  <input id="files" name="files" type="file" multiple accept="image/*,.pdf,.doc,.docx,.txt">
  <p class="hint">Screenshots help. Images, PDFs or documents up to 10 MB each.</p>
  <button class="btn" type="submit">Send request <span aria-hidden="true">&rarr;</span></button>
</form>`,
});

// ── A request and its conversation ──────────────────────────────────

export function requestPage(opts: {
  user: User; req: RequestRow; business: string; messages: MessageRow[]; attachments: AttachmentRow[];
  time: TimeRow[]; flash?: string; error?: string;
}): Html {
  const { user, req, business, messages, attachments, time, flash, error } = opts;
  const admin = !!user.is_admin;
  const totalMinutes = time.reduce((n, t) => n + t.minutes, 0);
  const filesFor = (id: number) => attachments.filter((a) => a.message_id === id);
  const back = admin ? '/admin' : '/';

  return page({
    title: req.title, user, flash,
    body: html`
<p class="back"><a href="${back}"><span aria-hidden="true">&larr;</span> All requests</a></p>
${head(`${admin ? `${business} · ` : ''}Request ${String(req.id).padStart(3, '0')}`, req.title)}
<dl class="facts">
  <div><dt class="mono">Status</dt><dd>${badge(req.status)}</dd></div>
  <div><dt class="mono">How soon</dt><dd>${URGENCY_LABEL[req.urgency]}</dd></div>
  <div><dt class="mono">Page</dt><dd>${req.page || 'Not given'}</dd></div>
  <div><dt class="mono">Asked</dt><dd>${day(req.created_at)}</dd></div>
</dl>

<div class="${admin ? 'split' : ''}">
  <div>
    <ol class="thread" role="list">
      ${messages.map((m) => html`
      <li class="msg${m.author_admin ? ' msg--simon' : ''}">
        <p class="msg__meta mono"><span>${m.author_admin ? 'Simon' : m.author_name ?? 'Client'}</span><span>${when(m.created_at)}</span></p>
        <p class="msg__body">${m.body}</p>
        ${filesFor(m.id).length ? html`<ul class="files" role="list">${filesFor(m.id).map((a) => html`
          <li>${a.content_type.startsWith('image/')
            ? html`<a href="/files/${a.id}" target="_blank" rel="noopener"><img src="/files/${a.id}" alt="${a.filename}" loading="lazy"></a>`
            : ''}<a href="/files/${a.id}" target="_blank" rel="noopener">${a.filename}</a> <span class="mono">${formatBytes(a.size)}</span></li>`)}
        </ul>` : ''}
      </li>`)}
    </ol>

    <form class="card" method="post" action="/requests/${req.id}/messages" enctype="multipart/form-data">
      ${error ? html`<p class="error" role="alert">${error}</p>` : ''}
      <label for="reply">${admin ? 'Reply' : 'Add a message'}</label>
      <textarea id="reply" name="body" rows="4" maxlength="5000" required></textarea>
      <label for="files">Photos or files <span class="optional">(optional)</span></label>
      <input id="files" name="files" type="file" multiple accept="image/*,.pdf,.doc,.docx,.txt">
      <button class="btn" type="submit">Send <span aria-hidden="true">&rarr;</span></button>
    </form>
  </div>

  ${admin ? html`
  <aside class="side">
    <form class="card" method="post" action="/requests/${req.id}/status">
      <label for="status">Status</label>
      <select id="status" name="status">
        ${(['new', 'in_progress', 'done'] as Status[]).map((s) => html`<option value="${s}"${s === req.status ? html` selected` : ''}>${STATUS_LABEL[s]}</option>`)}
      </select>
      <button class="btn btn--ghost" type="submit">Update status</button>
    </form>
    <form class="card" method="post" action="/requests/${req.id}/time">
      <label for="minutes">Log care time</label>
      <div class="row"><input id="minutes" name="minutes" type="number" min="1" max="600" required inputmode="numeric"><span class="mono">mins</span></div>
      <label for="note">Note <span class="optional">(optional)</span></label>
      <input id="note" name="note" maxlength="200">
      <button class="btn btn--ghost" type="submit">Log time</button>
      <ul class="time" role="list">
        ${time.map((t) => html`<li><span class="mono">${day(t.logged_at)}</span><span>${t.note || 'Work'}</span><b>${t.minutes}m</b></li>`)}
        <li class="time__total"><span class="mono">Total</span><span></span><b>${totalMinutes}m</b></li>
      </ul>
    </form>
  </aside>` : ''}
</div>`,
  });
}

// ── Admin ───────────────────────────────────────────────────────────

export const adminRequestsPage = (user: User, rows: RequestRow[], view: string, counts: Record<string, number>, flash?: string) => page({
  title: 'Requests', user, flash,
  body: html`
${head('Admin', 'Requests')}
<nav class="tabs" aria-label="Filter">
  ${[['open', 'Open'], ['done', 'Done'], ['all', 'All']].map(([v, label]) => html`
    <a href="/admin?view=${v}"${v === view ? html` aria-current="page"` : ''}>${label} <span class="mono">${counts[v] ?? 0}</span></a>`)}
</nav>
${requestTable(rows, { showClient: true })}`,
});

export const adminClientsPage = (user: User, clients: ClientRow[], flash?: string, error?: string) => page({
  title: 'Clients', user, flash,
  body: html`
${head('Admin', 'Clients')}
${clients.length ? html`
<table class="table table--clients">
  <thead><tr><th>Business</th><th>People</th><th class="right">Care this month</th><th class="right">Open</th></tr></thead>
  <tbody>${clients.map((c) => html`
    <tr>
      <td data-label="Business"><a href="/admin/clients/${c.id}">${c.business}</a></td>
      <td data-label="People">${c.people ?? ''}</td>
      <td class="right mono" data-label="Care">${c.used} / ${c.care_minutes}m</td>
      <td class="right mono" data-label="Open">${c.open}</td>
    </tr>`)}
  </tbody>
</table>` : html`<p class="empty">No clients yet. Add your first one below.</p>`}

<h2 class="h2">Add a client</h2>
<form class="card card--grid" method="post" action="/admin/clients">
  ${error ? html`<p class="error span" role="alert">${error}</p>` : ''}
  <div><label for="business">Business</label><input id="business" name="business" required maxlength="120"></div>
  <div><label for="website">Website <span class="optional">(optional)</span></label><input id="website" name="website" maxlength="200" placeholder="https://"></div>
  <div><label for="name">Their name</label><input id="name" name="name" required maxlength="80"></div>
  <div><label for="email">Their email</label><input id="email" name="email" type="email" required maxlength="320"></div>
  <div><label for="care">Care minutes a month</label><input id="care" name="care_minutes" type="number" min="0" max="600" value="30" required></div>
  <div class="card__end"><label class="check"><input type="checkbox" name="invite" checked> Email them an invite</label></div>
  <button class="btn span" type="submit">Add client <span aria-hidden="true">&rarr;</span></button>
</form>`,
});

export const adminClientPage = (user: User, c: ClientRow, people: PersonRow[], rows: RequestRow[], flash?: string, error?: string) => page({
  title: c.business, user, flash,
  body: html`
<p class="back"><a href="/admin/clients"><span aria-hidden="true">&larr;</span> All clients</a></p>
${head('Client', c.business, c.website ? html`<a href="${c.website}" target="_blank" rel="noopener">${c.website}</a>` : undefined)}
${carePanel(c.used, c.care_minutes)}

<h2 class="h2">People</h2>
<table class="table">
  <thead><tr><th>Name</th><th>Email</th><th class="right">Last signed in</th></tr></thead>
  <tbody>${people.map((p) => html`<tr><td data-label="Name">${p.name}</td><td data-label="Email">${p.email}</td><td class="right mono" data-label="Last in">${p.last_seen ? day(p.last_seen) : 'Never'}</td></tr>`)}</tbody>
</table>

<div class="split split--even">
  <form class="card" method="post" action="/admin/clients/${c.id}/people">
    ${error ? html`<p class="error" role="alert">${error}</p>` : ''}
    <label for="name">Add someone</label>
    <input id="name" name="name" required maxlength="80" placeholder="Name">
    <input name="email" type="email" required maxlength="320" placeholder="Email" aria-label="Email">
    <label class="check"><input type="checkbox" name="invite" checked> Email them an invite</label>
    <button class="btn btn--ghost" type="submit">Add person</button>
  </form>
  <form class="card" method="post" action="/admin/clients/${c.id}">
    <label for="care">Care minutes a month</label>
    <input id="care" name="care_minutes" type="number" min="0" max="600" value="${c.care_minutes}" required>
    <label for="website">Website</label>
    <input id="website" name="website" maxlength="200" value="${c.website ?? ''}">
    <button class="btn btn--ghost" type="submit">Save</button>
  </form>
</div>

<h2 class="h2">Requests</h2>
${requestTable(rows)}`,
});

export const notFoundPage = (user?: User | null) => page({
  title: 'Not found', user, narrow: true,
  body: html`${head('Client portal', 'Nothing here', "That page doesn't exist, or it isn't yours to see.")}
<p class="center"><a class="btn" href="/">Back to your requests</a></p>`,
});
