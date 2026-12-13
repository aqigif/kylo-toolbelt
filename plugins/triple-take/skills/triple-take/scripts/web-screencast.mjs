#!/usr/bin/env node
// Record the Chrome that maestro-runner drives, over the DevTools protocol.
//
//   node ${CLAUDE_PLUGIN_ROOT}/skills/triple-take/scripts/web-screencast.mjs --profile DIR --out FILE.mp4
//
// maestro-runner has no video on web (`startRecording is not supported on web
// platform`). Run it with `--user-data-dir DIR` and Chrome writes its debug port
// to DIR/DevToolsActivePort; this script attaches as a second DevTools client,
// takes Page.startScreencast frames and encodes them with ffmpeg. Frames arrive
// only when the page repaints, so each one is held until the next one comes:
// the video keeps real time.
//
// It stops by itself when the browser closes (the runner closes it after the
// flow), or on SIGINT / SIGTERM. Needs Node 22 (global WebSocket) and ffmpeg.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const profile = arg('profile');
const out = arg('out');
const waitSec = Number(arg('wait', '120'));
if (!profile || !out) {
  console.error('usage: web-screencast.mjs --profile DIR --out FILE.mp4 [--wait SECONDS]');
  process.exit(2);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const portFile = join(profile, 'DevToolsActivePort');

// A port file left by an earlier run would point at a dead browser.
let endpoint;
for (let t = 0; t < waitSec * 4 && !endpoint; t++) {
  if (existsSync(portFile)) {
    const [port, path] = readFileSync(portFile, 'utf8').trim().split('\n');
    if (port && path) endpoint = `ws://127.0.0.1:${port}${path}`;
  }
  if (!endpoint) await sleep(250);
}
if (!endpoint) {
  console.error(`web-screencast: no browser appeared in ${profile} within ${waitSec}s`);
  process.exit(1);
}

const frameDir = join(tmpdir(), `web-screencast-${process.pid}`);
mkdirSync(frameDir, { recursive: true });
const frames = []; // { file, ts }

let nextId = 1;
const ws = new WebSocket(endpoint);
const send = (method, params = {}, sessionId) =>
  ws.send(JSON.stringify({ id: nextId++, method, params, ...(sessionId ? { sessionId } : {}) }));

const attached = new Set();
const attach = targetInfo => {
  if (targetInfo.type !== 'page' || attached.has(targetInfo.targetId)) return;
  attached.add(targetInfo.targetId);
  send('Target.attachToTarget', { targetId: targetInfo.targetId, flatten: true });
};

ws.addEventListener('open', () => {
  send('Target.setDiscoverTargets', { discover: true });
});

ws.addEventListener('message', ev => {
  const msg = JSON.parse(ev.data);
  switch (msg.method) {
    case 'Target.targetCreated':
      attach(msg.params.targetInfo);
      break;
    case 'Target.attachedToTarget': {
      const sid = msg.params.sessionId;
      send('Page.enable', {}, sid);
      send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 1 }, sid);
      break;
    }
    case 'Page.screencastFrame': {
      const { data, metadata, sessionId } = msg.params;
      const file = join(frameDir, `f${String(frames.length).padStart(6, '0')}.jpg`);
      writeFileSync(file, Buffer.from(data, 'base64'));
      frames.push({ file, ts: metadata.timestamp ?? Date.now() / 1000 });
      send('Page.screencastFrameAck', { sessionId }, msg.sessionId);
      break;
    }
  }
});

let finished = false;
const finish = why => {
  if (finished) return;
  finished = true;
  try {
    ws.close();
  } catch {}
  if (frames.length === 0) {
    console.error(`web-screencast: ${why}, but no frames were captured`);
    rmSync(frameDir, { recursive: true, force: true });
    process.exit(1);
  }
  // ffmpeg concat with per-frame durations = variable frame rate in real time.
  const lines = [];
  frames.forEach((f, i) => {
    const next = frames[i + 1];
    const dur = next ? Math.max(0.01, next.ts - f.ts) : 1;
    lines.push(`file '${f.file}'`, `duration ${dur.toFixed(3)}`);
  });
  lines.push(`file '${frames[frames.length - 1].file}'`);
  const list = join(frameDir, 'list.txt');
  writeFileSync(list, lines.join('\n'));
  const r = spawnSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      list,
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=30',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      out,
    ],
    { stdio: 'inherit' },
  );
  rmSync(frameDir, { recursive: true, force: true });
  const secs = frames[frames.length - 1].ts - frames[0].ts;
  // When video time 0 happened (epoch ms), so captions can follow the steps.
  writeFileSync(`${out}.json`, JSON.stringify({ startMs: Math.round(frames[0].ts * 1000) }));
  console.error(`web-screencast: ${why}; ${frames.length} frames, ${secs.toFixed(1)}s -> ${out}`);
  process.exit(r.status ?? 1);
};

ws.addEventListener('close', () => finish('browser closed'));
ws.addEventListener('error', () => finish('connection error'));
process.on('SIGINT', () => finish('stopped'));
process.on('SIGTERM', () => finish('stopped'));
