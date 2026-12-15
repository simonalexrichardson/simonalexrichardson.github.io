# Client portal

portal.simonrichardson.dev: clients sign in with an emailed link (no passwords), ask for changes,
send photos and files, and talk to Simon. Simon sees every request, replies, sets the status and
logs care time against each client's monthly allowance.

One Cloudflare Worker, with:

| Binding | What it is |
|---|---|
| `DB` | D1 database `portal`: clients, people, requests, messages, time, sessions, email outbox |
| `FILES` | R2 bucket `portal-files`: uploaded photos and documents |
| `EMAIL` | Cloudflare Email Sending, from `portal@simonrichardson.dev` |
| cron `*/5 * * * *` | Retries any email that didn't send first time |

Pages are rendered on the server. There is no JavaScript in the browser.

## First-time setup

Run these in this folder (`portal/`). Your Node version is fine for this wrangler version.

```sh
npm install
npx wrangler login
npx wrangler email sending enable simonrichardson.dev   # adds the DNS records for sending
npx wrangler secret put ADMIN_EMAIL                      # your own address: signing in with it makes you admin
npm run deploy                                           # creates the D1 database and R2 bucket on first deploy
npm run db:remote                                        # creates the tables
```

Then go to https://portal.simonrichardson.dev, sign in with your ADMIN_EMAIL, and add your first
client under **Clients**. Tick "Email them an invite" and they get a link to sign in.

## Day to day

From the browser: **Requests** lists everything open, urgent first. Open one to reply, change its
status or log time. Clients get an email when you reply or change the status, and you get one
when they ask for something or reply.

From the terminal:

```sh
npm run requests -- list                  # open requests
npm run requests -- list --all
npm run requests -- show 12               # the whole conversation, with links to files
npm run requests -- reply 12 "Done, have a look"
npm run requests -- status 12 done        # new | in_progress | done
npm run requests -- time 12 15 "Menu prices"
```

Replies and status changes from the terminal are emailed by the cron within five minutes.

## Local development

```sh
npm run db:local
npm run dev            # http://localhost:8788
```

`.dev.vars` (not committed) holds local settings. With `DEV_SHOW_LOGIN_LINK=true` no email is
sent: the sign-in link shows on screen. Sign in as `admin@example.test` to be admin locally.
Add `--local` to any `npm run requests` command to use the local database.

## How it keeps things safe

- Sign-in links work once, for 20 minutes, and only their SHA-256 hash is stored. Opening the
  link shows a button; signing in needs a click, so email scanners can't use the link up.
- Five links an hour per person. The sign-in page gives the same answer for any address, so
  nobody can find out who your clients are.
- Sessions last 30 days in an HttpOnly, Secure, SameSite cookie. Only the hash is stored.
- Every form checks it came from the portal itself. Strict Content-Security-Policy, no scripts,
  no caching, `noindex`.
- Clients only ever see their own business's requests and files. Files are checked on every
  download and served sandboxed.
- Uploads: up to 5 files of 10 MB each; images, PDF, Word and text only.
