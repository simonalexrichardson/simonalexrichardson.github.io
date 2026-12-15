// Small drawn illustrations in the site's green and gold. Decorative only.

import { raw } from './html';

const INK = '#0c0c0b';
const GREEN = '#1b4332';
const GOLD = '#d4b062';
const SOFT = '#e9f1ec';
const LINE = '#e3e2de';

export const art = {
  /** A phone with a request, a photo and Simon's reply. Sign-in page. */
  phone: raw(`<svg class="art art--phone" viewBox="0 0 320 260" aria-hidden="true" focusable="false">
  <rect x="106" y="26" width="128" height="224" fill="${GOLD}"/>
  <rect x="94" y="14" width="128" height="224" fill="#fff" stroke="${INK}" stroke-width="2.5"/>
  <rect x="94" y="14" width="128" height="30" fill="${GREEN}" stroke="${INK}" stroke-width="2.5"/>
  <rect x="104" y="26" width="34" height="6" fill="${GOLD}"/>
  <rect x="104" y="56" width="86" height="34" fill="#f6f6f4" stroke="${INK}" stroke-width="1.5"/>
  <rect x="112" y="65" width="58" height="5" fill="${INK}"/>
  <rect x="112" y="76" width="40" height="5" fill="#9a9993"/>
  <rect x="104" y="98" width="64" height="46" fill="${SOFT}" stroke="${INK}" stroke-width="1.5"/>
  <path d="M106 142 126 118 140 132 150 122 166 142Z" fill="${GREEN}"/>
  <rect x="148" y="104" width="9" height="9" fill="${GOLD}"/>
  <rect x="124" y="156" width="88" height="42" fill="${GREEN}"/>
  <rect x="134" y="166" width="60" height="5" fill="#fff"/>
  <rect x="134" y="178" width="38" height="5" fill="${GOLD}"/>
  <g class="art__float"><rect x="194" y="186" width="24" height="24" fill="${GOLD}" stroke="${INK}" stroke-width="1.5"/>
  <path d="m200 198 4 4 8-8" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="square"/></g>
  <g class="art__float art__float--late"><rect x="34" y="72" width="44" height="44" fill="#fff" stroke="${INK}" stroke-width="2"/>
  <path d="M59 80 47 97h10l-3 12 13-18H57Z" fill="${GOLD}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/></g>
  <g class="art__float"><rect x="240" y="104" width="50" height="50" fill="${SOFT}" stroke="${GREEN}" stroke-width="2"/>
  <rect x="252" y="117" width="26" height="20" fill="none" stroke="${GREEN}" stroke-width="2"/>
  <path d="m252 117 13 11 13-11" fill="none" stroke="${GREEN}" stroke-width="2"/></g>
</svg>`),

  /** An envelope on its way. Check-your-email pages. */
  mail: raw(`<svg class="art art--mail" viewBox="0 0 240 170" aria-hidden="true" focusable="false">
  <rect x="58" y="44" width="136" height="96" fill="${GOLD}"/>
  <rect x="46" y="32" width="136" height="96" fill="#fff" stroke="${INK}" stroke-width="2.5"/>
  <path d="m46 32 68 54 68-54" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="m46 128 50-40M182 128l-50-40" fill="none" stroke="${INK}" stroke-width="1.5"/>
  <g class="art__float"><rect x="160" y="92" width="52" height="52" fill="${GREEN}" stroke="${INK}" stroke-width="2"/>
  <path d="m174 118 8 8 16-16" fill="none" stroke="${GOLD}" stroke-width="3.5" stroke-linecap="square"/></g>
  <path d="M14 58h20M8 74h26M18 90h16" stroke="${GREEN}" stroke-width="2.5" stroke-linecap="square"/>
</svg>`),

  /** A website with a note on it. Empty lists. */
  browser: raw(`<svg class="art art--browser" viewBox="0 0 240 160" aria-hidden="true" focusable="false">
  <rect x="30" y="26" width="160" height="118" fill="${SOFT}"/>
  <rect x="22" y="18" width="160" height="118" fill="#fff" stroke="${INK}" stroke-width="2.5"/>
  <path d="M22 38h160" stroke="${INK}" stroke-width="2.5"/>
  <rect x="31" y="25" width="6" height="6" fill="${GOLD}"/><rect x="42" y="25" width="6" height="6" fill="${LINE}"/><rect x="53" y="25" width="6" height="6" fill="${LINE}"/>
  <rect x="36" y="52" width="74" height="10" fill="${GREEN}"/>
  <rect x="36" y="70" width="120" height="5" fill="${LINE}"/>
  <rect x="36" y="81" width="104" height="5" fill="${LINE}"/>
  <rect x="36" y="92" width="112" height="5" fill="${LINE}"/>
  <rect x="36" y="110" width="52" height="16" fill="${GREEN}"/>
  <g class="art__float"><rect x="150" y="76" width="70" height="56" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>
  <rect x="160" y="88" width="44" height="5" fill="${INK}"/><rect x="160" y="99" width="34" height="5" fill="${INK}"/><rect x="160" y="110" width="40" height="5" fill="${INK}"/></g>
</svg>`),
};
