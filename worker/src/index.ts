import { looksLikePitch } from './pitch';

export interface Env {
  RESEND_API_KEY: string;
  TO_EMAIL: string;
  FROM_EMAIL: string;
  ALLOWED_ORIGIN: string;
  /** Only set when testing locally against a stub. */
  RESEND_API_BASE?: string;
  /** Cloudflare Turnstile secret. Until it's set, the form works without the check. */
  TURNSTILE_SECRET?: string;
}

const LIMITS: Record<string, number> = {
  name: 200,
  email: 320,
  business: 200,
  website: 500,
  message: 5000,
  utm_source: 200,
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const corsHeaders = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    if (request.method !== 'POST') {
      return json({ success: false, error: 'method not allowed' }, 405, corsHeaders);
    }

    const origin = request.headers.get('Origin') ?? '';
    if (origin !== env.ALLOWED_ORIGIN) {
      return json({ success: false, error: 'forbidden' }, 403, corsHeaders);
    }

    let payload: Record<string, FormDataEntryValue>;
    try {
      const formData = await request.formData();
      payload = Object.fromEntries(formData.entries());
    } catch {
      return json({ success: false, error: 'invalid form data' }, 400, corsHeaders);
    }

    // Honeypot: silently succeed so bots don't retry.
    if (payload.botcheck) {
      return json({ success: true }, 200, corsHeaders);
    }

    // Turnstile: Cloudflare's check that a person, not a script, filled in the form.
    if (env.TURNSTILE_SECRET) {
      const human = await passesTurnstile(
        env.TURNSTILE_SECRET,
        str(payload['cf-turnstile-response']),
        request.headers.get('CF-Connecting-IP') ?? '',
      );
      if (!human) {
        return json({ success: false, error: 'verification failed' }, 403, corsHeaders);
      }
    }

    const fields = {
      name: str(payload.name),
      email: str(payload.email),
      business: str(payload.business),
      website: str(payload.website),
      // `project` is what the previous contact form sent. Keeping it means the Worker can be
      // deployed before the new site without breaking the form that's live at that moment.
      message: str(payload.message) || str(payload.project),
      utm_source: str(payload.utm_source),
    };

    if (!fields.name || !fields.email || !fields.message) {
      return json({ success: false, error: 'missing required fields' }, 400, corsHeaders);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) {
      return json({ success: false, error: 'invalid email' }, 400, corsHeaders);
    }
    for (const [key, value] of Object.entries(fields)) {
      if (value.length > LIMITS[key]) {
        return json({ success: false, error: 'field too long' }, 400, corsHeaders);
      }
    }

    const oneLineName = fields.name.replace(/\s+/g, ' ');
    // A website on the enquiry means they want the free review too, so make it easy to spot.
    const base = fields.website ? `New enquiry, with a site to review: ${oneLineName}` : `New enquiry: ${oneLineName}`;
    // Pitches still arrive, just labelled, so a Gmail filter can file them away.
    const pitch = looksLikePitch([fields.name, fields.business, fields.message].join('\n'));
    const subject = pitch ? `[Probably a pitch] ${base}` : base;

    const rows: [string, string][] = [
      ['Name', fields.name],
      ['Email', fields.email],
      ['Business', fields.business],
      ['Website', fields.website],
      ['UTM source', fields.utm_source],
    ];
    const present = rows.filter(([, value]) => value);

    const text = [...present.map(([k, v]) => `${k}: ${v}`), '', 'Message:', fields.message].join('\n');
    const html = `<div style="font-family: ui-sans-serif, system-ui, sans-serif; line-height: 1.6">
      ${present.map(([k, v]) => `<p><strong>${k}:</strong> ${esc(v)}</p>`).join('\n')}
      <hr style="border:none;border-top:1px solid #ddd;margin:1.25rem 0">
      <p><strong>Message:</strong></p>
      <p style="white-space: pre-wrap">${esc(fields.message)}</p>
    </div>`;

    const res = await fetch(`${env.RESEND_API_BASE ?? 'https://api.resend.com'}/emails`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.FROM_EMAIL,
        to: cleanAddress(env.TO_EMAIL),
        reply_to: fields.email,
        subject,
        text,
        html,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      const to = cleanAddress(env.TO_EMAIL ?? '');
      // The shape of the address, never the address itself.
      console.error('Destination address shape:', JSON.stringify({ length: to.length, ats: to.split('@').length - 1, spaces: /\s/.test(to), raw: (env.TO_EMAIL ?? '').length }));
      console.error('Resend error:', res.status, errBody);
      return json({ success: false, error: 'send failed' }, 502, corsHeaders);
    }

    return json({ success: true }, 200, corsHeaders);
  },
};

async function passesTurnstile(secret: string, token: string, ip: string): Promise<boolean> {
  if (!token) {
    console.warn('Turnstile said no: the form sent no token');
    return false;
  }
  const body = new FormData();
  body.append('secret', secret.trim());
  body.append('response', token);
  if (ip) body.append('remoteip', ip);
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const data = (await res.json()) as { success?: boolean; 'error-codes'?: string[]; hostname?: string };
    if (data.success !== true) console.warn('Turnstile said no:', JSON.stringify(data['error-codes']), data.hostname ?? '');
    return data.success === true;
  } catch (err) {
    console.error('Turnstile check failed:', err);
    return false;
  }
}

// Secrets pasted into a terminal can pick up spaces, line breaks or quotes around them.
function cleanAddress(value: string): string {
  return value.trim().replace(/^["'<]+|["'>]+$/g, '').trim();
}

function str(v: FormDataEntryValue | undefined): string {
  return typeof v === 'string' ? v.trim() : '';
}

function json(body: unknown, status: number, extraHeaders: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...extraHeaders, 'Content-Type': 'application/json' },
  });
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
