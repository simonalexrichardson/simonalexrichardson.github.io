// Client portal: clients sign in by emailed link, ask for changes, attach files and talk to
// Simon. Simon sees everything in /admin and logs care time. See README.md.

import { currentUser, createLoginLink, endSession, ensureAdmin, findUserByEmail, redeemToken, startSession, type User } from './auth';
import { flush, queue } from './email';
import { toString, type Html } from './html';
import { addDays, dayStart, field, fromIsoDay, isEmail, isoDay, monthStart } from './util';
import * as v from './views';
import * as lv from './leadsViews';
import { statsPage } from './stats';
import { UNLIMITED } from './views';

// Columns for request lists: message count, and whether Simon wrote the latest message.
const LIST_COLS = `r.*, (SELECT COUNT(*) FROM messages m WHERE m.request_id = r.id) AS messages,
  (SELECT u.is_admin FROM messages m JOIN users u ON u.id = m.author_id
    WHERE m.request_id = r.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_admin`;

const MAX_FILES = 5;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const FILE_TYPES = /^(image\/(png|jpeg|gif|webp|heic|heif)|application\/pdf|text\/plain|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/;

type Ctx = { req: Request; env: Env; url: URL; exec: ExecutionContext };

export default {
  async fetch(req: Request, env: Env, exec: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    try {
      // Forms may only be sent from the portal itself.
      if (req.method === 'POST' && !sameOrigin(req, url)) return text('Forbidden', 403);
      return await route({ req, env, url, exec });
    } catch (err) {
      console.error(err);
      return text('Something went wrong. Please try again.', 500);
    }
  },

  // Every five minutes: send anything still waiting in the outbox.
  async scheduled(_event: ScheduledController, env: Env): Promise<void> {
    await flush(env);
  },
} satisfies ExportedHandler<Env>;

async function route(c: Ctx): Promise<Response> {
  const { req, url } = c;
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const m = (re: RegExp) => path.match(re);
  const GET = req.method === 'GET' || req.method === 'HEAD';
  const POST = req.method === 'POST';

  // Signed out
  if (path === '/login' && GET) return page(v.loginPage());
  if (path === '/login' && POST) return login(c);
  if (path === '/auth' && GET) return page(v.confirmPage(url.searchParams.get('token') ?? ''), 200, { 'Referrer-Policy': 'same-origin' });
  if (path === '/auth' && POST) return authenticate(c);

  const user = await currentUser(req, c.env);
  if (!user) return redirect('/login');
  if (path === '/logout' && POST) return redirect('/login', { 'Set-Cookie': await endSession(req, c.env) });

  let r: RegExpMatchArray | null;
  if (path === '/' && GET) return user.is_admin ? redirect('/admin') : dashboard(c, user);
  if (path === '/requests/new' && GET) return user.is_admin ? redirect('/admin') : page(v.newRequestPage(user));
  if (path === '/requests' && POST) return createRequest(c, user);
  if ((r = m(/^\/requests\/(\d+)$/)) && GET) return showRequest(c, user, +r[1]);
  if ((r = m(/^\/requests\/(\d+)\/messages$/)) && POST) return addMessage(c, user, +r[1]);
  if ((r = m(/^\/files\/(\d+)$/)) && GET) return file(c, user, +r[1]);

  if (user.is_admin) {
    if ((r = m(/^\/requests\/(\d+)\/status$/)) && POST) return setStatus(c, user, +r[1]);
    if ((r = m(/^\/requests\/(\d+)\/time$/)) && POST) return logTime(c, +r[1]);
    if (path === '/admin' && GET) return adminRequests(c, user);
    if (path === '/admin/clients' && GET) return page(v.adminClientsPage(user, await clientRows(c.env), flashFrom(url)));
    if (path === '/admin/clients' && POST) return addClient(c, user);
    if ((r = m(/^\/admin\/clients\/(\d+)$/)) && GET) return adminClient(c, user, +r[1]);
    if ((r = m(/^\/admin\/clients\/(\d+)$/)) && POST) return updateClient(c, +r[1]);
    if ((r = m(/^\/admin\/clients\/(\d+)\/people$/)) && POST) return addPerson(c, user, +r[1]);

    if (path === '/admin/leads' && GET) return adminLeads(c, user);
    if (path === '/admin/leads' && POST) return addLead(c, user);
    if ((r = m(/^\/admin\/leads\/(\d+)$/)) && GET) return adminLead(c, user, +r[1]);
    if ((r = m(/^\/admin\/leads\/(\d+)$/)) && POST) return updateLead(c, user, +r[1]);
    if ((r = m(/^\/admin\/leads\/(\d+)\/next$/)) && POST) return setNextStep(c, +r[1]);
    if ((r = m(/^\/admin\/leads\/(\d+)\/events$/)) && POST) return logLeadEvent(c, user, +r[1]);
    if ((r = m(/^\/admin\/leads\/(\d+)\/status$/)) && POST) return setLeadStatus(c, +r[1]);
    if ((r = m(/^\/admin\/leads\/(\d+)\/delete$/)) && POST) return deleteLead(c, +r[1]);

    if (path === '/admin/stats' && GET) return statsPage(c.env, user, c.url).then((body) => page(body));
  }

  return page(v.notFoundPage(user), 404);
}

// ── Sign in ─────────────────────────────────────────────────────────

async function login(c: Ctx): Promise<Response> {
  const form = await c.req.formData();
  const email = field(form, 'email', 320).toLowerCase();
  if (!isEmail(email)) return page(v.loginPage("That doesn't look like an email address."), 400);

  await ensureAdmin(c.env, email);
  const user = await findUserByEmail(c.env, email);
  let devLink: string | undefined;

  // Same answer whether or not the address has an account, so nobody can find out who's a client.
  if (user) {
    const link = await createLoginLink(c.env, user.id);
    if (link) {
      if (c.env.DEV_SHOW_LOGIN_LINK === 'true') devLink = link;
      else await send(c, [{
        to: user.email,
        subject: 'Your sign-in link',
        heading: 'Your sign-in link',
        lines: [`Hi ${user.name.split(' ')[0]},`, 'Here is your link to sign in to the client portal. It works once, for the next 20 minutes.', "If you didn't ask for this, you can ignore this email."],
        button: { label: 'Sign in', url: link },
      }]);
    }
  }
  return page(v.checkEmailPage(devLink));
}

async function authenticate(c: Ctx): Promise<Response> {
  const form = await c.req.formData();
  const userId = await redeemToken(c.env, field(form, 'token', 200));
  if (!userId) return page(v.expiredPage(), 400);
  await c.env.DB.prepare('UPDATE users SET last_seen = ?2 WHERE id = ?1').bind(userId, Date.now()).run();
  return redirect('/', { 'Set-Cookie': await startSession(c.env, userId) });
}

// ── Client ──────────────────────────────────────────────────────────

async function dashboard(c: Ctx, user: User): Promise<Response> {
  const [rows, used, allowance] = await Promise.all([
    c.env.DB.prepare(`SELECT ${LIST_COLS} FROM requests r WHERE r.client_id = ?1 ORDER BY r.status = 'done', r.updated_at DESC`)
      .bind(user.client_id).all<v.RequestRow>(),
    minutesUsed(c.env, user.client_id!),
    c.env.DB.prepare('SELECT care_minutes AS n FROM clients WHERE id = ?1').bind(user.client_id).first<number>('n'),
  ]);
  return page(v.dashboardPage(user, rows.results, used, allowance ?? 0, flashFrom(c.url)));
}

async function createRequest(c: Ctx, user: User): Promise<Response> {
  if (user.is_admin || !user.client_id) return redirect('/admin');
  const form = await c.req.formData();
  const values = {
    title: field(form, 'title', 120),
    page: field(form, 'page', 200),
    body: field(form, 'body', 5000),
    urgency: (['low', 'normal', 'urgent'].includes(field(form, 'urgency', 10)) ? field(form, 'urgency', 10) : 'normal') as v.Urgency,
  };
  if (!values.title || !values.body) return page(v.newRequestPage(user, 'Please say what needs changing, and give me the details.', values), 400);

  const files = uploads(form);
  if (typeof files === 'string') return page(v.newRequestPage(user, files, values), 400);

  const now = Date.now();
  const reqRow = await c.env.DB.prepare(
    `INSERT INTO requests (client_id, created_by, title, page, urgency, status, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, 'new', ?6, ?6) RETURNING id`,
  ).bind(user.client_id, user.id, values.title, values.page || null, values.urgency, now).first<{ id: number }>();
  const id = reqRow!.id;
  const msgId = await insertMessage(c.env, id, user.id, values.body, now);
  await storeFiles(c.env, user.client_id, id, msgId, files);

  await send(c, [{
    to: c.env.ADMIN_EMAIL,
    subject: `${values.urgency === 'urgent' ? 'URGENT: ' : ''}New request from ${user.business}: ${values.title}`,
    heading: `${values.urgency === 'urgent' ? 'Urgent request' : 'New request'} from ${user.business}`,
    lines: [`${user.name} asked for a change.`],
    quote: { who: values.title, text: values.body },
    button: { label: 'Open the request', url: `${c.env.PORTAL_URL}/requests/${id}` },
  }]);
  return redirect(`/requests/${id}?flash=sent`);
}

async function showRequest(c: Ctx, user: User, id: number, error?: string): Promise<Response> {
  const req = await loadRequest(c.env, user, id);
  if (!req) return page(v.notFoundPage(user), 404);
  const [messages, attachments, time] = await Promise.all([
    c.env.DB.prepare(
      `SELECT m.id, m.body, m.created_at, u.name AS author_name, u.is_admin AS author_admin
         FROM messages m LEFT JOIN users u ON u.id = m.author_id
        WHERE m.request_id = ?1 ORDER BY m.created_at, m.id`,
    ).bind(id).all<v.MessageRow>(),
    c.env.DB.prepare(
      `SELECT a.id, a.message_id, a.filename, a.content_type, a.size
         FROM attachments a JOIN messages m ON m.id = a.message_id
        WHERE m.request_id = ?1 ORDER BY a.id`,
    ).bind(id).all<v.AttachmentRow>(),
    user.is_admin
      ? c.env.DB.prepare('SELECT id, minutes, note, logged_at FROM time_entries WHERE request_id = ?1 ORDER BY logged_at').bind(id).all<v.TimeRow>()
      : Promise.resolve({ results: [] as v.TimeRow[] }),
  ]);
  return page(v.requestPage({
    user, req, business: req.business ?? '', messages: messages.results, attachments: attachments.results,
    time: time.results, flash: flashFrom(c.url), error,
  }), error ? 400 : 200);
}

async function addMessage(c: Ctx, user: User, id: number): Promise<Response> {
  const req = await loadRequest(c.env, user, id);
  if (!req) return page(v.notFoundPage(user), 404);
  const form = await c.req.formData();
  const body = field(form, 'body', 5000);
  if (!body) return showRequest(c, user, id, 'Please write a message.');
  const files = uploads(form);
  if (typeof files === 'string') return showRequest(c, user, id, files);

  const now = Date.now();
  const msgId = await insertMessage(c.env, id, user.id, body, now);
  await storeFiles(c.env, req.client_id, id, msgId, files);
  // A client replying to a finished request reopens it.
  const reopen = !user.is_admin && req.status === 'done';
  await c.env.DB.prepare(`UPDATE requests SET updated_at = ?2${reopen ? ", status = 'new'" : ''} WHERE id = ?1`).bind(id, now).run();

  const link = { label: 'Open the request', url: `${c.env.PORTAL_URL}/requests/${id}` };
  await send(c, user.is_admin
    ? (await clientEmails(c.env, req.client_id)).map((to) => ({
        to, subject: `Simon replied: ${req.title}`, heading: 'Simon replied', lines: [`About your request: ${req.title}`], quote: { who: 'Simon', text: body }, button: link,
      }))
    : [{ to: c.env.ADMIN_EMAIL, subject: `${req.business} replied: ${req.title}`, heading: `${req.business} replied`, lines: [`About: ${req.title}`], quote: { who: user.name, text: body }, button: link }]);
  return redirect(`/requests/${id}?flash=message`);
}

async function file(c: Ctx, user: User, id: number): Promise<Response> {
  const a = await c.env.DB.prepare(
    `SELECT a.r2_key, a.filename, a.content_type, r.client_id
       FROM attachments a JOIN messages m ON m.id = a.message_id JOIN requests r ON r.id = m.request_id
      WHERE a.id = ?1`,
  ).bind(id).first<{ r2_key: string; filename: string; content_type: string; client_id: number }>();
  if (!a || (!user.is_admin && a.client_id !== user.client_id)) return page(v.notFoundPage(user), 404);
  const obj = await c.env.FILES.get(a.r2_key);
  if (!obj) return page(v.notFoundPage(user), 404);
  const inline = /^image\/|^application\/pdf$/.test(a.content_type);
  const safeName = a.filename.replace(/[^\w.\- ]+/g, '_');
  return new Response(obj.body, {
    headers: {
      'Content-Type': a.content_type,
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${safeName}"`,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}

// ── Admin ───────────────────────────────────────────────────────────

async function adminRequests(c: Ctx, user: User): Promise<Response> {
  const view = ['open', 'done', 'all'].includes(c.url.searchParams.get('view') ?? '') ? c.url.searchParams.get('view')! : 'open';
  const where = view === 'open' ? "WHERE r.status != 'done'" : view === 'done' ? "WHERE r.status = 'done'" : '';
  const [rows, counts] = await Promise.all([
    c.env.DB.prepare(
      `SELECT ${LIST_COLS}, c.business FROM requests r JOIN clients c ON c.id = r.client_id ${where}
        ORDER BY r.urgency = 'urgent' AND r.status != 'done' DESC, r.updated_at DESC LIMIT 200`,
    ).all<v.RequestRow>(),
    c.env.DB.prepare(
      `SELECT SUM(status != 'done') AS open, SUM(status = 'done') AS done, COUNT(*) AS "all" FROM requests`,
    ).first<Record<string, number>>(),
  ]);
  return page(v.adminRequestsPage(user, rows.results, view, counts ?? {}, flashFrom(c.url)));
}

async function setStatus(c: Ctx, user: User, id: number): Promise<Response> {
  const req = await loadRequest(c.env, user, id);
  if (!req) return page(v.notFoundPage(user), 404);
  const status = field(await c.req.formData(), 'status', 20) as v.Status;
  if (!['new', 'in_progress', 'done'].includes(status) || status === req.status) return redirect(`/requests/${id}`);
  await c.env.DB.prepare('UPDATE requests SET status = ?2, updated_at = ?3 WHERE id = ?1').bind(id, status, Date.now()).run();
  if (status !== 'new') {
    const done = status === 'done';
    await send(c, (await clientEmails(c.env, req.client_id)).map((to) => ({
      to,
      subject: `${done ? 'Done' : 'On it'}: ${req.title}`,
      heading: done ? 'All done' : "I'm on it",
      lines: [`Your request: ${req.title}`, done ? "It's done and live. Have a look, and reply if anything isn't quite right." : "I'm working on it now. I'll let you know when it's live."],
      button: { label: 'Open the request', url: `${c.env.PORTAL_URL}/requests/${id}` },
    })));
  }
  return redirect(`/requests/${id}?flash=status`);
}

async function logTime(c: Ctx, id: number): Promise<Response> {
  const form = await c.req.formData();
  const minutes = Math.round(Number(field(form, 'minutes_other', 4) || field(form, 'minutes', 4)));
  if (!(minutes > 0 && minutes <= 600)) return redirect(`/requests/${id}?flash=nominutes`);
  await c.env.DB.prepare('INSERT INTO time_entries (request_id, minutes, note, logged_at) VALUES (?1, ?2, ?3, ?4)')
    .bind(id, minutes, field(form, 'note', 200) || null, Date.now()).run();
  return redirect(`/requests/${id}?flash=time`);
}

async function addClient(c: Ctx, user: User): Promise<Response> {
  const form = await c.req.formData();
  const business = field(form, 'business', 120);
  const name = field(form, 'name', 80);
  const email = field(form, 'email', 320).toLowerCase();
  const care = careFrom(form);
  if (!business || !name || !isEmail(email)) return page(v.adminClientsPage(user, await clientRows(c.env), undefined, 'Business, name and a valid email are needed.'), 400);
  if (await findUserByEmail(c.env, email)) return page(v.adminClientsPage(user, await clientRows(c.env), undefined, 'Someone already uses that email.'), 400);

  const now = Date.now();
  const client = await c.env.DB.prepare('INSERT INTO clients (business, website, care_minutes, created_at) VALUES (?1, ?2, ?3, ?4) RETURNING id')
    .bind(business, cleanUrl(field(form, 'website', 200)), care, now).first<{ id: number }>();
  await c.env.DB.prepare('INSERT INTO users (client_id, name, email, created_at) VALUES (?1, ?2, ?3, ?4)').bind(client!.id, name, email, now).run();
  if (form.get('invite')) await invite(c, name, email, business);
  return redirect(`/admin/clients/${client!.id}?flash=client`);
}

async function adminClient(c: Ctx, user: User, id: number, error?: string): Promise<Response> {
  const client = (await clientRows(c.env, id))[0];
  if (!client) return page(v.notFoundPage(user), 404);
  const [people, rows] = await Promise.all([
    c.env.DB.prepare('SELECT id, name, email, last_seen FROM users WHERE client_id = ?1 ORDER BY name').bind(id).all<v.PersonRow>(),
    c.env.DB.prepare(`SELECT ${LIST_COLS} FROM requests r WHERE r.client_id = ?1 ORDER BY r.updated_at DESC`).bind(id).all<v.RequestRow>(),
  ]);
  return page(v.adminClientPage(user, client, people.results, rows.results, flashFrom(c.url), error), error ? 400 : 200);
}

async function updateClient(c: Ctx, id: number): Promise<Response> {
  const form = await c.req.formData();
  const care = careFrom(form);
  await c.env.DB.prepare('UPDATE clients SET care_minutes = ?2, website = ?3 WHERE id = ?1').bind(id, care, cleanUrl(field(form, 'website', 200))).run();
  return redirect(`/admin/clients/${id}?flash=saved`);
}

async function addPerson(c: Ctx, user: User, id: number): Promise<Response> {
  const form = await c.req.formData();
  const name = field(form, 'name', 80);
  const email = field(form, 'email', 320).toLowerCase();
  if (!name || !isEmail(email)) return adminClient(c, user, id, 'A name and a valid email are needed.');
  if (await findUserByEmail(c.env, email)) return adminClient(c, user, id, 'Someone already uses that email.');
  const client = await c.env.DB.prepare('SELECT business FROM clients WHERE id = ?1').bind(id).first<{ business: string }>();
  if (!client) return page(v.notFoundPage(user), 404);
  await c.env.DB.prepare('INSERT INTO users (client_id, name, email, created_at) VALUES (?1, ?2, ?3, ?4)').bind(id, name, email, Date.now()).run();
  if (form.get('invite')) await invite(c, name, email, client.business);
  return redirect(`/admin/clients/${id}?flash=person`);
}

// ── Admin: leads ────────────────────────────────────────────────────

const ACTIVE_SQL = `('to_contact', 'contacted', 'replied', 'interested')`;
const LEAD_COLS = `l.*, (SELECT MAX(e.at) FROM lead_events e WHERE e.lead_id = l.id AND e.kind IN ('sent', 'call', 'reply')) AS last_touch`;

/** Which leads each filter shows. `?1` is the start of tomorrow, so "due" means today or late. */
const LEAD_VIEWS: Record<lv.LeadView, { where: string; order: string }> = {
  due: { where: `status IN ${ACTIVE_SQL} AND next_date IS NOT NULL AND next_date < ?1`, order: 'next_date, business' },
  talking: { where: `status IN ('replied', 'interested')`, order: 'COALESCE(next_date, 9e15), updated_at DESC' },
  waiting: { where: `status = 'contacted' AND (next_date IS NULL OR next_date >= ?1)`, order: 'COALESCE(next_date, 9e15), business' },
  to_contact: { where: `status = 'to_contact'`, order: 'COALESCE(next_date, 9e15), business' },
  won: { where: `status = 'won'`, order: 'updated_at DESC' },
  closed: { where: `status IN ('declined', 'do_not_contact')`, order: 'updated_at DESC' },
  all: { where: '1 = 1', order: 'business COLLATE NOCASE' },
};

async function adminLeads(c: Ctx, user: User, error?: string): Promise<Response> {
  const asked = c.url.searchParams.get('view') as lv.LeadView | null;
  const tomorrow = addDays(Date.now(), 1);
  const counts = await leadCounts(c.env, tomorrow);
  // With nothing due, open on whatever's most useful instead of an empty list.
  const view: lv.LeadView = asked && asked in LEAD_VIEWS ? asked
    : counts.view_due ? 'due' : counts.view_talking ? 'talking' : counts.view_waiting ? 'waiting' : 'all';
  // Every list comes in one go, so switching between them on the page is instant.
  const names = Object.keys(LEAD_VIEWS) as lv.LeadView[];
  const results = await c.env.DB.batch(names.map((name) => {
    const { where, order } = LEAD_VIEWS[name];
    return c.env.DB.prepare(`SELECT ${LEAD_COLS} FROM leads l WHERE ${where} ORDER BY ${order} LIMIT 500`)
      .bind(...(where.includes('?1') ? [tomorrow] : []));
  }));
  const lists = Object.fromEntries(names.map((name, i) => [name, results[i].results as lv.LeadRow[]])) as Record<lv.LeadView, lv.LeadRow[]>;
  return page(lv.leadsPage({ user, lists, view, counts, flash: flashFrom(c.url), error }), error ? 400 : 200);
}

async function leadCounts(env: Env, tomorrow: number): Promise<lv.LeadCounts> {
  const views = Object.entries(LEAD_VIEWS).map(([name, { where }]) => `SUM(CASE WHEN ${where} THEN 1 ELSE 0 END) AS view_${name}`).join(',\n');
  const row = await env.DB.prepare(
    `SELECT
       SUM(status != 'to_contact') AS contacted,
       SUM(status IN ('replied', 'interested', 'won') OR EXISTS (SELECT 1 FROM lead_events e WHERE e.lead_id = leads.id AND e.kind = 'reply')) AS replied,
       SUM(status = 'interested') AS interested,
       SUM(status = 'won') AS won,
       ${views}
     FROM leads`,
  ).bind(tomorrow).first<lv.LeadCounts>();
  const counts = Object.fromEntries(Object.entries(row ?? {}).map(([k, n]) => [k, Number(n) || 0]));
  counts.due = counts.view_due ?? 0;
  return counts;
}

function leadValues(form: FormData) {
  const channel = field(form, 'channel', 20) as lv.Channel;
  return {
    business: field(form, 'business', 120),
    contact: field(form, 'contact', 80) || null,
    email: field(form, 'email', 320).toLowerCase() || null,
    phone: field(form, 'phone', 40) || null,
    website: cleanUrl(field(form, 'website', 200)),
    town: field(form, 'town', 80) || null,
    channel: lv.CHANNELS.includes(channel) ? channel : 'email',
    notes: field(form, 'notes', 2000) || null,
  };
}

async function addLead(c: Ctx, user: User): Promise<Response> {
  const form = await c.req.formData();
  const l = leadValues(form);
  if (!l.business) return adminLeads(c, user, 'Give the business a name.');
  if (l.email && !isEmail(l.email)) return adminLeads(c, user, "That email address doesn't look right.");
  const now = Date.now();
  const contacted = !!form.get('contacted_today');
  const row = await c.env.DB.prepare(
    `INSERT INTO leads (business, contact, email, phone, website, town, channel, status, next_date, next_action, notes, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12) RETURNING id`,
  ).bind(l.business, l.contact, l.email, l.phone, l.website, l.town, l.channel,
    contacted ? 'contacted' : 'to_contact', contacted ? addDays(now, 14) : null, contacted ? 'Follow up' : null, l.notes, now,
  ).first<{ id: number }>();
  if (contacted) await addLeadEvent(c.env, row!.id, 'sent', null, now);
  return redirect(`/admin/leads/${row!.id}?flash=lead_added`);
}

async function loadLead(env: Env, id: number): Promise<lv.LeadRow | null> {
  return env.DB.prepare('SELECT * FROM leads WHERE id = ?1').bind(id).first<lv.LeadRow>();
}

async function adminLead(c: Ctx, user: User, id: number, error?: string): Promise<Response> {
  const lead = await loadLead(c.env, id);
  if (!lead) return page(v.notFoundPage(user), 404);
  const events = await c.env.DB.prepare('SELECT id, kind, body, at FROM lead_events WHERE lead_id = ?1 ORDER BY at DESC, id DESC')
    .bind(id).all<lv.EventRow>();
  return page(lv.leadPage({ user, lead, events: events.results, flash: flashFrom(c.url), error }), error ? 400 : 200);
}

async function updateLead(c: Ctx, user: User, id: number): Promise<Response> {
  const l = leadValues(await c.req.formData());
  if (!l.business) return adminLead(c, user, id, 'Give the business a name.');
  if (l.email && !isEmail(l.email)) return adminLead(c, user, id, "That email address doesn't look right.");
  await c.env.DB.prepare(
    `UPDATE leads SET business = ?2, contact = ?3, email = ?4, phone = ?5, website = ?6, town = ?7, channel = ?8, notes = ?9, updated_at = ?10 WHERE id = ?1`,
  ).bind(id, l.business, l.contact, l.email, l.phone, l.website, l.town, l.channel, l.notes, Date.now()).run();
  return redirect(`/admin/leads/${id}?flash=saved`);
}

async function setNextStep(c: Ctx, id: number): Promise<Response> {
  const form = await c.req.formData();
  const lead = await loadLead(c.env, id);
  if (!lead) return redirect('/admin/leads');
  if (form.get('clear')) {
    await c.env.DB.prepare('UPDATE leads SET next_date = NULL, next_action = NULL, updated_at = ?2 WHERE id = ?1').bind(id, Date.now()).run();
    return redirect(`/admin/leads/${id}?flash=next_cleared`);
  }
  const inDays = Number(field(form, 'in_days', 3));
  const date = inDays > 0 ? addDays(Date.now(), Math.min(inDays, 365)) : fromIsoDay(field(form, 'date', 10));
  if (!date) return redirect(`/admin/leads/${id}?flash=nodate`);
  const action = field(form, 'action', 120) || lead.next_action || 'Follow up';
  await c.env.DB.prepare('UPDATE leads SET next_date = ?2, next_action = ?3, updated_at = ?4 WHERE id = ?1').bind(id, date, action, Date.now()).run();
  return redirect(`/admin/leads/${id}?flash=next_set`);
}

async function logLeadEvent(c: Ctx, user: User, id: number): Promise<Response> {
  const form = await c.req.formData();
  const lead = await loadLead(c.env, id);
  if (!lead) return page(v.notFoundPage(user), 404);
  const kind = field(form, 'kind', 10) as lv.EventKind;
  if (!lv.EVENT_KINDS.includes(kind)) return adminLead(c, user, id, 'Pick what happened.');
  const body = field(form, 'body', 2000) || null;
  if (kind === 'note' && !body) return adminLead(c, user, id, 'Write the note first.');

  // Today keeps the time it was logged; an earlier day is placed at midday.
  const dateStr = field(form, 'date', 10);
  const now = Date.now();
  const day = fromIsoDay(dateStr);
  const at = !day || dateStr === isoDay(now) ? now : Math.min(day + 12 * 3_600_000, now);
  await addLeadEvent(c.env, id, kind, body, at);

  // Keep the status and next step in line with what just happened.
  let status = lead.status;
  let next: [number | null, string | null] = [lead.next_date, lead.next_action];
  const active = lv.ACTIVE.includes(status);
  if ((kind === 'sent' || kind === 'call') && status === 'to_contact') status = 'contacted';
  if (kind === 'sent' && active) next = [addDays(at, 14), 'Follow up'];
  if (kind === 'reply' && (status === 'to_contact' || status === 'contacted')) status = 'replied';
  if (kind === 'reply' && active) next = [dayStart(now), 'Reply to them'];
  if (status !== lead.status) await addLeadEvent(c.env, id, 'status', `${lv.STATUS[lead.status].label} → ${lv.STATUS[status].label}`, at);
  await c.env.DB.prepare('UPDATE leads SET status = ?2, next_date = ?3, next_action = ?4, updated_at = ?5 WHERE id = ?1')
    .bind(id, status, next[0], next[1], now).run();
  return redirect(`/admin/leads/${id}?flash=logged`);
}

async function setLeadStatus(c: Ctx, id: number): Promise<Response> {
  const status = field(await c.req.formData(), 'status', 20) as lv.LeadStatus;
  const lead = await loadLead(c.env, id);
  if (!lead || !lv.LEAD_STATUSES.includes(status) || status === lead.status) return redirect(`/admin/leads/${id}`);
  const now = Date.now();
  await addLeadEvent(c.env, id, 'status', `${lv.STATUS[lead.status].label} → ${lv.STATUS[status].label}`, now);
  // Won or closed: nothing left to chase.
  const closed = !lv.ACTIVE.includes(status);
  await c.env.DB.prepare(`UPDATE leads SET status = ?2, updated_at = ?3${closed ? ', next_date = NULL, next_action = NULL' : ''} WHERE id = ?1`)
    .bind(id, status, now).run();
  return redirect(`/admin/leads/${id}?flash=status`);
}

async function deleteLead(c: Ctx, id: number): Promise<Response> {
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM lead_events WHERE lead_id = ?1').bind(id),
    c.env.DB.prepare('DELETE FROM leads WHERE id = ?1').bind(id),
  ]);
  return redirect('/admin/leads?view=all&flash=lead_deleted');
}

async function addLeadEvent(env: Env, leadId: number, kind: lv.EventKind, body: string | null, at: number): Promise<void> {
  await env.DB.prepare('INSERT INTO lead_events (lead_id, kind, body, at) VALUES (?1, ?2, ?3, ?4)').bind(leadId, kind, body, at).run();
}

// ── Helpers ─────────────────────────────────────────────────────────

async function loadRequest(env: Env, user: User, id: number) {
  const req = await env.DB.prepare('SELECT r.*, c.business FROM requests r JOIN clients c ON c.id = r.client_id WHERE r.id = ?1')
    .bind(id).first<v.RequestRow>();
  // Clients only ever see their own business's requests.
  if (!req || (!user.is_admin && req.client_id !== user.client_id)) return null;
  return req;
}

async function insertMessage(env: Env, requestId: number, authorId: number, body: string, now: number): Promise<number> {
  const row = await env.DB.prepare('INSERT INTO messages (request_id, author_id, body, created_at) VALUES (?1, ?2, ?3, ?4) RETURNING id')
    .bind(requestId, authorId, body, now).first<{ id: number }>();
  return row!.id;
}

function uploads(form: FormData): File[] | string {
  const files = form.getAll('files').filter((f): f is File => typeof f !== 'string' && f.size > 0);
  if (files.length > MAX_FILES) return `Up to ${MAX_FILES} files at a time, please.`;
  for (const f of files) {
    if (f.size > MAX_FILE_BYTES) return `${f.name} is over 10 MB. Could you send a smaller version?`;
    if (!FILE_TYPES.test(f.type)) return `${f.name} isn't a type I can take. Images, PDFs and documents are fine.`;
  }
  return files;
}

async function storeFiles(env: Env, clientId: number, requestId: number, messageId: number, files: File[]): Promise<void> {
  for (const f of files) {
    const key = `${clientId}/${requestId}/${crypto.randomUUID()}`;
    await env.FILES.put(key, f.stream(), { httpMetadata: { contentType: f.type } });
    await env.DB.prepare('INSERT INTO attachments (message_id, r2_key, filename, content_type, size, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
      .bind(messageId, key, f.name.slice(0, 200), f.type, f.size, Date.now()).run();
  }
}

async function minutesUsed(env: Env, clientId: number): Promise<number> {
  const row = await env.DB.prepare(
    'SELECT COALESCE(SUM(t.minutes), 0) AS n FROM time_entries t JOIN requests r ON r.id = t.request_id WHERE r.client_id = ?1 AND t.logged_at >= ?2',
  ).bind(clientId, monthStart()).first<{ n: number }>();
  return row?.n ?? 0;
}

async function clientRows(env: Env, id?: number): Promise<v.ClientRow[]> {
  const rows = await env.DB.prepare(
    `SELECT c.id, c.business, c.website, c.care_minutes,
            (SELECT COALESCE(SUM(t.minutes), 0) FROM time_entries t JOIN requests r ON r.id = t.request_id
              WHERE r.client_id = c.id AND t.logged_at >= ?1) AS used,
            (SELECT COUNT(*) FROM requests r WHERE r.client_id = c.id AND r.status != 'done') AS open,
            (SELECT GROUP_CONCAT(name, ', ') FROM users u WHERE u.client_id = c.id) AS people
       FROM clients c ${id ? 'WHERE c.id = ?2' : ''} ORDER BY c.business COLLATE NOCASE`,
  ).bind(...(id ? [monthStart(), id] : [monthStart()])).all<v.ClientRow>();
  return rows.results;
}

async function clientEmails(env: Env, clientId: number): Promise<string[]> {
  const rows = await env.DB.prepare('SELECT email FROM users WHERE client_id = ?1').bind(clientId).all<{ email: string }>();
  return rows.results.map((r) => r.email);
}

async function invite(c: Ctx, name: string, email: string, business: string): Promise<void> {
  await send(c, [{
    to: email,
    subject: 'Your client portal is ready',
    heading: 'Your client portal is ready',
    lines: [
      `Hi ${name.split(' ')[0]},`,
      `I've set up a client portal for ${business}. It's where you can ask me for changes to your website, send photos, and see when things are done.`,
      `To sign in, go to the portal and enter this email address (${email}). You'll get a link, no password needed.`,
    ],
    button: { label: 'Open the portal', url: `${c.env.PORTAL_URL}/login` },
  }]);
}

/** Queue emails, then send them straight away without making the person wait. */
async function send(c: Ctx, mails: Parameters<typeof queue>[1]): Promise<void> {
  const ids = await queue(c.env, mails.filter((m) => m.to));
  if (ids.length) c.exec.waitUntil(flush(c.env, ids));
}

/** Care minutes a month from a form. Ticking "Unlimited" stores -1. */
function careFrom(form: FormData): number {
  if (form.get('unlimited')) return UNLIMITED;
  return Math.max(0, Math.min(600, Math.round(Number(field(form, 'care_minutes', 4)) || 0)));
}

function cleanUrl(s: string): string | null {
  if (!s) return null;
  const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try { return new URL(withScheme).toString(); } catch { return null; }
}

const FLASH: Record<string, string> = {
  sent: "Thanks, that's with me. You'll get an email when I reply.",
  message: 'Message sent.',
  status: 'Status updated.',
  time: 'Time logged.',
  client: 'Client added.',
  person: 'Person added.',
  saved: 'Saved.',
  nominutes: 'Pick how many minutes first.',
  lead_added: 'Lead added.',
  lead_deleted: 'Lead deleted.',
  logged: 'Logged.',
  next_set: 'Next step set.',
  next_cleared: 'Next step cleared.',
  nodate: 'Pick a date first.',
};
const flashFrom = (url: URL) => FLASH[url.searchParams.get('flash') ?? ''];

function sameOrigin(req: Request, url: URL): boolean {
  const origin = req.headers.get('Origin');
  if (origin) return origin === url.origin;
  const referer = req.headers.get('Referer');
  return !!referer && new URL(referer).origin === url.origin;
}

const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' blob:; style-src 'self'; script-src 'self'; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000',
  'Cache-Control': 'no-store',
};

function page(body: Html, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(toString(body), {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', ...SECURITY_HEADERS, ...extra },
  });
}

function redirect(location: string, extra: Record<string, string> = {}): Response {
  return new Response(null, { status: 303, headers: { Location: location, ...SECURITY_HEADERS, ...extra } });
}

function text(body: string, status: number): Response {
  return new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS } });
}
