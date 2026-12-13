#!/usr/bin/env node
// Merge one run's iOS, Android and web videos into one captioned video per case.
//
//   node ${CLAUDE_PLUGIN_ROOT}/skills/triple-take/scripts/combine-video.mjs <run-dir> [--keep-sprite]
//
// Layout (1528 x 1302):
//   ┌──────────────────────── case title · Expect: ... · verdict ───────────────────────┐
//   │  iOS · device · pass   │  Android · device · pass  │  Web · Chrome · pass          │
//   │       video            │        video              │        video                  │
//   │  Step 3/7  Tap ...     │  Step 5/7  Check ...      │  Step 2/2  Scroll ...         │
//   └────────────────────────────────────────────────────────────────────────────────────┘
// All three start together; each column runs on its own clock (platforms differ
// in speed) and holds its last frame until the longest one ends. Each column's
// caption shows the step running at that moment in its own video.
//
// Captions come from manifest.json (record-evidence.mjs): `label:` on a step if
// set, else a plain description; the case title from the flow's `name:`, the
// expected result from a `# expect:` comment. A labelled step hides the steps
// inside it (a labelled runFlow shows as one step).
//
// Text is drawn by headless Chrome into one sprite (this ffmpeg build has no
// drawtext), then cut and overlaid by ffmpeg. Writes <run-dir>/combined-<case>.mp4
// and adds `combined` to manifest.json.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';

const dir = resolve(process.argv[2] || '');
const keepSprite = process.argv.includes('--keep-sprite');
if (!process.argv[2] || !existsSync(join(dir, 'manifest.json'))) {
  console.error('usage: combine-video.mjs <run-dir>   (a folder with manifest.json)');
  process.exit(2);
}

// ── layout ──────────────────────────────────────────────────────────────────
const M = 24, GAP = 20, COLW = 480, BANNER = 150, HEAD = 64, VIDH = 900, CAP = 120;
const W = 2 * M + 3 * COLW + 2 * GAP; // 1528
const H = M + BANNER + GAP + HEAD + VIDH + CAP + M; // 1302
const colX = i => M + i * (COLW + GAP);
const Y = { banner: M, head: M + BANNER + GAP, video: M + BANNER + GAP + HEAD, cap: M + BANNER + GAP + HEAD + VIDH };
const PLATFORMS = ['ios', 'android', 'web'];
const NAME = { ios: 'iOS', android: 'Android', web: 'Web' };
const TAIL = 2.5; // seconds of the final state after the longest video ends

// ── chrome for text ─────────────────────────────────────────────────────────
function findChrome() {
  const fixed = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ];
  for (const p of fixed) if (existsSync(p)) return p;
  // maestro-runner downloads its own Chromium for web flows
  const mr = join(homedir(), '.maestro-runner/browsers');
  if (existsSync(mr))
    for (const d of readdirSync(mr).filter(d => d.startsWith('chromium-')).sort().reverse()) {
      const p = join(mr, d, 'Chromium.app/Contents/MacOS/Chromium');
      if (existsSync(p)) return p;
    }
  const pw = join(homedir(), 'Library/Caches/ms-playwright');
  if (existsSync(pw))
    for (const d of readdirSync(pw).filter(d => d.startsWith('chromium-')).sort().reverse()) {
      const p = join(pw, d, 'chrome-mac/Chromium.app/Contents/MacOS/Chromium');
      if (existsSync(p)) return p;
    }
  return null;
}
const CHROME = findChrome();
if (!CHROME) {
  console.error('combine-video: needs Chrome or Chromium to draw the captions (maestro-runner downloads one on its first web run)');
  process.exit(1);
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const durationOf = f => {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' });
  return Number(r.stdout.trim()) || 0;
};

// ── steps → timed captions ──────────────────────────────────────────────────
function captionsFor(run, videoSecs) {
  const steps = (run.steps || []).filter(s => s.atMs && run.recStartMs);
  // A labelled step hides the steps that start inside it (its subflow).
  const shown = [];
  let hideUntil = 0;
  for (const s of steps) {
    if (s.atMs < hideUntil) continue;
    shown.push(s);
    // older manifests have no flag: treat text not in our own wording as a label
    const OWN = /^(Open the app$|Close the app$|Open (https?:|the link)|Tap |Long-press |Type text$|Clear the text$|Check .+ is (shown|gone)$|Check the screen$|Wait for |Scroll|Swipe$|Go back$|Press |Hide the keyboard$|Run |Clear app data$)/;
    const labelled = s.labelled ?? !OWN.test(s.text);
    if (labelled && s.ms) hideUntil = s.atMs + s.ms;
  }
  // merge repeats of the same text
  const merged = shown.filter((s, i) => i === 0 || s.text !== shown[i - 1].text);
  const out = merged.map((s, i) => ({
    from: Math.max(0, (s.atMs - run.recStartMs) / 1000),
    text: s.text,
    status: s.status,
    n: i + 1,
    of: merged.length,
  }));
  out.forEach((c, i) => (c.to = i + 1 < out.length ? out[i + 1].from : videoSecs));
  return out.filter(c => c.to > c.from);
}

// ── main ────────────────────────────────────────────────────────────────────
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
const caseOf = f => f.split('/').pop().replace(/\.(web|ios|android)?\.?yaml$/, '').replace(/\.$/, '');
const cases = [...new Set(manifest.runs.map(r => caseOf(r.flow)))];
manifest.combined = [];

for (const id of cases) {
  const runs = Object.fromEntries(PLATFORMS.map(p => [p, manifest.runs.find(r => caseOf(r.flow) === id && r.platform === p)]));
  const any = Object.values(runs).filter(Boolean);
  const title = any.find(r => r.caseName)?.caseName || id;
  // native and web can expect different things (e.g. signed out on web)
  const expects = [...new Set(any.map(r => r.expect).filter(Boolean))];
  const verdict = any.some(r => r.status === 'fail') ? 'fail' : any.some(r => r.status !== 'pass') ? 'partial' : 'pass';

  const cols = PLATFORMS.map((p, i) => {
    const r = runs[p];
    const video = r?.video && existsSync(join(dir, r.video)) ? join(dir, r.video) : null;
    const secs = video ? durationOf(video) : 0;
    return { p, i, r, video, secs, caps: video ? captionsFor(r, secs) : [] };
  });
  const T = Math.max(3, ...cols.map(c => c.secs)) + TAIL;

  // ── sprite: every text block stacked vertically, one Chrome screenshot ──
  const blocks = []; // { key, w, h, html }
  const statusMark = s => (s === 'pass' || s === 'passed' ? '<b class="ok">✓</b>' : s === 'fail' || s === 'failed' ? '<b class="bad">✗</b>' : s === 'skip' ? '<b class="skip">–</b>' : '');
  blocks.push({
    key: 'banner', w: W - 2 * M, h: BANNER,
    html: `<div class="banner"><div class="t">${esc(title)}</div>${
      expects.map(e => `<div class="e">Expect: ${esc(e)}</div>`).join('')
    }<div class="v ${verdict}">${{ pass: 'All passed', fail: 'Failed', partial: 'Partly run' }[verdict]}</div></div>`,
  });
  for (const c of cols) {
    const st = c.r?.status || 'skip';
    blocks.push({
      key: `head-${c.p}`, w: COLW, h: HEAD,
      html: `<div class="head"><span class="pl">${NAME[c.p]}</span><span class="dev">${esc(c.r?.device || '')}</span><span class="st ${st}">${st}</span></div>`,
    });
    if (!c.video)
      blocks.push({
        key: `none-${c.p}`, w: COLW, h: VIDH,
        html: `<div class="none"><div>${NAME[c.p]}</div><p>${esc(c.r?.note || (c.r ? 'no video' : 'no flow for this platform'))}</p></div>`,
      });
    c.caps.forEach((cap, k) =>
      blocks.push({
        key: `cap-${c.p}-${k}`, w: COLW, h: CAP,
        html: `<div class="cap"><div class="n">Step ${cap.n} of ${cap.of} ${statusMark(cap.status)}</div><div class="x">${esc(cap.text)}</div></div>`,
      }),
    );
    if (c.video)
      blocks.push({
        key: `end-${c.p}`, w: COLW, h: CAP,
        html: `<div class="cap end ${st}"><div class="n">Finished</div><div class="x">${
          st === 'pass' ? 'Passed' : esc(('Failed: ' + (c.r?.error || '')).slice(0, 140))
        }</div></div>`,
      });
  }
  // Shelf-pack the blocks 3 across: headless Chrome clips tall screenshots
  // (about 3000 px), and a long flow has dozens of captions.
  let x = 0, y = 0, rowH = 0;
  for (const b of blocks) {
    if (x + b.w > W) (x = 0), (y += rowH), (rowH = 0);
    b.x = x;
    b.y = y;
    x += b.w + GAP;
    rowH = Math.max(rowH, b.h);
  }
  const spriteH = y + rowH + ((y + rowH) % 2);
  if (spriteH > 2800) console.error(`combine-video: ${blocks.length} captions make a ${spriteH}px sheet; Chrome may clip it`);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;background:#111214;width:${W}px;height:${spriteH + 240}px;overflow:hidden}
    *{box-sizing:border-box}
    body{font-family:-apple-system,"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP",sans-serif;color:#f2f2f0}
    .b{position:absolute;overflow:hidden}
    .banner{height:100%;padding:18px 26px;background:#1d1f23;border-radius:14px;position:relative}
    .banner .t{font-size:34px;font-weight:700;line-height:1.15;padding-right:200px}
    .banner .e{font-size:21px;color:#c9c9c4;margin-top:8px;line-height:1.3}
    .banner .v{position:absolute;right:24px;top:20px;font-size:20px;font-weight:700;padding:8px 16px;border-radius:999px}
    .v.pass,.st.pass{background:#1f6f46;color:#fff}.v.fail,.st.fail{background:#a3261f;color:#fff}
    .v.partial,.st.skip{background:#7a6400;color:#fff}
    .head{height:100%;display:flex;align-items:center;gap:12px;padding:0 4px}
    .pl{font-size:26px;font-weight:700}.dev{font-size:17px;color:#a9a9a4;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .st{font-size:15px;font-weight:700;text-transform:uppercase;padding:5px 12px;border-radius:999px}
    .none{height:100%;background:#1a1b1e;border:2px dashed #3a3b3f;border-radius:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:30px}
    .none div{font-size:30px;font-weight:700;color:#8d8d88}.none p{font-size:20px;color:#b9b9b4;line-height:1.4}
    .cap{height:100%;padding:12px 16px;background:#1d1f23;border-radius:0 0 14px 14px}
    .cap .n{font-size:16px;color:#a9a9a4;font-weight:600}
    .cap .x{font-size:23px;font-weight:600;line-height:1.25;margin-top:4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .cap.end.pass{background:#1f3d2c}.cap.end.fail{background:#4a1d1a}
    b.ok{color:#5ccf94}b.bad{color:#ff8a80}b.skip{color:#e0c050}
  </style></head><body>${blocks
    .map(b => `<div class="b" style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px">${b.html}</div>`)
    .join('')}</body></html>`;
  const htmlFile = join(dir, `.sprite-${id}.html`);
  const sprite = join(dir, `.sprite-${id}.png`);
  writeFileSync(htmlFile, html);
  const shot = spawnSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    // headless Chrome's screenshot is shorter than the window: pad it, the crops are exact
    `--window-size=${W},${spriteH + 240}`, `--screenshot=${sprite}`, `file://${htmlFile}`], { encoding: 'utf8' });
  const got = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=height', '-of', 'csv=p=0', sprite], { encoding: 'utf8' });
  if (existsSync(sprite) && Number(got.stdout.trim()) < spriteH) {
    console.error(`combine-video: Chrome drew ${got.stdout.trim()}px of ${spriteH}px; captions would be cut`);
    process.exit(1);
  }
  if (!existsSync(sprite)) {
    console.error(`combine-video: Chrome did not draw the captions\n${shot.stderr}`);
    process.exit(1);
  }

  // ── ffmpeg graph ──
  const inputs = ['-f', 'lavfi', '-i', `color=c=0x111214:s=${W}x${H}:r=30:d=${T.toFixed(2)}`];
  const vids = cols.filter(c => c.video);
  vids.forEach(c => inputs.push('-i', c.video));
  const spriteIdx = 1 + vids.length;
  inputs.push('-loop', '1', '-framerate', '30', '-t', T.toFixed(2), '-i', sprite);

  const f = [];
  f.push(`[${spriteIdx}:v]split=${blocks.length}${blocks.map((_, k) => `[s${k}]`).join('')}`);
  blocks.forEach((b, k) => f.push(`[s${k}]crop=${b.w}:${b.h}:${b.x}:${b.y}[b${k}]`));
  vids.forEach((c, k) =>
    f.push(`[${k + 1}:v]setpts=PTS-STARTPTS,fps=30,scale=${COLW}:${VIDH}:force_original_aspect_ratio=decrease,` +
      `pad=${COLW}:${VIDH}:(ow-iw)/2:(oh-ih)/2:color=black,tpad=stop_mode=clone:stop_duration=${T.toFixed(2)}[v${c.p}]`),
  );
  let cur = '0:v', n = 0;
  const lay = (src, x, yy, enable) => {
    const out = `o${n++}`;
    f.push(`[${cur}][${src}]overlay=${x}:${yy}:eof_action=pass${enable ? `:enable='${enable}'` : ''}[${out}]`);
    cur = out;
  };
  const idx = key => blocks.findIndex(b => b.key === key);
  lay(`b${idx('banner')}`, M, Y.banner);
  for (const c of cols) {
    lay(`b${idx(`head-${c.p}`)}`, colX(c.i), Y.head);
    if (c.video) lay(`v${c.p}`, colX(c.i), Y.video);
    else lay(`b${idx(`none-${c.p}`)}`, colX(c.i), Y.video);
    c.caps.forEach((cap, k) => lay(`b${idx(`cap-${c.p}-${k}`)}`, colX(c.i), Y.cap, `between(t,${cap.from.toFixed(2)},${cap.to.toFixed(2)})`));
    if (c.video) lay(`b${idx(`end-${c.p}`)}`, colX(c.i), Y.cap, `gte(t,${c.secs.toFixed(2)})`);
  }
  const outFile = join(dir, `combined-${id}.mp4`);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', f.join(';'), '-map', `[${cur}]`,
    '-t', T.toFixed(2), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', outFile],
    { encoding: 'utf8' });
  if (!keepSprite) rmSync(htmlFile, { force: true }), rmSync(sprite, { force: true });
  if (r.status !== 0) {
    console.error(`combine-video: ffmpeg failed for ${id}\n${r.stderr}`);
    process.exit(1);
  }
  manifest.combined.push({ case: id, title, video: `combined-${id}.mp4`, seconds: Math.round(T) });
  console.log(`combined: ${outFile} (${Math.round(T)}s)`);
}
writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
