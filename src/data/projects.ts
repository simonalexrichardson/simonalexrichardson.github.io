export interface Project {
  name: string;
  url: string;
  description: string;
  tag: string;
  image: string;
  imageAlt: string;
  caseStudy?: string;
  /**
   * Render the card as a static showcase (no anchor, no outbound link).
   * Used when the project has its own SEO presence and a link/case study
   * from this site would cannibalise its branded search ranking.
   */
  noLink?: boolean;
  /** Concepts only: who it's for, and how they'd describe themselves on WhatsApp. */
  trade?: string;
  iam?: string;
  /** Built and run by Simon himself, so not shown as work for someone else. */
  own?: boolean;
}

export const featured: Project = {
  name: 'Altitude Drone Surveying',
  url: 'https://altitudedronesurveying.vercel.app',
  description: 'Drone surveys from a chartered surveyor',
  tag: 'Marketing site',
  image: 'altitude.jpg',
  imageAlt: 'Screenshot of the Altitude Drone Surveying website',
  caseStudy: '/case-studies/altitude-drone-surveying',
};

export const projects: Project[] = [
  {
    name: 'The Non-Starters',
    url: 'https://www.thenonstarters.com',
    description: 'We never got off the ground.',
    tag: 'Band site',
    image: 'nonstarters.jpg',
    imageAlt: 'Screenshot of The Non-Starters website',
  },
  {
    name: 'Shabby Road',
    url: 'https://www.shabbyroadband.co.uk',
    description: 'The songs you love, played with soul.',
    tag: 'Band site',
    image: 'shabbyroads.jpg',
    imageAlt: 'Screenshot of the Shabby Road website',
  },
  {
    name: "Hannah's Homemade",
    url: 'https://hannahshomemade.co.uk',
    description: 'Handmade, personalised gifts, ordered from her phone.',
    tag: 'Online shop',
    image: 'hannahshomemade.jpg',
    imageAlt: "Screenshot of the Hannah's Homemade online shop",
  },
  {
    name: 'Bandhamster',
    url: 'https://bandhamster.com',
    description: 'One home for musicians, music lovers and promoters. Band websites, a musician board and a gig guide, all live and growing.',
    tag: 'Platform',
    image: 'bandhamster.jpg',
    own: true,
    imageAlt: 'Screenshot of the Bandhamster homepage',
  },
  {
    name: 'Guild Raven',
    url: 'https://www.guildraven.com',
    description: 'Your guild, all in one place.',
    tag: 'Web app',
    image: 'guildraven.jpg',
    own: true,
    imageAlt: 'Screenshot of the Guild Raven web app',
  },
  {
    // Intentionally unbranded in the visible text + alt for SEO containment.
    // The screenshot still shows the product mark; Google reads no brand
    // keyword in the page text, alt, or schema.
    name: 'A family productivity app',
    url: '',
    description: 'Carries the mental load so the household doesn\'t have to remember it all.',
    tag: 'Web app',
    image: 'family-productivity-app.jpg',
    own: true,
    imageAlt: 'Screenshot of a family productivity web app',
    noLink: true,
  },
  {
    name: 'Reaper Drones',
    url: 'https://www.reaperdrones.com',
    description: 'CAA risk assessments for UK drone operators.',
    tag: 'Web app',
    image: 'reaperdrones.jpg',
    own: true,
    imageAlt: 'Screenshot of the Reaper Drones web app',
  },
];

export const concepts: Project[] = [
  {
    name: 'Voltline Electrical',
    url: 'https://voltline-electrical.vercel.app',
    description: 'Local sparky. Certified work. No guesswork.',
    tag: 'Electrical',
    image: 'voltline.jpg',
    trade: 'Electricians',
    iam: "I'm an electrician",
    imageAlt: 'Concept marketing site for an electrical contractor',
  },
  {
    name: 'Hartley & Sons Landscapes',
    url: 'https://wildmoor-gardens.vercel.app',
    description: 'Honest landscape work, done properly.',
    tag: 'Landscape',
    image: 'hartley.jpg',
    trade: 'Landscapers',
    iam: "I'm a landscaper",
    imageAlt: 'Concept marketing site for a landscape contractor',
  },
  {
    name: 'Northbridge Plumbing',
    url: 'https://northbridge-plumbing.vercel.app',
    description: 'On call. On time. On the level.',
    tag: 'Plumbing',
    image: 'northbridge.jpg',
    trade: 'Plumbers',
    iam: "I'm a plumber",
    imageAlt: 'Concept marketing site for a plumbing & heating business',
  },
  {
    name: 'Beechwood Care',
    url: 'https://beechwood-care.vercel.app',
    description: 'Care that comes home.',
    tag: 'Home care',
    image: 'beechwood.jpg',
    trade: 'Care providers',
    iam: "I run a care business",
    imageAlt: 'Concept marketing site for a home care provider',
  },
  {
    name: 'Tideway Swim Academy',
    url: 'https://tideway-swim-academy.vercel.app',
    description: 'First splash to confident strokes.',
    tag: 'Swim school',
    image: 'tideway.jpg',
    trade: 'Clubs and classes',
    iam: "I run classes",
    imageAlt: 'Concept marketing site for a swim school',
  },
  {
    name: 'Cobalt Aerospace',
    url: 'https://aero-mandate-radar.vercel.app',
    description: 'Aircraft mods, certified properly.',
    tag: 'Aerospace',
    image: 'cobalt.jpg',
    imageAlt: 'Concept marketing site for an aerospace engineering firm',
  },
];
