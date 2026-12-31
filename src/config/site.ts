/**
 * Every business detail on the site lives here: prices, contact details and service area.
 * Change it here and it changes everywhere. Past work lives in src/data/projects.ts.
 *
 * README.md lists anything still to fill in.
 */
/**
 * Prices. Every price on the site comes from here.
 * Two ways to pay for the same sites: monthly (nothing upfront, 12-month minimum, care included)
 * or once (a fixed price, with care as an optional extra).
 */
const minimumMonths = 12;
const careMonthly = 25;

/** Founding offer: lower "left" by hand as places go. At 0 the offer disappears. The count isn't shown. */
const founding = { places: 5, left: 5, monthlyOff: 10, onceOff: 100 };

export const site = {
  name: 'Simon Richardson',
  url: 'https://simonrichardson.dev',
  /** Where clients sign in to ask for changes (the Worker in /portal). */
  portalUrl: 'https://portal.simonrichardson.dev',
  /** Forwards to Gmail through Cloudflare Email Routing. */
  email: 'hello@simonrichardson.dev',

  /** International format. Empty hides the link. */
  phone: '+447875761720',
  /** Digits only with country code. Empty sends "WhatsApp me" to the contact page. */
  whatsapp: '447875761720',

  /** Site token from Cloudflare Web Analytics. Empty turns analytics off. */
  cloudflareAnalyticsToken: '734719ce9ece41b488e4c1e89d268f4c',

  /** The Cloudflare Worker in /worker. PUBLIC_FORM_ENDPOINT overrides it for local testing. */
  formEndpoint: import.meta.env.PUBLIC_FORM_ENDPOINT ?? 'https://contact.simonrichardson.dev/',

  /**
   * Cloudflare Turnstile site key (public, safe to commit). Empty leaves the check off.
   * PUBLIC_TURNSTILE_SITE_KEY overrides it for local testing.
   */
  turnstileSiteKey: import.meta.env.PUBLIC_TURNSTILE_SITE_KEY ?? '0x4AAAAAAG6xhaWn1FHzDVnR',

  location: { town: 'Hitchin', county: 'Hertfordshire', country: 'GB' },
  serviceArea: ['Hertfordshire', 'Cambridgeshire'],
  /** Named on the site so people nearby see their own town (and so does Google). */
  towns: ['Hitchin', 'Letchworth', 'Baldock', 'Stevenage', 'Royston', 'Hertford', 'Welwyn', 'St Albans', 'Biggleswade', 'Cambridge'],

  pricing: {
    minimumMonths,
    founding,
    /** One price, no tiers. Anything bigger is quoted after a chat. */
    plan: {
      name: 'Your website',
      pages: 'Up to five pages',
      summary: 'Room for your services, your work, reviews and how to get hold of you. Enough for almost every trade, shop, café or startup.',
      monthly: 79,
      once: 795,
    },
    /** Shown in the "Something bigger?" block next to the price */
    bigger: ['Online shops', 'Booking systems', 'Customer logins', 'Custom tools and web apps', 'More than five pages'],
    /** In every plan, whichever way they pay */
    includes: [
      'Designed around your business, with the words written for you',
      'Built for phones first, and fast',
      'Set up to be found on Google and Google Maps',
      'Your own web address and business email, in your name',
    ],
    care: {
      name: 'Care',
      monthly: careMonthly,
      includes: ['Hosting', 'Security and backups', 'Up to 30 minutes of changes a month', 'Ask by WhatsApp, or your own login if you prefer'],
    },
  },
};

const whatsappText = encodeURIComponent("Hi Simon, I've seen your website and I'd like a chat about mine.");
const whatsappHref = site.whatsapp ? `https://wa.me/${site.whatsapp}?text=${whatsappText}` : '/contact';
const phoneDisplay = site.phone ? `0${site.phone.slice(3, 7)} ${site.phone.slice(7)}` : '';

/**
 * Phone, email and WhatsApp link, base64 encoded and reversed. Only the browser unscrambles
 * them (see Contact.astro and BaseLayout), so they never appear in the page source.
 */
export const scrambledContact = btoa(
  JSON.stringify({ p: site.phone, pd: phoneDisplay, e: site.email, w: whatsappHref }),
).split('').reverse().join('');
export const serviceAreaText = site.serviceArea.join(' and ');

/** "£1,234" */
export const gbp = (n: number) => `£${n.toLocaleString('en-GB')}`;
