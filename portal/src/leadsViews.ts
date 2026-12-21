// Admin: outreach leads. Who you've been in touch with, what they said, and who's next.

import { html, type Html } from './html';
import type { User } from './auth';
import { icon, type IconName } from './icons';
import { day, dayYear, daysFromToday, isoDay } from './util';
import { empty, errorBox, head, optional, page, sectionHead } from './views';

export type LeadStatus = 'to_contact' | 'contacted' | 'replied' | 'interested' | 'won' | 'declined' | 'do_not_contact';
export type Channel = 'email' | 'phone' | 'whatsapp' | 'visit' | 'letter';
export type EventKind = 'sent' | 'reply' | 'call' | 'note' | 'status';

export type LeadRow = {
  id: number; business: string; contact: string | null; email: string | null; phone: string | null;
  website: string | null; town: string | null; channel: Channel; status: LeadStatus;
  next_date: number | null; next_action: string | null; notes: string | null;
  created_at: number; updated_at: number; last_touch?: number | null;
};
export type EventRow = { id: number; kind: EventKind; body: string | null; at: number };
export type LeadCounts = Record<string, number>;

export const LEAD_STATUSES: LeadStatus[] = ['to_contact', 'contacted', 'replied', 'interested', 'won', 'declined', 'do_not_contact'];
export const STATUS: Record<LeadStatus, { label: string; icon: IconName }> = {
  to_contact: { label: 'To contact', icon: 'target' },
  contacted: { label: 'Contacted', icon: 'send' },
  replied: { label: 'Replied', icon: 'message-circle' },
  interested: { label: 'Interested', icon: 'trending-up' },
  won: { label: 'Won', icon: 'handshake' },
  declined: { label: 'Not now', icon: 'x' },
  do_not_contact: { label: "Don't contact", icon: 'x' },
};
/** Leads still in play: anything not won or closed. */
export const ACTIVE: LeadStatus[] = ['to_contact', 'contacted', 'replied', 'interested'];

export const CHANNELS: Channel[] = ['email', 'phone', 'whatsapp', 'visit', 'letter'];
export const CHANNEL: Record<Channel, { label: string; icon: IconName }> = {
  email: { label: 'Email', icon: 'mail' },
  phone: { label: 'Phone', icon: 'phone' },
  whatsapp: { label: 'WhatsApp', icon: 'message-circle' },
  visit: { label: 'Drop in', icon: 'users' },
  letter: { label: 'Letter', icon: 'file-text' },
};

export const EVENT_KINDS: EventKind[] = ['sent', 'reply', 'call', 'note'];
const EVENT: Record<EventKind, { label: string; past: string; icon: IconName }> = {
  sent: { label: 'I got in touch', past: 'You got in touch', icon: 'send' },
  reply: { label: 'They replied', past: 'They replied', icon: 'message-circle' },
  call: { label: 'We spoke', past: 'You spoke', icon: 'phone' },
  note: { label: 'Note', past: 'Note', icon: 'pencil' },
  status: { label: 'Status', past: 'Status changed', icon: 'settings-2' },
};

export const VIEWS = [
  ['due', 'Due'],
  ['talking', 'Talking'],
  ['waiting', 'Waiting'],
  ['to_contact', 'To contact'],
  ['won', 'Won'],
  ['closed', 'Closed'],
  ['all', 'All'],
] as const;
export type LeadView = (typeof VIEWS)[number][0];

const leadPill = (s: LeadStatus) => html`<span class="pill pill--lead-${s}">${icon(STATUS[s].icon)}${STATUS[s].label}</span>`;

/** "Today", "Tomorrow", "In 5 days", "3 days late" */
function dueText(ms: number): string {
  const d = daysFromToday(ms);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return 'Yesterday';
  if (d < 0) return `${-d} days late`;
  if (d < 14) return `In ${d} days`;
  return day(ms);
}

function dueTag(l: LeadRow): Html | string {
  if (!l.next_date || !ACTIVE.includes(l.status)) return '';
  const late = daysFromToday(l.next_date) <= 0;
  return html`<span class="tag ${late ? 'tag--gold' : 'tag--green'}">${icon('calendar-clock')}${dueText(l.next_date)}</span>`;
}

function leadList(rows: LeadRow[]): Html {
  return html`<ul class="list" role="list">${rows.map((l) => html`
  <li><a class="item item--lead item--lead-${l.status}" href="/admin/leads/${l.id}">
    <span class="item__icon">${icon(CHANNEL[l.channel].icon)}</span>
    <span class="item__main">
      <span class="item__top">${[l.contact, l.town].filter(Boolean).join(' · ') || CHANNEL[l.channel].label}</span>
      <span class="item__title">${l.business}</span>
      <span class="item__meta">${leadPill(l.status)}${dueTag(l)}${l.next_action && ACTIVE.includes(l.status) ? html`<span class="item__when">${l.next_action}</span>` : l.last_touch ? html`<span class="item__when">Last in touch ${day(l.last_touch)}</span>` : ''}</span>
    </span>
    ${icon('chevron-right', 'item__go')}
  </a></li>`)}</ul>`;
}

function statTiles(c: LeadCounts): Html {
  const rate = c.contacted ? Math.round((c.replied / c.contacted) * 100) : 0;
  const tiles: [string, string | number, string, IconName][] = [
    ['Contacted', c.contacted ?? 0, 'businesses', 'send'],
    ['Replies', c.replied ?? 0, `${rate}% reply rate`, 'message-circle'],
    ['Interested', c.interested ?? 0, `${c.won ?? 0} won`, 'trending-up'],
    ['Due', c.due ?? 0, 'today or late', 'calendar-clock'],
  ];
  return html`<ul class="stats" role="list">${tiles.map(([label, n, sub, ic]) => html`
  <li class="stat"><span class="stat__label">${icon(ic)}${label}</span><b class="stat__num">${n}</b><span class="stat__sub">${sub}</span></li>`)}</ul>`;
}

const leadFields = (l: Partial<LeadRow> = {}, prefix = 'lead') => html`
    <div class="field"><label for="${prefix}-business">Business</label><input id="${prefix}-business" name="business" required maxlength="120" value="${l.business ?? ''}"></div>
    <div class="field"><label for="${prefix}-contact">Who${optional()}</label><input id="${prefix}-contact" name="contact" maxlength="80" value="${l.contact ?? ''}" autocomplete="off"></div>
    <div class="field"><label for="${prefix}-email">Email${optional()}</label><input id="${prefix}-email" name="email" type="email" maxlength="320" value="${l.email ?? ''}" autocomplete="off"></div>
    <div class="field"><label for="${prefix}-phone">Phone${optional()}</label><input id="${prefix}-phone" name="phone" type="tel" maxlength="40" value="${l.phone ?? ''}" autocomplete="off"></div>
    <div class="field"><label for="${prefix}-website">Website${optional()}</label><input id="${prefix}-website" name="website" maxlength="200" value="${l.website ?? ''}" inputmode="url" placeholder="example.co.uk"></div>
    <div class="field"><label for="${prefix}-town">Town${optional()}</label><input id="${prefix}-town" name="town" maxlength="80" value="${l.town ?? ''}"></div>
    <div class="field"><label for="${prefix}-channel">Best way to reach them</label>
      <select id="${prefix}-channel" name="channel">${CHANNELS.map((ch) => html`<option value="${ch}"${(l.channel ?? 'email') === ch ? html` selected` : ''}>${CHANNEL[ch].label}</option>`)}</select></div>
    <div class="field field--wide"><label for="${prefix}-notes">Notes${optional()}</label><textarea id="${prefix}-notes" name="notes" rows="3" maxlength="2000" placeholder="What's wrong with their site, what you offered, anything to remember">${l.notes ?? ''}</textarea></div>`;

export const leadsPage = (opts: { user: User; lists: Record<LeadView, LeadRow[]>; view: LeadView; counts: LeadCounts; flash?: string; error?: string }) => {
  const { user, lists, view, counts, flash, error } = opts;
  const emptyText: Record<LeadView, string> = {
    due: 'Nobody due today. Nice.',
    talking: 'No conversations going yet.',
    waiting: 'Nobody waiting on a reply.',
    to_contact: 'Nobody on the to-contact list.',
    won: 'No wins yet. They will come.',
    closed: 'Nobody closed.',
    all: 'No leads yet. Add your first one below.',
  };
  return page({
    title: 'Leads', user, flash, active: 'leads',
    body: html`
${head('Admin', 'Leads', 'Who you’ve been in touch with, what they said, and who’s next.')}
${statTiles(counts)}
<nav class="segment segment--scroll" aria-label="Filter" data-views>${VIEWS.map(([v, label]) => html`
  <a href="/admin/leads?view=${v}" data-view="${v}"${v === view ? html` aria-current="page"` : ''}>${label}<span class="count">${counts[`view_${v}`] ?? 0}</span></a>`)}
</nav>
${VIEWS.map(([v]) => html`<div class="view" data-list="${v}"${v === view ? '' : html` hidden`}>${lists[v].length ? leadList(lists[v]) : empty(emptyText[v])}</div>`)}

<details class="panel panel--add"${error ? html` open` : ''}>
  <summary>${icon('plus')}<span>Add a lead</span>${icon('chevron-right', 'chev')}</summary>
  <form class="panel__body form form--grid" method="post" action="/admin/leads">
    ${errorBox(error)}
    ${leadFields()}
    <label class="check"><input type="checkbox" name="contacted_today"><span>I got in touch today</span></label>
    <button class="btn btn--block" type="submit">Add lead ${icon('arrow-right')}</button>
  </form>
</details>`,
  });
};

export function leadPage(opts: { user: User; lead: LeadRow; events: EventRow[]; flash?: string; error?: string }): Html {
  const { user, lead: l, events, flash, error } = opts;
  const active = ACTIVE.includes(l.status);
  const site = l.website ? l.website.replace(/^https?:\/\/(www\.)?|\/$/g, '') : '';
  const today = isoDay(Date.now());

  const timeline = events.length
    ? html`<ol class="timeline" role="list">${events.map((e) => html`
      <li class="timeline__item timeline__item--${e.kind}">
        <span class="timeline__dot">${icon(EVENT[e.kind].icon)}</span>
        <div class="timeline__body">
          <p class="timeline__meta"><b>${EVENT[e.kind].past}</b><span>${dayYear(e.at)}</span></p>
          ${e.body ? html`<p class="timeline__text">${e.body}</p>` : ''}
        </div>
      </li>`)}</ol>`
    : empty('Nothing logged yet.');

  return page({
    title: l.business, user, flash, active: 'leads',
    body: html`
<p class="back"><a href="/admin/leads">${icon('arrow-left')}All leads</a></p>
${head(html`Lead · ${STATUS[l.status].label}`, l.business, site ? html`<a href="${l.website!}" target="_blank" rel="noopener">${site}</a>` : undefined)}
<ul class="chips" role="list">
  <li>${icon(CHANNEL[l.channel].icon)}${CHANNEL[l.channel].label}</li>
  ${l.contact ? html`<li>${icon('users')}${l.contact}</li>` : ''}
  ${l.email ? html`<li><a href="mailto:${l.email}">${icon('mail')}${l.email}</a></li>` : ''}
  ${l.phone ? html`<li><a href="tel:${l.phone.replace(/\s+/g, '')}">${icon('phone')}${l.phone}</a></li>` : ''}
  ${l.town ? html`<li>${icon('globe')}${l.town}</li>` : ''}
</ul>
${l.status === 'do_not_contact' ? html`<p class="warn">${icon('x')}They asked not to be contacted again. Leave them be.</p>` : ''}

<div class="req req--admin">
  <div class="req__main">
    <section class="next${active && l.next_date && daysFromToday(l.next_date) <= 0 ? ' next--due' : ''}" aria-label="Next step">
      <p class="eyebrow">Next step</p>
      ${active && l.next_date
        ? html`<p class="next__line"><b>${l.next_action || 'Follow up'}</b><span>${dueText(l.next_date)}${daysFromToday(l.next_date) > 1 && daysFromToday(l.next_date) < 14 ? ` · ${day(l.next_date)}` : ''}</span></p>`
        : html`<p class="next__line"><b>${active ? 'Nothing planned' : 'None. This one is closed.'}</b></p>`}
      ${active ? html`
      <form class="next__form" method="post" action="/admin/leads/${l.id}/next">
        <div class="next__quick">${[[3, '3 days'], [7, '1 week'], [14, '2 weeks'], [30, '1 month']].map(([n, label]) => html`
          <button class="btn btn--ghost btn--small" type="submit" name="in_days" value="${n}">${label}</button>`)}
        </div>
        <div class="next__custom">
          <label class="sr" for="next-date">Date</label><input id="next-date" name="date" type="date" min="${today}" value="${l.next_date ? isoDay(l.next_date) : ''}">
          <label class="sr" for="next-action">What to do</label><input id="next-action" name="action" maxlength="120" placeholder="Follow-up email" value="${l.next_action ?? ''}">
          <button class="btn btn--small" type="submit">Set</button>
        </div>
        ${l.next_date ? html`<button class="linkish" type="submit" name="clear" value="1">Clear the next step</button>` : ''}
      </form>` : ''}
    </section>

    <section class="section">
      ${sectionHead('History', events.length)}
      ${timeline}
    </section>
  </div>

  <aside class="side">
    <details class="panel" open>
      <summary>${icon('pencil')}<span>Log something</span>${icon('chevron-right', 'chev')}</summary>
      <form class="panel__body" method="post" action="/admin/leads/${l.id}/events">
        ${errorBox(error)}
        <div class="tiles tiles--small tiles--two">${EVENT_KINDS.map((k, i) => html`
          <label class="tile"><input type="radio" name="kind" value="${k}"${i === 0 ? html` checked` : ''}><span>${icon(EVENT[k].icon)}<b>${EVENT[k].label}</b></span></label>`)}
        </div>
        <div class="field"><label for="event-body">What happened${optional()}</label><textarea id="event-body" name="body" rows="3" maxlength="2000" placeholder="e.g. Sent the follow-up, or what they said"></textarea></div>
        <div class="field"><label for="event-date">When</label><input id="event-date" name="date" type="date" max="${today}" value="${today}"></div>
        <button class="btn btn--block" type="submit">Log it</button>
        <p class="hint">Getting in touch sets a follow-up for two weeks' time. A reply marks them as replied.</p>
      </form>
    </details>
    <details class="panel" open>
      <summary>${icon('settings-2')}<span>Status</span>${icon('chevron-right', 'chev')}</summary>
      <form class="panel__body" method="post" action="/admin/leads/${l.id}/status">
        <div class="field"><label class="sr" for="lead-status">Status</label>
          <select id="lead-status" name="status">${LEAD_STATUSES.map((s) => html`<option value="${s}"${s === l.status ? html` selected` : ''}>${STATUS[s].label}</option>`)}</select></div>
        <button class="btn btn--ghost btn--block" type="submit">Update status</button>
      </form>
    </details>
    <details class="panel">
      <summary>${icon('settings-2')}<span>Details</span>${icon('chevron-right', 'chev')}</summary>
      <form class="panel__body form" method="post" action="/admin/leads/${l.id}">
        ${leadFields(l, 'edit')}
        <button class="btn btn--ghost btn--block" type="submit">Save</button>
      </form>
    </details>
    <form method="post" action="/admin/leads/${l.id}/delete" data-confirm="Delete ${l.business} and its history? This can't be undone.">
      <button class="linkish linkish--danger" type="submit">Delete this lead</button>
    </form>
  </aside>
</div>`,
  });
}

