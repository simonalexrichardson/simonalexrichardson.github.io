# Contact form worker

Cloudflare Worker that accepts POSTs from the `/contact` form on `simonrichardson.dev` and forwards them to email via the Resend API. The hidden `form` field says which one it is. The endpoint URL lives in `src/config/site.ts`.

## One-time setup

### 1. Resend

1. Sign up at [resend.com](https://resend.com) using your personal email address.
2. **API Keys → Create API Key** with **Sending access**. Copy the key — only shown once.

The Worker sends `from: onboarding@resend.dev` (Resend's shared address that works without domain verification) to the account's own email, which Resend allows in this restricted form. If you ever want emails to come from `enquiries@simonrichardson.dev` instead, you'll need to add and verify the domain in Resend (a few `TXT` records into Cloudflare DNS) and update `FROM_EMAIL` in `wrangler.toml`.

### 2. Worker deploy

```sh
cd worker
npm install
npx wrangler login           # opens browser, auth with Cloudflare
npx wrangler secret put RESEND_API_KEY
# paste the Resend key when prompted
npx wrangler deploy
```

Wrangler prints the deployed URL, e.g. `https://simonrichardson-contact.<your-subdomain>.workers.dev`.

### 3. Custom domain (optional but recommended)

To call the worker from `https://contact.simonrichardson.dev/` instead of the workers.dev URL:

1. Cloudflare dashboard → **Workers & Pages → simonrichardson-contact → Settings → Domains & Routes → Add Custom Domain**
2. Enter `contact.simonrichardson.dev` — Cloudflare adds the DNS record automatically.
3. Update the `fetch` URL in [src/components/Contact.astro](../src/components/Contact.astro) to `https://contact.simonrichardson.dev/`.

### 4. Turnstile (spam check)

Cloudflare Turnstile checks a person sent the form. It's off until both keys exist, so set it up in this order:

1. Cloudflare dashboard → **Turnstile → Add widget**. Hostname `simonrichardson.dev`, mode **Managed**.
2. Put the **site key** (public) in `turnstileSiteKey` in [src/config/site.ts](../src/config/site.ts), then push so the live form sends a Turnstile pass.
3. Only then set the **secret key**, so the Worker starts checking it:

   ```sh
   cd worker
   npx wrangler secret put TURNSTILE_SECRET
   ```

To turn the check off again, `npx wrangler secret delete TURNSTILE_SECRET`.

## Sales pitches

Messages that read like a sales pitch (see `src/pitch.ts`) still arrive, but with `[Probably a pitch]` at the start of the subject. A Gmail filter on that subject can skip the inbox.

## Local testing

```sh
cd worker
npx wrangler dev
```

Worker listens on `http://localhost:8787`. To test, change `ALLOWED_ORIGIN` in `wrangler.toml` temporarily to `http://localhost:4321` and run the Astro dev server alongside.

## Updating

```sh
cd worker
npx wrangler deploy
```
