// A small headless-Chrome driver over the DevTools protocol, so the art script needs no npm packages.

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function open({ width, height, scale = 2 }) {
  const bin = CANDIDATES.find((p) => existsSync(p));
  if (!bin) throw new Error('Chrome not found; set CHROME=/path/to/chrome');

  const profile = await mkdtemp(join(tmpdir(), 'profile-art-'));
  // Port 0 lets Chrome pick a free one and print it, so several shoots can run side by side.
  const proc = spawn(bin, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--hide-scrollbars', '--enable-gpu', '--ignore-gpu-blocklist', '--allow-file-access-from-files', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const reap = () => proc.kill();
  process.once('exit', reap);
  proc.once('exit', () => process.off('exit', reap));

  const port = await new Promise((resolve, reject) => {
    let log = '';
    proc.stderr.on('data', (d) => {
      log += d;
      const m = log.match(/DevTools listening on ws:\/\/[^:]+:(\d+)/);
      if (m) resolve(m[1]);
    });
    proc.once('exit', () => reject(new Error(`Chrome exited early\n${log}`)));
  });
  const target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });

  let id = 0;
  const pending = new Map();
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(msg.error.message));
    else p.resolve(msg.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });

  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };

  return {
    send,
    evaluate,
    goto: async (url, settle) => { await send('Page.navigate', { url }); await sleep(settle); },
    // PNG by default; `transparent` keeps rounded corners see-through.
    shot: async (file, { clip, transparent = false } = {}) => {
      if (transparent) await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
      const { data } = await send('Page.captureScreenshot', {
        format: 'png', optimizeForSpeed: true, ...(clip ? { clip: { scale: 1, ...clip } } : {}),
      });
      await writeFile(file, Buffer.from(data, 'base64'));
    },
    close: async () => {
      const gone = new Promise((r) => proc.once('exit', r));
      send('Browser.close').catch(() => {});
      await Promise.race([gone, sleep(3000)]);
      proc.kill();
      await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
    },
  };
}
