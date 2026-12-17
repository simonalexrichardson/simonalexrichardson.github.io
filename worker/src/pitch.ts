// Spots sales pitches sent through the contact form. A match never blocks the message: it only
// changes the email subject, so a real enquiry that happens to match still arrives.

// Wording that cold sales messages use and people asking for a website almost never do.
const STRONG: RegExp[] = [
  /this (message|email) is an? (advert|advertisement|commercial)/i,
  /legitimate interest/i,
  /\bGDPR\b/i,
  /\breply\s+["'“‘]?stop\b/i,
  /\bunsubscribe\b/i,
  /won'?t (write|contact you|email you|message you|get in touch) again/i,
  /not interested\?/i,
];

// Common in pitches but possible in a real enquiry, so it takes two of these to flag a message.
const WEAK: RegExp[] = [
  /\b(book|schedule|arrange) a (quick |short |free )?(call|demo|meeting)\b/i,
  /\b\d+[- ]?min(ute)?s? (call|demo|chat)\b/i,
  /\bwe help (businesses|agencies|companies|brands)\b/i,
  /\b(first|top) page of google\b/i,
  /\b(our|my) agency\b/i,
  /\bwhite[- ]label\b/i,
  /\boutsourc(e|ing)\b/i,
  /\b(backlinks?|guest posts?|link building)\b/i,
  /\b(partnership|collaboration) opportunity\b/i,
  /\bone[- ]off\b.{0,40}\b(euros?|dollars?|usd|eur)\b/i,
];

export function looksLikePitch(text: string): boolean {
  if (STRONG.some((re) => re.test(text))) return true;
  return WEAK.filter((re) => re.test(text)).length >= 2;
}
