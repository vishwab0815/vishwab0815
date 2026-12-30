// Shared look for every generated card: the portfolio's palette and lettering, one frame, one set of animations.
// Dark is the red-oxide floor at night; light is paper in daylight.

import { readFileSync } from 'node:fs';

export const THEMES = {
  dark: {
    bg: '#140705', border: '#3A1A12', text: '#FBF0E2', muted: '#BFAB9A', grid: '#2E140D',
    accent: '#E0AD5C', accent2: '#FF7A1A', good: '#8FC2A4', warn: '#F2C14E', bad: '#FF6B4A',
  },
  light: {
    bg: '#F6F1E7', border: '#D9CFBD', text: '#1B1512', muted: '#5A4F47', grid: '#E4DAC8',
    accent: '#8A5F1C', accent2: '#A5402C', good: '#3A7355', warn: '#96560A', bad: '#A8321D',
  },
};

// The cards are shown through <img>, which cannot load anything external, so the fonts travel inside them.
// If a browser refuses embedded fonts, the system ones listed after them take over.
const embed = (name) => `url(data:font/woff2;base64,${readFileSync(new URL(`../../assets/fonts/${name}.woff2`, import.meta.url)).toString('base64')}) format('woff2'); font-display: swap`;
const FACES = [
  `@font-face { font-family: 'VB Display'; src: ${embed('archivo-display')}; }`,
  `@font-face { font-family: 'VB Text'; font-weight: 400 700; src: ${embed('archivo-text')}; }`,
  `@font-face { font-family: 'VB Mono'; src: ${embed('jetbrains-mono')}; }`,
].join('\n  ');

const FONT = `'VB Text',-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif`;
const DISPLAY = `'VB Display',${FONT}`;
const MONO = `'VB Mono',ui-monospace,SFMono-Regular,'Cascadia Code',Consolas,'Liberation Mono',Menlo,monospace`;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const HOUR = 3600e3, DAY = 24 * HOUR;

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const fmt = (n) => (n >= 100000 ? `${(n / 1000).toFixed(0)}k` : n.toLocaleString('en-US'));

export const shortDate = (iso) =>
  iso ? `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}` : '—';

export const truncate = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// "47m", "5h 12m", "3d"
export function duration(ms) {
  const m = Math.max(1, Math.round(ms / 60e3));
  if (m < 60) return `${m}m`;
  if (ms < 2 * DAY) return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`;
  return `${Math.floor(ms / DAY)}d`;
}

// "just now", "3h ago", "4d ago"
export function ago(iso, now) {
  const ms = now - Date.parse(iso);
  if (ms < 5 * 60e3) return 'just now';
  if (ms < HOUR) return `${Math.round(ms / 60e3)}m ago`;
  if (ms < 2 * DAY) return `${Math.round(ms / HOUR)}h ago`;
  return `${Math.floor(ms / DAY)}d ago`;
}

export function frame({ width, height, theme, title, meta = '', label, body }) {
  const t = THEMES[theme];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
<style>
  ${FACES}
  text { font-family: ${FONT}; fill: ${t.text}; }
  .mono { font-family: ${MONO}; }
  .title { font-family: ${DISPLAY}; font-size: 15px; font-weight: 800; }
  .muted { fill: ${t.muted}; }
  .label { font-size: 12px; fill: ${t.muted}; }
  .num { font-family: ${DISPLAY}; font-size: 25px; font-weight: 800; letter-spacing: -.01em; font-variant-numeric: tabular-nums; }
  .small { font-size: 11px; fill: ${t.muted}; }
  .tab { font-variant-numeric: tabular-nums; }
  .fade { animation: fade .6s ease-out backwards; }
  .grow { transform-box: fill-box; transform-origin: left center; animation: grow .9s cubic-bezier(.2,.7,.2,1) backwards; }
  .rise { transform-box: fill-box; transform-origin: center bottom; animation: rise .8s cubic-bezier(.2,.7,.2,1) backwards; }
  .draw { stroke-dasharray: 2400; stroke-dashoffset: 0; animation: draw 2s ease-out backwards; }
  .pulse { transform-box: fill-box; transform-origin: center; animation: pulse 2s ease-out infinite; }
  @keyframes fade { from { transform: translateY(6px); } } /* moves, never hides: text must read before it animates */
  @keyframes grow { from { transform: scaleX(0); } }
  @keyframes rise { from { transform: scaleY(0); } }
  @keyframes draw { from { stroke-dashoffset: 2400; } }
  @keyframes pulse { from { transform: scale(1); opacity: .7; } to { transform: scale(2.6); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { * { animation: none !important; } .pulse { display: none; } }
</style>
<defs>
  <linearGradient id="brand" x1="0" x2="1" y1="0" y2="0">
    <stop offset="0" stop-color="${t.accent}"/><stop offset="1" stop-color="${t.accent2}"/>
  </linearGradient>
</defs>
<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="${t.bg}" stroke="${t.border}"/>
<rect x="24" y="22" width="4" height="16" rx="2" fill="url(#brand)"/>
<text x="36" y="35" class="title">${esc(title)}</text>
${meta ? `<text x="${width - 24}" y="35" class="small" text-anchor="end">${esc(meta)}</text>` : ''}
${body}
</svg>
`;
}

// A status dot that breathes when `live`.
export function dot(x, y, color, live = false, r = 4) {
  return `${live ? `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" class="pulse"/>` : ''}<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
}
