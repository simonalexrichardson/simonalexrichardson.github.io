// Admin: visits to the sites on the Cloudflare account (simonrichardson.dev first, then client
// sites), from Cloudflare Web Analytics (no cookies, no tracking). One site at a time.
// Needs CF_ANALYTICS_TOKEN (an API token with Account Analytics: Read) and CF_ACCOUNT_ID.

import { html, type Html } from './html';
import type { User } from './auth';
import { icon, type IconName } from './icons';
import { empty, head, page, sectionHead } from './views';

type StatsEnv = Env & { CF_ANALYTICS_TOKEN?: string; CF_ACCOUNT_ID?: string; CF_SITE_TAG?: string };

type Group<D> = { count: number; sum?: { visits: number }; dimensions: D };
type StatsData = {
  total: Group<Record<string, never>>[];
  days: Group<{ date: string }>[];
  pages: Group<{ requestPath: string }>[];
  referrers: Group<{ refererHost: string }>[];
  countries: Group<{ countryName: string }>[];
  devices: Group<{ deviceType: string }>[];
};

const RANGES = [[7, '7 days'], [30, '30 days']] as const;

const GQL = 'https://api.cloudflare.com/client/v4/graphql';

async function gql<T>(token: string, query: string, variables: Record<string, string>): Promise<T> {
  const res = await fetch(GQL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token.trim()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const body = (await res.json().catch(() => null)) as { data?: T; errors?: { message: string }[] } | null;
  if (!res.ok || !body || body.errors?.length || !body.data) {
    throw new Error(body?.errors?.map((e) => e.message).join('; ') || `Cloudflare said ${res.status}`);
  }
  return body.data;
}

type Site = { tag: string; host: string; views: number };

const bareHost = (h: string) => h.toLowerCase().replace(/^www\./, '');

/** Every site on the account with visits in the last 30 days, named by its busiest address. */
async function listSites(env: StatsEnv): Promise<Site[]> {
  const end = new Date();
  const start = new Date(end.getTime() - 30 * 86_400_000);
  const data = await gql<{ viewer: { accounts: { sites: Group<{ siteTag: string; requestHost: string }>[] }[] } }>(env.CF_ANALYTICS_TOKEN!, `
    query Sites($account: string!, $start: Time!, $end: Time!) { viewer { accounts(filter: { accountTag: $account }) {
      sites: rumPageloadEventsAdaptiveGroups(limit: 100, filter: { datetime_geq: $start, datetime_lt: $end }, orderBy: [count_DESC]) { count dimensions { siteTag requestHost } }
    } } }`, { account: env.CF_ACCOUNT_ID!, start: start.toISOString(), end: end.toISOString() });
  const byTag = new Map<string, Site>();
  for (const g of data.viewer.accounts[0]?.sites ?? []) {
    const { siteTag: tag, requestHost } = g.dimensions;
    const had = byTag.get(tag);
    if (had) had.views += g.count; // rows come busiest first, so the first host seen names the site
    else byTag.set(tag, { tag, host: bareHost(requestHost || 'Unnamed site'), views: g.count });
  }
  return [...byTag.values()];
}

async function load(env: StatsEnv, days: number, tag: string): Promise<StatsData | null> {
  const end = new Date();
  const start = new Date(end.getTime() - days * 86_400_000);
  const vars = { account: env.CF_ACCOUNT_ID!, start: start.toISOString(), end: end.toISOString() };
  const f = '{ siteTag: $tag, datetime_geq: $start, datetime_lt: $end }';
  const data = await gql<{ viewer: { accounts: StatsData[] } }>(env.CF_ANALYTICS_TOKEN!, `
    query Stats($account: string!, $tag: string!, $start: Time!, $end: Time!) { viewer { accounts(filter: { accountTag: $account }) {
      total: rumPageloadEventsAdaptiveGroups(limit: 1, filter: ${f}) { count sum { visits } }
      days: rumPageloadEventsAdaptiveGroups(limit: 100, filter: ${f}, orderBy: [date_ASC]) { count sum { visits } dimensions { date } }
      pages: rumPageloadEventsAdaptiveGroups(limit: 10, filter: ${f}, orderBy: [count_DESC]) { count dimensions { requestPath } }
      referrers: rumPageloadEventsAdaptiveGroups(limit: 8, filter: ${f}, orderBy: [count_DESC]) { count dimensions { refererHost } }
      countries: rumPageloadEventsAdaptiveGroups(limit: 6, filter: ${f}, orderBy: [count_DESC]) { count dimensions { countryName } }
      devices: rumPageloadEventsAdaptiveGroups(limit: 4, filter: ${f}, orderBy: [count_DESC]) { count dimensions { deviceType } }
    } } }`, { ...vars, tag });
  return data.viewer.accounts[0] ?? null;
}

/** Every day in the range, including ones with no visits, oldest first. */
function fillDays(rows: StatsData['days'], days: number): { date: string; visits: number; views: number }[] {
  const byDate = new Map(rows.map((r) => [r.dimensions.date, r]));
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    const r = byDate.get(date);
    out.push({ date, visits: r?.sum?.visits ?? 0, views: r?.count ?? 0 });
  }
  return out;
}

const shortDay = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));

function chart(days: { date: string; visits: number; views: number }[]): Html {
  const max = Math.max(1, ...days.map((d) => d.visits));
  const w = 100 / days.length;
  return html`
<figure class="chart">
  <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="Visits each day">
    ${days.map((d, i) => {
      const h = (d.visits / max) * 38;
      return html`<rect class="chart__bar${i === days.length - 1 ? ' chart__bar--today' : ''}" x="${(i * w + w * 0.15).toFixed(2)}" y="${(40 - h).toFixed(2)}" width="${(w * 0.7).toFixed(2)}" height="${Math.max(h, 0.4).toFixed(2)}"><title>${shortDay(d.date)}: ${d.visits} visits, ${d.views} page views</title></rect>`;
    })}
  </svg>
  <figcaption class="chart__axis"><span>${shortDay(days[0].date)}</span><span>Busiest day: ${max} ${max === 1 ? 'visit' : 'visits'}</span><span>Today</span></figcaption>
</figure>`;
}

function bars(title: string, ic: IconName, rows: { label: string; n: number }[]): Html {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return html`
<section class="breakdown">
  <h2 class="h2">${icon(ic)}${title}</h2>
  ${rows.length ? html`<ul class="breakdown__list" role="list">${rows.map((r) => html`
    <li><span class="breakdown__label">${r.label}</span><b>${r.n}</b><svg class="breakdown__bar" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect class="breakdown__track" width="100" height="4"/><rect class="breakdown__fill" width="${Math.max(1, Math.round((r.n / max) * 100))}" height="4"/></svg></li>`)}</ul>`
    : html`<p class="hint">Nothing yet.</p>`}
</section>`;
}

const DEVICE: Record<string, string> = { desktop: 'Computer', mobile: 'Phone', tablet: 'Tablet' };

function setupCard(): Html {
  return html`
<section class="card setup">
  <p class="eyebrow">One-time setup</p>
  <h2 class="h2">Connect Cloudflare Web Analytics</h2>
  <ol>
    <li>In Cloudflare, go to <b>My Profile → API Tokens → Create Token → Create Custom Token</b>.</li>
    <li>Give it one permission: <b>Account · Account Analytics · Read</b>. Create it and copy the token.</li>
    <li>In the <code>portal</code> folder run <code>npx wrangler secret put CF_ANALYTICS_TOKEN</code> and paste it. For local testing, add <code>CF_ANALYTICS_TOKEN=...</code> to <code>portal/.dev.vars</code> instead.</li>
  </ol>
  <p class="hint">The token can only read visit counts. It can't change anything.</p>
</section>`;
}

export async function statsPage(env: StatsEnv, user: User, url: URL): Promise<Html> {
  const asked = Number(url.searchParams.get('days'));
  const days = RANGES.some(([n]) => n === asked) ? asked : 30;
  const mine = bareHost(new URL(env.SITE_URL).host);
  if (!env.CF_ANALYTICS_TOKEN || !env.CF_ACCOUNT_ID) return page({ title: 'Stats', user, active: 'stats', body: html`${head('Admin', 'Website stats', 'Visits to your sites, counted without cookies.')}${setupCard()}` });

  let data: StatsData | null = null;
  let problem = '';
  let sites: Site[] = [];
  let site: Site | undefined;
  try {
    sites = await listSites(env);
    // Yours first, then the rest busiest first.
    sites.sort((a, b) => Number(b.host === mine) - Number(a.host === mine) || b.views - a.views);
    const askedHost = url.searchParams.get('site');
    site = sites.find((s) => s.host === askedHost)
      ?? (env.CF_SITE_TAG ? sites.find((s) => s.tag === env.CF_SITE_TAG) : undefined)
      ?? sites[0];
    if (site) data = await load(env, days, site.tag);
  } catch (err) {
    problem = err instanceof Error ? err.message : String(err);
    console.error('Stats failed:', problem);
  }

  const q = (s: Site | undefined, d: number) => `/admin/stats?${s ? `site=${encodeURIComponent(s.host)}&` : ''}days=${d}`;
  const top = head('Admin', 'Website stats', site
    ? html`Visits to <a href="https://${site.host}" target="_blank" rel="noopener">${site.host}</a>, counted without cookies.`
    : 'Visits to your sites, counted without cookies.');
  const picker = sites.length > 1 ? html`<nav class="segment segment--scroll" aria-label="Site">${sites.map((s) => html`
  <a href="${q(s, days)}"${s === site ? html` aria-current="page"` : ''}>${s.host}</a>`)}</nav>` : '';
  const nav = html`${picker}<nav class="segment segment--two" aria-label="Range">${RANGES.map(([n, label]) => html`
  <a href="${q(site, n)}"${n === days ? html` aria-current="page"` : ''}>${label}</a>`)}</nav>`;

  if (problem) return page({ title: 'Stats', user, active: 'stats', body: html`${top}
<p class="error" role="alert">Couldn't get the numbers from Cloudflare: ${problem}</p>
<p class="hint">If it mentions permissions, check the token has Account Analytics: Read.</p>` });
  if (!data) return page({ title: 'Stats', user, active: 'stats', body: html`${top}${nav}${empty('No visits recorded in this range yet.')}` });

  const visits = data.total[0]?.sum?.visits ?? 0;
  const views = data.total[0]?.count ?? 0;
  const phones = data.devices.find((d) => d.dimensions.deviceType === 'mobile')?.count ?? 0;
  const tiles: [string, string | number, string, IconName][] = [
    ['Visits', visits, `last ${days} days`, 'users'],
    ['Page views', views, visits ? `${(views / visits).toFixed(1)} per visit` : '', 'eye'],
    ['On phones', views ? `${Math.round((phones / views) * 100)}%` : '0%', 'of page views', 'phone'],
    ['Top page', data.pages[0]?.dimensions.requestPath ?? 'None', data.pages[0] ? `${data.pages[0].count} views` : '', 'trending-up'],
  ];

  return page({
    title: 'Stats', user, active: 'stats',
    body: html`
${top}
${nav}
<ul class="stats" role="list">${tiles.map(([label, n, sub, ic]) => html`
  <li class="stat"><span class="stat__label">${icon(ic)}${label}</span><b class="stat__num${typeof n === 'string' && n.length > 8 ? ' stat__num--text' : ''}">${n}</b><span class="stat__sub">${sub}</span></li>`)}</ul>
<section class="section">
  ${sectionHead('Visits each day')}
  ${chart(fillDays(data.days, days))}
</section>
<div class="breakdowns">
  ${bars('Pages', 'file-text', data.pages.map((p) => ({ label: p.dimensions.requestPath, n: p.count })))}
  ${bars('Where they came from', 'globe', data.referrers.map((r) => ({ label: r.dimensions.refererHost || 'Typed in or bookmarked', n: r.count })))}
  ${bars('Countries', 'globe', data.countries.map((r) => ({ label: r.dimensions.countryName || 'Unknown', n: r.count })))}
  ${bars('Devices', 'phone', data.devices.map((r) => ({ label: DEVICE[r.dimensions.deviceType] ?? r.dimensions.deviceType, n: r.count })))}
</div>
<p class="hint hint--center">Numbers come from Cloudflare Web Analytics and can lag by a few minutes. Your own visits from home aren't counted on any of these sites (your Pi-hole blocks the counter).</p>`,
  });
}
