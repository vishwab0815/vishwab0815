// Shoots the README's artwork. The hero and rangoli are photographed from the live portfolio, so when the
// site changes, re-running this keeps the profile in step. The project cards are set from scripts/art/photos.
//
//   node scripts/art/shoot.mjs                    everything
//   node scripts/art/shoot.mjs cards footer       only some of: hero hero-mobile rangoli cards footer headings
//
// Needs Chrome (or CHROME=/path) and ffmpeg. Run by hand after a change, then commit assets/.
//
// GitHub swaps night/day through <picture>. Its themed-picture script overwrites the whole media attribute
// when a reader has forced a theme, so theme queries in the README must never be combined with other ones.

import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { open, sleep } from './chrome.mjs';
import { PROJECTS } from './projects.mjs';

const run = promisify(execFile);
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, '../../assets');
const SITE = process.env.SITE ?? 'https://vishwa-b.vercel.app';
const MODES = ['night', 'day'];

const ffmpeg = (...args) => run('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
const webp = (png, out, quality = 84, filter = 'null') => ffmpeg('-i', png, '-vf', filter, '-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '6', out);

async function withTemp(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'profile-frames-'));
  try { return await fn(dir); } finally { await rm(dir, { recursive: true, force: true }); }
}

// ---------------------------------------------------------------- the live site

// Lets the page run normally until __hold(), then only when stepped. Frames come out evenly spaced however
// long each screenshot takes.
const CLOCK = `(() => {
  const now = performance.now.bind(performance), date = Date.now;
  const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
  let held = false, t = 0, epoch = 0, id = 1e9;
  const queue = new Map();
  performance.now = () => (held ? t : now());
  Date.now = () => (held ? Math.round(epoch + t) : date());
  window.requestAnimationFrame = (f) => {
    if (!held) return raf((ts) => (held ? queue.set(++id, f) : f(ts)));
    queue.set(++id, f);
    return id;
  };
  window.cancelAnimationFrame = (i) => { queue.delete(i); caf(i); };
  window.__hold = () => { t = now(); epoch = date() - t; held = true; };
  window.__step = (ms) => { t += ms; const due = [...queue.values()]; queue.clear(); for (const f of due) f(t); };
})()`;

// The site's own chrome (nav, buttons, chat) means nothing inside a picture.
const HIDE = `header.nav, .social-dock, .ask-layer, [class*=say], #hero .hero-copy > div { visibility: hidden !important; }`;

async function openSite(mode, size) {
  const page = await open(size);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK });
  const ready = `!!document.querySelector('canvas.ground')?.width && document.fonts.status === 'loaded'`;
  await page.goto(SITE, 2500);
  await until(page, ready, 'the floor to render').catch(async () => { // a slow first load: try once more, now cached
    await page.goto(SITE, 2500);
    await until(page, ready, 'the floor to render');
  });
  await page.evaluate(`document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(HIDE)} }))`);
  // The light switch does nothing until React has hydrated it, so press until the theme answers.
  const theme = mode === 'day' ? 'light' : 'dark';
  await until(page, `document.documentElement.dataset.theme === '${theme}' || (document.querySelector('header button').click(), false)`, `the ${theme} theme`);
  return page;
}

async function until(page, condition, what) {
  for (let i = 0; i < 25; i++) {
    if (await page.evaluate(condition)) return;
    await sleep(400);
  }
  throw new Error(`Gave up waiting for ${what}`);
}

// The robot bobs once every 5.712 s. A loop of exactly two bobs ends with him where he started; SEAM extra frames
// are cross-faded over the join to hide what is left (a blink, a leaf).
const LOOP = 240, SEAM = 6, FRAME_MS = (2 * 5712) / LOOP;

// The banner is the site's floor with only the name, the line and the robot on it: the projects have their own
// cards right below. Laid out at about twice the size GitHub shows it, because the brass letters are drawn at one
// texel per CSS pixel whatever the device scale.
const BANNER = {
  wide: {
    width: 1650, height: 660,
    css: `
      #hero .hero-name { left: 72px !important; top: 84px !important; }
      #hero .hero-copy { left: 78px !important; top: 336px !important; width: 900px !important; }
      #hero .hero-line { font-size: 60px !important; }
      #hero .hero-sub { font-size: 33px !important; margin-top: 26px !important; }
      #hero .hero-robot { right: 66px !important; bottom: -8px !important; width: 480px !important; height: 480px !important; }`,
  },
  phone: {
    width: 1050, height: 1060,
    css: `
      #hero .hero-name { left: 60px !important; top: 84px !important; font-size: 150px !important; font-variation-settings: 'wdth' 75 !important; }
      #hero .hero-copy { left: 62px !important; top: 292px !important; width: 930px !important; }
      #hero .hero-line { font-size: 72px !important; }
      #hero .hero-sub { font-size: 46px !important; margin-top: 30px !important; width: 480px !important; }
      #hero .hero-robot { right: 20px !important; bottom: -10px !important; width: 560px !important; height: 560px !important; }`,
  },
};

async function openBanner(mode, { width, height, css }) {
  const page = await openSite(mode, { width, height, scale: 1 });
  const all = `
    .hero-items { display: none !important; }
    #hero { height: ${height}px !important; min-height: 0 !important; }
    #hero .hero-name, #hero .hero-copy, #hero .hero-robot { position: absolute !important; inset: auto; margin: 0 !important; max-width: none !important; transform: none !important; }
    #hero .hero-line { line-height: 1.12 !important; letter-spacing: -.03em !important; max-width: none !important; }
    #hero .hero-sub { line-height: 1.35 !important; max-width: none !important; }
    ${css}`;
  await page.evaluate(`document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(all)} })); window.dispatchEvent(new Event('resize'))`);
  return page;
}

// At README size the site's night is a little murky; lift the midtones.
const GRADE = { night: 'eq=gamma=1.16:saturation=1.04', day: 'null' };

async function hero(mode) {
  const { width, height } = BANNER.wide;
  await withTemp(async (dir) => {
    const page = await openBanner(mode, BANNER.wide);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: width / 2, y: 150 });
    await sleep(4500); // the opening speech and entrance finish
    await page.evaluate('window.__hold()');

    // The torch follows the pointer along the name and back. It starts mid-name, so the first frame reads.
    const step = (k) => {
      const a = (2 * Math.PI * (k % LOOP)) / LOOP;
      const x = Math.round(width * (0.46 - 0.4 * Math.sin(a)));
      const y = Math.round(height * (0.25 + 0.05 * Math.sin(2 * a)));
      return page.evaluate(`(() => {
        const at = { clientX: ${x}, clientY: ${y}, screenX: ${x}, screenY: ${y}, bubbles: true, pointerType: 'mouse' };
        const el = document.elementFromPoint(${x}, ${y}) ?? document.body;
        el.dispatchEvent(new PointerEvent('pointermove', at));
        el.dispatchEvent(new MouseEvent('mousemove', at));
        __step(${FRAME_MS / 2}); __step(${FRAME_MS / 2});
      })()`);
    };
    for (let k = LOOP / 2; k < LOOP; k++) await step(k); // half a lap, so the torch is already moving
    for (let k = 0; k < LOOP + SEAM; k++) {
      await step(k);
      await page.shot(join(dir, `${String(k).padStart(4, '0')}.png`));
    }
    await page.close();

    const seam = `[0:v]${GRADE[mode]},split=3[a][b][c];`
      + `[a]trim=start_frame=${LOOP}:end_frame=${LOOP + SEAM},setpts=PTS-STARTPTS[tail];`
      + `[b]trim=start_frame=0:end_frame=${SEAM},setpts=PTS-STARTPTS[head];`
      + `[tail][head]blend=all_expr='A*(1-(N+0.5)/${SEAM})+B*((N+0.5)/${SEAM})'[mix];`
      + `[c]trim=start_frame=${SEAM}:end_frame=${LOOP},setpts=PTS-STARTPTS[rest];`
      + `[rest][mix]concat=n=2,scale=out_color_matrix=bt709:out_range=pc,format=yuv420p10le`;
    await ffmpeg('-framerate', String(1000 / FRAME_MS), '-i', join(dir, '%04d.png'), '-filter_complex', seam,
      '-c:v', 'libsvtav1', '-crf', '34', '-preset', '7', '-svtav1-params', 'tune=0',
      '-color_range', 'pc', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1',
      join(OUT, `hero-${mode}.avif`));
    // Still for browsers without AVIF and for readers who prefer reduced motion.
    await webp(join(dir, '0006.png'), join(OUT, `hero-${mode}.webp`), 86, GRADE[mode]);
  });
}

async function heroMobile() {
  await withTemp(async (dir) => {
    const page = await openBanner('night', BANNER.phone);
    for (let i = 0; i < 30; i++) {
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 440 + (i % 2), y: 190 });
      await sleep(150);
    }
    await page.shot(join(dir, 'm.png'));
    await page.close();
    await webp(join(dir, 'm.png'), join(OUT, 'hero-mobile.webp'), 84, GRADE.night);
  });
}

async function rangoli(mode) {
  await withTemp(async (dir) => {
    const page = await openSite(mode, { width: 1200, height: 800, scale: 2 });
    const top = await page.evaluate(`document.querySelector('#skills').getBoundingClientRect().top + scrollY`);
    for (const by of [0, 300, 600, 880]) { // scrolling draws the line
      await page.evaluate(`window.scrollTo(0, ${top + by})`);
      await sleep(1500);
    }
    // Cropped afterwards: a DevTools clip is measured from the top of the document, not of the screen.
    const crop = await page.evaluate(`(() => {
      const r = document.querySelector('.skills-slab').getBoundingClientRect();
      return [r.width, r.height, r.x, r.y].map((n) => Math.round(n) * 2).join(':');
    })()`);
    await page.shot(join(dir, 'r.png'));
    await page.close();
    const out = join(OUT, `rangoli-${mode}.webp`);
    await webp(join(dir, 'r.png'), out, 80, `crop=${crop}`);
    if ((await stat(out)).size < 60e3) throw new Error(`rangoli-${mode} came out blank; run it again`);
  });
}

// ---------------------------------------------------------------- pages set here

const LOOK = {
  night: { panel: '#140705', edge: '#3a1a12', text: '#fbf0e2', soft: '#c9b7a6', rule: '#3a1a12', brass: 'linear-gradient(176deg,#f3d08a 8%,#d9a24e 46%,#a8702c 92%)', fade: '20,7,5' },
  day: { panel: '#f6f1e7', edge: '#d9cfbd', text: '#1b1512', soft: '#5a4f47', rule: '#ddd3c2', brass: 'linear-gradient(176deg,#b9812f 8%,#94631f 50%,#6f4712 92%)', fade: '246,241,231' },
};

const font = (name) => pathToFileURL(join(OUT, 'fonts', `${name}.woff2`)).href;
const photo = (name) => pathToFileURL(join(HERE, 'photos', `${name}.avif`)).href;

async function setPage(html, width, height, file, quality) {
  return withTemp(async (dir) => {
    const src = join(dir, 'page.html');
    await writeFile(src, `<!doctype html><meta charset="utf-8"><style>
      @font-face { font-family: Display; src: url("${font('archivo-display')}"); }
      @font-face { font-family: Text; font-weight: 400 700; src: url("${font('archivo-text')}"); }
      * { box-sizing: border-box; margin: 0; } body { width: ${width}px; height: ${height}px; background: none; font-family: Text; -webkit-font-smoothing: antialiased; }
      ${html}`);
    const page = await open({ width, height, scale: 2.5 });
    await page.goto(pathToFileURL(src).href, 300);
    await page.evaluate(`Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]).then(() => 1)`);
    // An element with id="fit" is cropped to its own width.
    const fit = await page.evaluate(`Math.ceil(document.querySelector('#fit')?.getBoundingClientRect().width ?? ${width})`);
    await page.shot(join(dir, 'page.png'), { clip: { x: 0, y: 0, width: fit, height }, transparent: true });
    await page.close();
    await webp(join(dir, 'page.png'), file, quality);
    return fit;
  });
}

const CARD = { width: 412, height: 388 };

function card(p, mode) {
  const c = LOOK[mode];
  const metrics = p.metrics.map(([n, label]) => `<li><b>${n}</b><span>${label}</span></li>`).join('');
  return setPage(`
    .card { position: relative; width: 100%; height: 100%; overflow: hidden; border-radius: 14px; background: ${c.panel}; color: ${c.text}; }
    .card::after { content: ''; position: absolute; inset: 0; border-radius: 14px; border: 1px solid ${c.edge}; }
    img { position: absolute; left: 0; top: 0; width: 100%; height: 232px; object-fit: cover; object-position: ${p.focus ?? '50% 50%'}; }
    .fade { position: absolute; left: 0; right: 0; top: 150px; height: 83px; background: linear-gradient(rgba(${c.fade},0), rgba(${c.fade},.55) 62%, rgb(${c.fade})); }
    .copy { position: absolute; left: 22px; right: 22px; top: 209px; }
    h1 { display: inline-block; font: 37px/1 Display; letter-spacing: -.01em; text-transform: uppercase; color: transparent; background: ${c.brass}; background-clip: text; }
    p { margin-top: 9px; font-size: 15.5px; line-height: 1.32; font-weight: 500; letter-spacing: -.01em; }
    ul { position: absolute; left: 22px; right: 22px; top: 298px; padding: 13px 0 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; list-style: none; border-top: 1px solid ${c.rule}; }
    b { display: block; font: 18px/1.1 Display; letter-spacing: -.01em; }
    span { display: block; margin-top: 4px; font-size: 11.5px; line-height: 1.25; color: ${c.soft}; }
    </style><div class="card"><img src="${photo(`${p.photo}-${mode}`)}"><div class="fade"></div>
    <div class="copy"><h1>${p.name}</h1><p>${p.line}</p></div><ul>${metrics}</ul></div>`,
  CARD.width, CARD.height, join(OUT, 'work', `${p.id}-${mode}.webp`), 82);
}

function footer(mode) {
  const c = LOOK[mode];
  return setPage(`
    .foot { position: relative; width: 100%; height: 100%; overflow: hidden; border-radius: 14px; }
    img { position: absolute; left: -104px; top: 0; width: 950px; height: 100%; object-fit: cover; object-position: 50% 56%; }
    h1 { position: absolute; right: 44px; bottom: 40px; font: 58px/1 Display; letter-spacing: -.02em; color: transparent; background: ${LOOK.night.brass}; background-clip: text; filter: drop-shadow(0 1px 0 #2a0a05); }
    </style><div class="foot"><img src="${photo(`coffee-${mode}`)}"><h1>Say hello</h1></div>`,
  846, 300, join(OUT, `footer-${mode}.webp`), 80);
}

// Section titles in the site's brass lettering. Each is cropped to its own width; the README needs that number,
// so it is printed.
const HEADINGS = { work: 'Selected work', worked: 'Where I’ve worked', skills: 'Skills', running: 'Still running' };

async function heading(id, mode) {
  const width = await setPage(`
    h2 { display: inline-block; padding: 2px 2px 4px 0; font: 30px/1.15 Display; letter-spacing: -.015em; white-space: nowrap; color: transparent; background: ${LOOK[mode].brass}; background-clip: text; }
    </style><h2 id="fit">${HEADINGS[id]}</h2>`,
  600, 44, join(OUT, 'headings', `${id}-${mode}.webp`), 90);
  if (mode === 'night') console.log(`heading ${id}: width="${width}"`);
}

// ---------------------------------------------------------------- run

const JOBS = {
  hero: () => MODES.map((m) => () => hero(m)),
  'hero-mobile': () => [heroMobile],
  rangoli: () => MODES.map((m) => () => rangoli(m)),
  cards: () => PROJECTS.flatMap((p) => MODES.map((m) => () => card(p, m))),
  footer: () => MODES.map((m) => () => footer(m)),
  headings: () => Object.keys(HEADINGS).flatMap((h) => MODES.map((m) => () => heading(h, m))),
};

const wanted = process.argv.slice(2);
const unknown = wanted.filter((w) => !JOBS[w]);
if (unknown.length) throw new Error(`Unknown: ${unknown.join(', ')}. Choose from ${Object.keys(JOBS).join(', ')}`);

for (const dir of ['work', 'headings']) await mkdir(join(OUT, dir), { recursive: true });
const queue = (wanted.length ? wanted : Object.keys(JOBS)).flatMap((w) => JOBS[w]());
await Promise.all(Array.from({ length: 2 }, // more would starve the site's real-time parts of GPU
  async () => { while (queue.length) await queue.shift()(); }));
process.exit(0);
