// Every page of the portal. Mobile first: a tab bar at the bottom on phones, cards instead of
// tables, big tap targets. Same type, colours and square corners as simonrichardson.dev.

import { html, type Html, type Value } from './html';
import type { User } from './auth';
import { icon, type IconName } from './icons';
import { art } from './art';
import { day, formatBytes, monthName, when } from './util';

export type Status = 'new' | 'in_progress' | 'done';
export type Urgency = 'low' | 'normal' | 'urgent';

export type RequestRow = {
  id: number; client_id: number; title: string; page: string | null; urgency: Urgency; status: Status;
  created_at: number; updated_at: number; business?: string; messages?: number; last_admin?: number | null;
};
export type MessageRow = { id: number; body: string; created_at: number; author_name: string | null; author_admin: number | null };
export type AttachmentRow = { id: number; message_id: number; filename: string; content_type: string; size: number };
export type TimeRow = { id: number; minutes: number; note: string | null; logged_at: number };
export type ClientRow = {
  id: number; business: string; website: string | null; care_minutes: number;
  used: number; open: number; people: string | null;
};
export type PersonRow = { id: number; name: string; email: string; last_seen: number | null };

const STATUSES: Status[] = ['new', 'in_progress', 'done'];
const STATUS_LABEL: Record<Status, string> = { new: 'Received', in_progress: 'In progress', done: 'Done' };
const STATUS_ICON: Record<Status, IconName> = { new: 'inbox', in_progress: 'hammer', done: 'check' };
const URGENCY: Record<Urgency, { label: string; sub: string; icon: IconName }> = {
  low: { label: 'Whenever', sub: 'No rush', icon: 'coffee' },
  normal: { label: 'This week', sub: 'In a few days', icon: 'calendar' },
  urgent: { label: 'Urgent', sub: 'Today if I can', icon: 'zap' },
};
const ACCEPT = 'image/*,.pdf,.doc,.docx,.txt';

/** care_minutes value meaning no monthly limit. */
export const UNLIMITED = -1;
const isUnlimited = (allowance: number) => allowance < 0;

const ref = (n: number) => String(n).padStart(3, '0');
const firstName = (name: string) => name.split(' ')[0];
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// ── Layout ──────────────────────────────────────────────────────────

export type Active = 'requests' | 'new' | 'clients' | 'leads' | 'stats';

export function page(opts: {
  title: string; user?: User | null; body: Html; width?: 'narrow' | 'auth'; flash?: string; active?: Active;
}): Html {
  const { title, user, body, width, flash, active } = opts;
  const cur = (a: Active) => (a === active ? html` aria-current="page"` : '');
  const nav = user
    ? html`
    <nav class="tabbar" aria-label="Portal">
      ${user.is_admin
        ? html`<a href="/admin"${cur('requests')}>${icon('inbox')}<span>Requests</span></a>
      <a href="/admin/clients"${cur('clients')}>${icon('users')}<span>Clients</span></a>
      <a href="/admin/leads"${cur('leads')}>${icon('handshake')}<span>Leads</span></a>
      <a href="/admin/stats"${cur('stats')}>${icon('chart-column')}<span>Stats</span></a>`
        : html`<a href="/"${cur('requests')}>${icon('list-checks')}<span>Requests</span></a>
      <a class="tabbar__new" href="/requests/new"${cur('new')}>${icon('plus')}<span>New request</span></a>`}
      <a class="tabbar__site" href="https://simonrichardson.dev">${icon('globe')}<span>Website</span></a>
      <form method="post" action="/logout"><button type="submit">${icon('log-out')}<span>Sign out</span></button></form>
    </nav>`
    : '';
  return html`<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>${title} · Client portal · Simon Richardson</title>
<link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/inter-tight-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/jetbrains-mono-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/portal.css">
<script src="/portal.js"></script>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#1b4332">
</head>
<body${user ? html` class="has-tabbar"` : ''}>
<a class="skip" href="#main">Skip to content</a>
<header class="bar">
  <div class="wrap bar__inner">
    <a class="brand" href="/"><img src="/logo-mark.svg" width="30" height="30" alt=""><span>Simon Richardson<small>Client portal</small></span></a>
    ${nav}
  </div>
</header>
<main id="main" class="wrap${width ? ` wrap--${width}` : ''}">
${body}
</main>
${flash ? html`<p class="toast" role="status">${icon('circle-check')}<span>${flash}</span></p>` : ''}
<footer class="foot"><div class="wrap foot__inner">
  <span>Simon Richardson</span><a href="https://simonrichardson.dev">simonrichardson.dev</a>
</div></footer>
</body>
</html>`;
}

export const head = (label: Value, title: Value, sub?: Value) => html`
<header class="head">
  ${label ? html`<p class="eyebrow">${label}</p>` : ''}
  <h1>${title}</h1>
  ${sub ? html`<p class="head__sub">${sub}</p>` : ''}
</header>`;

export const pill = (s: Status) => html`<span class="pill pill--${s}">${icon(STATUS_ICON[s])}${STATUS_LABEL[s]}</span>`;
export const errorBox = (error?: string) => (error ? html`<p class="error" role="alert">${error}</p>` : '');
export const optional = (text = 'optional') => html` <span class="optional">(${text})</span>`;

export const empty = (text: Value, action?: Html) => html`
<div class="empty">${art.browser}<p>${text}</p>${action ?? ''}</div>`;

// ── Sign in ─────────────────────────────────────────────────────────

const authPage = (title: string, picture: Html, inner: Html, aside?: Html) => page({
  title, width: 'auth',
  body: html`
<div class="auth">
  <div class="auth__art">${picture}${aside ?? ''}</div>
  <div class="auth__panel">${inner}</div>
</div>`,
});

export const loginPage = (error?: string) => authPage('Sign in', art.phone, html`
${head('Client portal', 'Sign in', "Enter the email address you use with me and I'll send you a link. No password to remember.")}
<form class="card form" method="post" action="/login">
  ${errorBox(error)}
  <div class="field">
    <label for="email">Email address</label>
    <input id="email" name="email" type="email" autocomplete="email" inputmode="email" required autofocus placeholder="you@yourbusiness.co.uk">
  </div>
  <button class="btn btn--block" type="submit">Email me a link ${icon('arrow-right')}</button>
</form>
<p class="note">Not a client yet? <a href="https://simonrichardson.dev/#review">Get a free website review</a></p>`,
html`<ul class="perks" role="list">
  <li>${icon('message-circle')}<span>Ask for changes in your own words</span></li>
  <li>${icon('image-plus')}<span>Send photos straight from your phone</span></li>
  <li>${icon('circle-check')}<span>See the moment it's done</span></li>
</ul>`);

export const checkEmailPage = (devLink?: string) => authPage('Check your email', art.mail, html`
${head('Client portal', 'Check your email', 'If that address has an account, a sign-in link is on its way. It works once, for 20 minutes.')}
${devLink ? html`<div class="card card--dev"><p class="eyebrow">Local testing only</p><p>The email isn't sent locally, so here's the link.</p><a class="btn btn--block" href="${devLink}">Open sign-in link ${icon('arrow-right')}</a></div>` : ''}
<p class="note">Nothing arrived? Check your spam folder, or <a href="/login">try a different address</a>.</p>`);

export const confirmPage = (token: string) => authPage('Sign in', art.mail, html`
${head('Client portal', 'One tap to sign in', "This extra step stops email scanners using up your link.")}
<form class="card form" method="post" action="/auth">
  <input type="hidden" name="token" value="${token}">
  <button class="btn btn--block" type="submit">Sign in ${icon('arrow-right')}</button>
</form>`);

export const expiredPage = () => authPage('Link expired', art.mail, html`
${head('Client portal', 'That link has expired', 'Sign-in links work once, for 20 minutes. Ask for a fresh one and it will be with you in a moment.')}
<a class="btn btn--block" href="/login">Get a new link ${icon('arrow-right')}</a>`);

// ── Pieces shared by several pages ──────────────────────────────────

export function careCard(used: number, allowance: number): Html {
  if (isUnlimited(allowance)) return html`
<section class="care care--unlimited" aria-label="Care time this month">
  <div class="ring">
    <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle class="ring__track" cx="20" cy="20" r="17" pathLength="100"/><circle class="ring__fill" cx="20" cy="20" r="17" pathLength="100" stroke-dasharray="100 0" transform="rotate(-90 20 20)"/></svg>
    <span class="ring__num"><b>&infin;</b><small>no limit</small></span>
  </div>
  <div class="care__text">
    <p class="eyebrow">Care time · ${monthName()}</p>
    <p class="care__line"><b>Unlimited</b> care time</p>
    <p class="care__note">Ask for whatever you need. ${plural(used, 'minute', 'minutes')} so far this month.</p>
  </div>
</section>`;
  const pct = Math.min(100, Math.round((used / Math.max(allowance, 1)) * 100));
  const over = used > allowance;
  const left = Math.max(0, allowance - used);
  return html`
<section class="care${over ? ' care--over' : ''}" aria-label="Care time this month">
  <div class="ring">
    <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle class="ring__track" cx="20" cy="20" r="17" pathLength="100"/><circle class="ring__fill" cx="20" cy="20" r="17" pathLength="100" stroke-dasharray="${pct} 100" transform="rotate(-90 20 20)"/></svg>
    <span class="ring__num"><b>${left}</b><small>min left</small></span>
  </div>
  <div class="care__text">
    <p class="eyebrow">Care time · ${monthName()}</p>
    <p class="care__line"><b>${used} of ${allowance} minutes</b> used</p>
    <p class="care__note">${over
      ? "You've gone over this month. Anything extra is quoted before I start, never a surprise."
      : 'Resets on the 1st. Small changes come out of this; bigger jobs get a quote first.'}</p>
  </div>
</section>`;
}

function requestList(rows: RequestRow[], view: 'client' | 'admin', showClient = false): Html {
  return html`<ul class="list" role="list">${rows.map((r) => {
    const open = r.status !== 'done';
    const turn = !open ? ''
      : view === 'client' && r.last_admin === 1 ? html`<span class="tag tag--green">${icon('message-circle')}Simon replied</span>`
      : view === 'admin' && r.last_admin === 0 ? html`<span class="tag tag--gold">${icon('message-circle')}Your turn</span>`
      : '';
    return html`
  <li><a class="item item--${r.status}" href="/requests/${r.id}">
    <span class="item__icon">${icon(STATUS_ICON[r.status])}</span>
    <span class="item__main">
      <span class="item__top">#${ref(r.id)}${showClient && r.business ? html` · ${r.business}` : ''}</span>
      <span class="item__title">${r.title}</span>
      <span class="item__meta">${pill(r.status)}${open && r.urgency === 'urgent' ? html`<span class="tag tag--urgent">${icon('zap')}Urgent</span>` : ''}${turn}<span class="item__when">${day(r.updated_at)}${r.messages ? html` · ${plural(r.messages, 'message', 'messages')}` : ''}</span></span>
    </span>
    ${icon('chevron-right', 'item__go')}
  </a></li>`;
  })}</ul>`;
}

export const sectionHead = (title: string, count?: number) =>
  html`<h2 class="h2">${title}${count !== undefined ? html` <span class="count">${count}</span>` : ''}</h2>`;

/** A file picker that shows what was picked (with portal.js) and takes drag and drop. */
const dropZone = () => html`
<label class="drop">
  <span class="drop__icon">${icon('image-plus')}</span>
  <span class="drop__title">Add photos or files</span>
  <span class="drop__hint">Tap to choose, or drop them here. Up to 5, 10 MB each.</span>
  <input id="files" name="files" type="file" multiple accept="${ACCEPT}">
</label>
<ul class="picked" role="list" data-picked></ul>`;

// ── Client ──────────────────────────────────────────────────────────

export function dashboardPage(user: User, rows: RequestRow[], used: number, allowance: number, flash?: string): Html {
  const open = rows.filter((r) => r.status !== 'done');
  const done = rows.filter((r) => r.status === 'done');
  return page({
    title: 'Your requests', user, flash, active: 'requests',
    body: html`
${head(user.business ?? 'Your website', html`Hi ${firstName(user.name)}.<span class="dim">What needs changing?</span>`)}
<div class="overview">
  <a class="cta" href="/requests/new">
    <span class="cta__icon">${icon('plus')}</span>
    <span class="cta__text"><b>Ask for a change</b><small>Tell me in your own words. Photos help.</small></span>
    ${icon('arrow-right', 'cta__go')}
  </a>
  ${careCard(used, allowance)}
</div>
<section class="section">
  ${sectionHead('Open requests', open.length)}
  ${open.length ? requestList(open, 'client')
    : empty(rows.length ? 'All done. Nothing waiting on me right now.' : "Nothing yet. When something on your website needs changing, ask here and I'll take it from there.")}
</section>
${done.length ? html`
<details class="more">
  <summary>${icon('circle-check')}<span>Finished</span><span class="count">${done.length}</span>${icon('chevron-right', 'chev')}</summary>
  ${requestList(done, 'client')}
</details>` : ''}`,
  });
}

export const newRequestPage = (user: User, error?: string, values: Record<string, string> = {}) => page({
  title: 'Ask for a change', user, width: 'narrow', active: 'new',
  body: html`
${head(user.business ?? 'Your website', 'Ask for a change', "Tell me what you'd like, in your own words. I'll reply the same day.")}
<form class="card form" method="post" action="/requests" enctype="multipart/form-data">
  ${errorBox(error)}
  <div class="field">
    <label for="title">What needs changing?</label>
    <input id="title" name="title" maxlength="120" required value="${values.title ?? ''}" placeholder="New prices for 2027" enterkeyhint="next">
  </div>
  <div class="field">
    <label for="page">Which page?${optional()}</label>
    <input id="page" name="page" maxlength="200" value="${values.page ?? ''}" placeholder="The prices page, or paste the link" enterkeyhint="next">
  </div>
  <div class="field">
    <label for="body">The details</label>
    <textarea id="body" name="body" rows="5" maxlength="5000" required placeholder="What should it say or look like? Anything I should know?">${values.body ?? ''}</textarea>
  </div>
  <fieldset class="field">
    <legend>How soon?</legend>
    <div class="tiles">${(['low', 'normal', 'urgent'] as Urgency[]).map((u) => html`
      <label class="tile"><input type="radio" name="urgency" value="${u}"${(values.urgency ?? 'normal') === u ? html` checked` : ''}><span>${icon(URGENCY[u].icon)}<b>${URGENCY[u].label}</b><small>${URGENCY[u].sub}</small></span></label>`)}
    </div>
  </fieldset>
  <div class="field">
    <span class="label">Photos or files${optional()}</span>
    ${dropZone()}
  </div>
  <button class="btn btn--block btn--big" type="submit">Send to Simon ${icon('send')}</button>
</form>`,
});

// ── A request and its conversation ──────────────────────────────────

function steps(status: Status): Html {
  const at = STATUSES.indexOf(status);
  return html`<ol class="steps" role="list" aria-label="Progress">${STATUSES.map((s, i) => html`
  <li class="${i < at ? 'is-done' : i === at ? `is-now${s === 'done' ? ' is-done' : ''}` : ''}"${i === at ? html` aria-current="step"` : ''}>
    <span class="steps__dot">${icon(i < at ? 'check' : STATUS_ICON[s])}</span><span class="steps__label">${STATUS_LABEL[s]}</span>
  </li>`)}</ol>`;
}

export function requestPage(opts: {
  user: User; req: RequestRow; business: string; messages: MessageRow[]; attachments: AttachmentRow[];
  time: TimeRow[]; flash?: string; error?: string;
}): Html {
  const { user, req, business, messages, attachments, time, flash, error } = opts;
  const admin = !!user.is_admin;
  const totalMinutes = time.reduce((n, t) => n + t.minutes, 0);
  const filesFor = (id: number) => attachments.filter((a) => a.message_id === id);

  const thread = messages.map((m) => {
    const simon = !!m.author_admin;
    const mine = admin ? simon : !simon;
    const name = mine ? 'You' : simon ? 'Simon' : m.author_name ?? 'Client';
    const files = filesFor(m.id);
    return html`
    <li class="msg${mine ? ' msg--mine' : ''}${simon ? ' msg--simon' : ''}">
      <span class="avatar${simon ? ' avatar--simon' : ''}" aria-hidden="true">${simon ? 'S' : initials(m.author_name ?? '?')}</span>
      <div class="bubble">
        <p class="bubble__meta"><b>${name}</b><span>${when(m.created_at)}</span></p>
        <p class="bubble__body">${m.body}</p>
        ${files.length ? html`<ul class="files" role="list">${files.map((a) => html`
          <li>${a.content_type.startsWith('image/')
            ? html`<a class="file file--img" href="/files/${a.id}" target="_blank" rel="noopener"><img src="/files/${a.id}" alt="${a.filename}" loading="lazy" width="320" height="240"></a>`
            : html`<a class="file" href="/files/${a.id}" target="_blank" rel="noopener">${icon('file-text')}<span>${a.filename}<small>${formatBytes(a.size)}</small></span></a>`}</li>`)}
        </ul>` : ''}
      </div>
    </li>`;
  });

  return page({
    title: req.title, user, flash, active: 'requests',
    body: html`
<p class="back"><a href="${admin ? '/admin' : '/'}">${icon('arrow-left')}All requests</a></p>
${head(html`#${ref(req.id)}${admin ? ` · ${business}` : ''}`, req.title)}
<ul class="chips" role="list">
  <li>${icon(URGENCY[req.urgency].icon)}${URGENCY[req.urgency].label}</li>
  <li>${icon('file-text')}${req.page || 'Any page'}</li>
  <li>${icon('calendar')}Asked ${day(req.created_at)}</li>
</ul>
${steps(req.status)}

<div class="${admin ? 'req req--admin' : 'req'}">
  <div class="req__main">
    <ol class="thread" role="list">${thread}</ol>

    <form class="card composer" id="reply" method="post" action="/requests/${req.id}/messages" enctype="multipart/form-data">
      ${errorBox(error)}
      <label class="sr" for="message">${admin ? 'Reply' : 'Add a message'}</label>
      <textarea id="message" name="body" rows="3" maxlength="5000" required placeholder="${admin ? `Reply to ${business}` : 'Write a message to Simon'}"></textarea>
      <ul class="picked" role="list" data-picked></ul>
      <div class="composer__bar">
        <label class="attach">${icon('paperclip')}<span>Attach</span><input name="files" type="file" multiple accept="${ACCEPT}" aria-label="Attach photos or files"></label>
        <button class="btn" type="submit">Send ${icon('send')}</button>
      </div>
    </form>
  </div>

  ${admin ? html`
  <aside class="side">
    <details class="panel" open>
      <summary>${icon('settings-2')}<span>Status</span>${icon('chevron-right', 'chev')}</summary>
      <form class="panel__body" method="post" action="/requests/${req.id}/status">
        <div class="tiles tiles--small">${STATUSES.map((s) => html`
          <label class="tile"><input type="radio" name="status" value="${s}"${s === req.status ? html` checked` : ''}><span>${icon(STATUS_ICON[s])}<b>${STATUS_LABEL[s]}</b></span></label>`)}
        </div>
        <button class="btn btn--ghost btn--block" type="submit">Update status</button>
      </form>
    </details>
    <details class="panel" open>
      <summary>${icon('timer')}<span>Care time</span><b class="panel__total">${totalMinutes}m</b>${icon('chevron-right', 'chev')}</summary>
      <form class="panel__body" method="post" action="/requests/${req.id}/time">
        <fieldset class="field">
          <legend>Minutes</legend>
          <div class="minutes">${[5, 10, 15, 30, 60].map((n) => html`
            <label class="chip"><input type="radio" name="minutes" value="${n}"><span>${n}</span></label>`)}
            <input class="minutes__other" name="minutes_other" type="number" min="1" max="600" inputmode="numeric" placeholder="Other" aria-label="Other number of minutes">
          </div>
        </fieldset>
        <div class="field"><label for="note">What you did${optional()}</label><input id="note" name="note" maxlength="200"></div>
        <button class="btn btn--ghost btn--block" type="submit">Log time</button>
        ${time.length ? html`<ul class="time" role="list">
          ${time.map((t) => html`<li><span>${day(t.logged_at)}</span><span>${t.note || 'Work'}</span><b>${t.minutes}m</b></li>`)}
        </ul>` : ''}
      </form>
    </details>
  </aside>` : ''}
</div>`,
  });
}

// ── Admin ───────────────────────────────────────────────────────────

export const adminRequestsPage = (user: User, rows: RequestRow[], view: string, counts: Record<string, number>, flash?: string) => page({
  title: 'Requests', user, flash, active: 'requests',
  body: html`
${head('Admin', 'Requests')}
<nav class="segment" aria-label="Filter">
  ${[['open', 'Open'], ['done', 'Done'], ['all', 'All']].map(([v, label]) => html`
    <a href="/admin?view=${v}"${v === view ? html` aria-current="page"` : ''}>${label}<span class="count">${counts[v] ?? 0}</span></a>`)}
</nav>
${rows.length ? requestList(rows, 'admin', true) : empty(view === 'open' ? 'Nothing open. Nice.' : 'Nothing here yet.')}`,
});

function meter(used: number, allowance: number): Html {
  if (isUnlimited(allowance)) allowance = Math.max(used, 1);
  const pct = Math.min(100, Math.round((used / Math.max(allowance, 1)) * 100));
  return html`<svg class="meter${used > allowance ? ' meter--over' : ''}" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect class="meter__track" width="100" height="4"/><rect class="meter__fill" width="${pct}" height="4"/></svg>`;
}

export const adminClientsPage = (user: User, clients: ClientRow[], flash?: string, error?: string) => page({
  title: 'Clients', user, flash, active: 'clients',
  body: html`
${head('Admin', 'Clients')}
${clients.length ? html`<ul class="list" role="list">${clients.map((c) => html`
  <li><a class="item item--client" href="/admin/clients/${c.id}">
    <span class="avatar avatar--big" aria-hidden="true">${initials(c.business)}</span>
    <span class="item__main">
      <span class="item__title">${c.business}</span>
      <span class="item__top">${c.people ?? 'No one yet'}</span>
      <span class="item__care">${meter(c.used, c.care_minutes)}<span>${c.used} / ${isUnlimited(c.care_minutes) ? html`&infin;` : `${c.care_minutes}m`}</span></span>
    </span>
    ${c.open ? html`<span class="tag tag--gold">${c.open} open</span>` : ''}
    ${icon('chevron-right', 'item__go')}
  </a></li>`)}</ul>` : empty('No clients yet. Add your first one below.')}

<details class="panel panel--add"${!clients.length || error ? html` open` : ''}>
  <summary>${icon('user-plus')}<span>Add a client</span>${icon('chevron-right', 'chev')}</summary>
  <form class="panel__body form form--grid" method="post" action="/admin/clients">
    ${errorBox(error)}
    <div class="field"><label for="business">Business</label><input id="business" name="business" required maxlength="120"></div>
    <div class="field"><label for="website">Website${optional()}</label><input id="website" name="website" maxlength="200" placeholder="example.co.uk" inputmode="url"></div>
    <div class="field"><label for="name">Their name</label><input id="name" name="name" required maxlength="80" autocomplete="off"></div>
    <div class="field"><label for="email">Their email</label><input id="email" name="email" type="email" required maxlength="320" autocomplete="off"></div>
    <label class="check"><input type="checkbox" name="unlimited"><span>Unlimited care time</span></label>
    <div class="field field--care"><label for="care">Care minutes a month</label><input id="care" name="care_minutes" type="number" min="0" max="600" value="30" required inputmode="numeric"></div>
    <label class="check"><input type="checkbox" name="invite" checked><span>Email them an invite</span></label>
    <button class="btn btn--block" type="submit">Add client ${icon('arrow-right')}</button>
  </form>
</details>`,
});

export const adminClientPage = (user: User, c: ClientRow, people: PersonRow[], rows: RequestRow[], flash?: string, error?: string) => page({
  title: c.business, user, flash, active: 'clients',
  body: html`
<p class="back"><a href="/admin/clients">${icon('arrow-left')}All clients</a></p>
${head('Client', c.business, c.website ? html`<a href="${c.website}" target="_blank" rel="noopener">${c.website.replace(/^https?:\/\/|\/$/g, '')}</a>` : undefined)}
${careCard(c.used, c.care_minutes)}

<section class="section">
  ${sectionHead('People', people.length)}
  <ul class="people" role="list">${people.map((p) => html`
    <li><span class="avatar" aria-hidden="true">${initials(p.name)}</span>
      <span class="people__main"><b>${p.name}</b><span>${p.email}</span></span>
      <span class="people__seen">${p.last_seen ? `In ${day(p.last_seen)}` : 'Not yet'}</span></li>`)}
  </ul>
</section>

<div class="duo">
  <details class="panel"${error ? html` open` : ''}>
    <summary>${icon('user-plus')}<span>Add someone</span>${icon('chevron-right', 'chev')}</summary>
    <form class="panel__body form" method="post" action="/admin/clients/${c.id}/people">
      ${errorBox(error)}
      <div class="field"><label for="person-name">Name</label><input id="person-name" name="name" required maxlength="80" autocomplete="off"></div>
      <div class="field"><label for="person-email">Email</label><input id="person-email" name="email" type="email" required maxlength="320" autocomplete="off"></div>
      <label class="check"><input type="checkbox" name="invite" checked><span>Email them an invite</span></label>
      <button class="btn btn--ghost btn--block" type="submit">Add person</button>
    </form>
  </details>
  <details class="panel">
    <summary>${icon('settings-2')}<span>Settings</span>${icon('chevron-right', 'chev')}</summary>
    <form class="panel__body form" method="post" action="/admin/clients/${c.id}">
      <label class="check"><input type="checkbox" name="unlimited"${isUnlimited(c.care_minutes) ? html` checked` : ''}><span>Unlimited care time</span></label>
      <div class="field field--care"><label for="care">Care minutes a month</label><input id="care" name="care_minutes" type="number" min="0" max="600" value="${isUnlimited(c.care_minutes) ? 30 : c.care_minutes}" required inputmode="numeric"></div>
      <div class="field"><label for="website">Website</label><input id="website" name="website" maxlength="200" value="${c.website ?? ''}" inputmode="url"></div>
      <button class="btn btn--ghost btn--block" type="submit">Save</button>
    </form>
  </details>
</div>

<section class="section">
  ${sectionHead('Requests', rows.length)}
  ${rows.length ? requestList(rows, 'admin') : empty('No requests yet.')}
</section>`,
});

export const notFoundPage = (user?: User | null) => page({
  title: 'Not found', user, width: 'narrow',
  body: html`${head('Client portal', 'Nothing here', "That page doesn't exist, or it isn't yours to see.")}
${empty('Head back and pick up where you left off.', html`<a class="btn" href="/">Back to your requests ${icon('arrow-right')}</a>`)}`,
});
