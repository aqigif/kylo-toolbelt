#!/usr/bin/env node
// Run Maestro flows on iOS, Android and web, and screen-record each run.
//
//   node ${CLAUDE_PLUGIN_ROOT}/skills/triple-take/scripts/record-evidence.mjs <flow> [<flow>...] [options]
//
//   <flow>            a flow file, or a substring of a path under .maestro/flows/.
//                     `<name>.yaml` runs on iOS + Android, `.ios.yaml` / `.android.yaml`
//                     on one, `.web.yaml` on web (same routing as run-test.sh).
//   --env NAME        .maestro/.env.NAME (default development)
//   --set KEY=VALUE   extra or overriding flow env, e.g. --set APP_ID=com.example.app
//   --platforms LIST  ios,android,web (default: all three)
//   --ios UDID        iOS simulator (default: the booted one)
//   --android SERIAL  Android device (default: the first one adb lists)
//   --boot            boot iPhone 17 / the first AVD when none is running
//   --label TEXT      tag for this run, e.g. before / after (default: none)
//   --out DIR         output folder (default .maestro/reports/evidence/<timestamp>)
//   --sequential      one platform at a time (default: all three at once)
//   --no-combine      skip the side-by-side captioned video per case
//
// Writes <out>/<platform>-<flow>.mp4 per run, plus manifest.json, which
// evidence-page.mjs turns into a page. Exit code 1 if any run failed.
//
// Recording, per platform:
//   iOS      simctl io recordVideo, stopped with SIGINT and waited on
//   Android  the emulator console recorder (adb emu screenrecord): it stops
//            cleanly on request, where `adb shell screenrecord` + SIGINT left
//            broken files. 3 min per segment, so long runs are chained.
//   web      maestro-runner has no web video; web-screencast.mjs attaches to
//            its Chrome over DevTools instead.
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  statSync,
  readdirSync,
} from 'node:fs';
import { join, basename, resolve, dirname } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
// The project is the git repo you run this from (it needs .maestro/). Paths you
// pass are resolved against where you ran it, before moving to the repo root.
const CWD = process.cwd();
const ROOT = (() => {
  const r = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : CWD;
})();
process.chdir(ROOT);
const rel = (f) => (f.startsWith(ROOT + '/') ? f.slice(ROOT.length + 1) : f);

// ── args ────────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const opt = { env: 'development', platforms: 'ios,android,web', set: [], flows: [] };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  const val = () => argv[++i];
  if (a === '--env') opt.env = val();
  else if (a === '--set') opt.set.push(val());
  else if (a === '--platforms') opt.platforms = val();
  else if (a === '--ios') opt.ios = val();
  else if (a === '--android') opt.android = val();
  else if (a === '--label') opt.label = val();
  else if (a === '--out') opt.out = val();
  else if (a === '--boot') opt.boot = true;
  else if (a === '--sequential') opt.sequential = true;
  else if (a === '--no-combine') opt.noCombine = true;
  else if (a.startsWith('-')) die(`unknown option ${a}`);
  else opt.flows.push(a);
}
if (!opt.flows.length) die('name at least one flow (file path or substring of .maestro/flows/)');
const platforms = new Set(opt.platforms.split(',').map(s => s.trim().toLowerCase()));

function die(msg) {
  console.error(`record-evidence: ${msg}`);
  process.exit(2);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (plat, msg) => console.log(`[${plat.padEnd(7)}] ${msg}`);

// ── tools ───────────────────────────────────────────────────────────────────
const which = (cmd, fallback) => {
  const r = spawnSync('sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' });
  return r.stdout.trim() || fallback;
};
const MAESTRO = which('maestro', join(homedir(), '.maestro/bin/maestro'));
const RUNNER = which('maestro-runner', join(homedir(), '.maestro-runner/bin/maestro-runner'));
const ADB = which('adb', join(homedir(), 'Library/Android/sdk/platform-tools/adb'));
const EMULATOR = join(homedir(), 'Library/Android/sdk/emulator/emulator');
if (!which('ffmpeg', '')) die('ffmpeg is required (brew install ffmpeg)');

// ── env ─────────────────────────────────────────────────────────────────────
// Env files are picocli argfiles: -e "KEY=VALUE" per line (see .maestro/README.md).
const envFile = `.maestro/.env.${opt.env}`;
if (!existsSync(envFile)) die(`missing ${envFile}`);
const env = {};
for (const line of readFileSync(envFile, 'utf8').split('\n')) {
  const m = line.match(/^-e\s+"?([A-Z0-9_]+)=(.*?)"?\s*$/);
  if (m) env[m[1]] = m[2];
}
for (const kv of opt.set) {
  const i = kv.indexOf('=');
  if (i < 1) die(`--set wants KEY=VALUE, got ${kv}`);
  env[kv.slice(0, i)] = kv.slice(i + 1);
}
const envArgs = engine => [
  ...Object.entries(env).flatMap(([k, v]) => ['-e', `${k}=${v}`]),
  '-e',
  `E2E_ENGINE=${engine}`,
];
const secrets = Object.entries(env)
  .filter(([k]) => /PASSWORD|SECRET|TOKEN/.test(k))
  .map(([, v]) => v)
  .filter(Boolean);
const scrub = s => secrets.reduce((acc, v) => acc.split(v).join('***'), s);

// ── flows ───────────────────────────────────────────────────────────────────
const allFlows = [];
const walk = d => {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (p.endsWith('.yaml')) allFlows.push(p);
  }
};
walk('.maestro/flows');
const flows = [];
for (const f of opt.flows) {
  const asPath = resolve(CWD, f);
  if (existsSync(asPath) && statSync(asPath).isFile()) flows.push(asPath);
  else {
    const hits = allFlows.filter(p => p.includes(f));
    if (!hits.length) die(`no flow matches "${f}"`);
    flows.push(...hits.map(p => resolve(p)));
  }
}
const platformsOf = f =>
  f.endsWith('.web.yaml')
    ? ['web']
    : f.endsWith('.ios.yaml')
    ? ['ios']
    : f.endsWith('.android.yaml')
    ? ['android']
    : ['ios', 'android'];
const lanes = { ios: [], android: [], web: [] };
for (const f of [...new Set(flows)])
  for (const p of platformsOf(f)) if (platforms.has(p)) lanes[p].push(f);

// ── output ──────────────────────────────────────────────────────────────────
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const OUT = resolve(
  opt.out ? resolve(CWD, opt.out) : `.maestro/reports/evidence/${stamp}${opt.label ? '-' + opt.label : ''}`,
);
mkdirSync(OUT, { recursive: true });
const git = (...a) => {
  try {
    return execFileSync('git', a, { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
};

// ── devices ─────────────────────────────────────────────────────────────────
function bootedIos() {
  const r = spawnSync('xcrun', ['simctl', 'list', 'devices', 'booted', '-j'], { encoding: 'utf8' });
  const devs = Object.values(JSON.parse(r.stdout || '{"devices":{}}').devices).flat();
  return devs.find(d => d.state === 'Booted');
}
async function iosDevice() {
  if (opt.ios) {
    const r = spawnSync('xcrun', ['simctl', 'list', 'devices', '-j'], { encoding: 'utf8' });
    const hit = Object.values(JSON.parse(r.stdout || '{"devices":{}}').devices)
      .flat()
      .find(x => x.udid === opt.ios);
    return { udid: opt.ios, name: hit?.name };
  }
  let d = bootedIos();
  if (!d && opt.boot) {
    const r = spawnSync('xcrun', ['simctl', 'list', 'devices', 'available', '-j'], {
      encoding: 'utf8',
    });
    const all = Object.values(JSON.parse(r.stdout).devices).flat();
    const pick =
      all.find(x => x.name === 'iPhone 17') || all.find(x => x.name.startsWith('iPhone'));
    if (pick) {
      spawnSync('xcrun', ['simctl', 'boot', pick.udid]);
      spawnSync('xcrun', ['simctl', 'bootstatus', pick.udid, '-b'], { stdio: 'ignore' });
      d = pick;
    }
  }
  return d ? { udid: d.udid, name: d.name } : null;
}
const adbDevices = () =>
  spawnSync(ADB, ['devices'], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter(l => /\tdevice$/.test(l))
    .map(l => l.split('\t')[0]);
async function androidDevice() {
  if (opt.android) return { serial: opt.android };
  let s = adbDevices()[0];
  if (!s && opt.boot && existsSync(EMULATOR)) {
    const avd = spawnSync(EMULATOR, ['-list-avds'], { encoding: 'utf8' })
      .stdout.trim()
      .split('\n')[0];
    if (avd) {
      spawn(EMULATOR, ['-avd', avd, '-no-snapshot-save', '-no-boot-anim'], {
        detached: true,
        stdio: 'ignore',
      }).unref();
      for (let i = 0; i < 120 && !s; i++) {
        await sleep(2000);
        s = adbDevices()[0];
      }
      for (let i = 0; i < 90 && s; i++) {
        const b = spawnSync(ADB, ['-s', s, 'shell', 'getprop', 'sys.boot_completed'], {
          encoding: 'utf8',
        }).stdout.trim();
        if (b === '1') break;
        await sleep(2000);
      }
    }
  }
  if (!s) return null;
  const name = spawnSync(ADB, ['-s', s, 'emu', 'avd', 'name'], { encoding: 'utf8' })
    .stdout.split('\n')[0]
    .trim();
  return { serial: s, name: name || s };
}
const hasIosApp = (udid, id) =>
  spawnSync('xcrun', ['simctl', 'get_app_container', udid, id], { stdio: 'ignore' }).status === 0;
const hasAndroidApp = (serial, id) =>
  spawnSync(ADB, ['-s', serial, 'shell', 'pm', 'path', id], { encoding: 'utf8' }).stdout.includes(
    'package:',
  );

// ── recorders ───────────────────────────────────────────────────────────────
// Each returns stop(): Promise<void> that leaves a finished file at `file`.
function recordIos(udid, file) {
  const p = spawn('xcrun', ['simctl', 'io', udid, 'recordVideo', '--force', '--codec=h264', file], {
    stdio: 'ignore',
  });
  const done = new Promise(r => p.on('exit', r));
  return async () => {
    p.kill('SIGINT');
    await Promise.race([done, sleep(30000)]);
  };
}

// The console recorder caps a file at 180 s; roll over a little before that.
const SEGMENT_MS = Number(process.env.FACTORY_ANDROID_SEGMENT_SEC || 175) * 1000;
function recordAndroid(serial, file) {
  // Console recorder: webm on the host, max 180 s, so chain segments.
  const segDir = `${file}.parts`;
  mkdirSync(segDir, { recursive: true });
  const emu = (...a) => spawnSync(ADB, ['-s', serial, 'emu', ...a], { encoding: 'utf8' });
  let stopping = false;
  const segs = [];
  const loop = (async () => {
    while (!stopping) {
      const seg = join(segDir, `seg${segs.length}.webm`);
      emu('screenrecord', 'start', '--time-limit', '180', '--bit-rate', '6000000', seg);
      segs.push(seg);
      const t0 = Date.now();
      while (!stopping && Date.now() - t0 < SEGMENT_MS) await sleep(250);
      emu('screenrecord', 'stop');
      // the console writes the file shortly after stop
      for (let i = 0; i < 40; i++) {
        await sleep(250);
        if (existsSync(seg) && statSync(seg).size > 0) break;
      }
    }
  })();
  return async () => {
    stopping = true;
    await loop;
    await sleep(1000);
    const ok = segs.filter(s => existsSync(s) && statSync(s).size > 0);
    if (!ok.length) return;
    const list = join(segDir, 'list.txt');
    writeFileSync(list, ok.map(s => `file '${s}'`).join('\n'));
    // segments share one codec: join without re-encoding; normalise() encodes once
    spawnSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      list,
      '-c',
      'copy',
      file,
    ]);
    rmSync(segDir, { recursive: true, force: true });
  };
}

function recordWeb(profile, file) {
  const p = spawn(
    process.execPath,
    [join(HERE, 'web-screencast.mjs'), '--profile', profile, '--out', file],
    {
      stdio: ['ignore', 'ignore', 'pipe'],
    },
  );
  let err = '';
  p.stderr.on('data', d => (err += d));
  const done = new Promise(r => p.on('exit', r));
  return async () => {
    // It ends by itself when the runner closes Chrome; nudge it if not.
    const t = setTimeout(() => p.kill('SIGTERM'), 15000);
    await done;
    clearTimeout(t);
    if (err.trim()) log('web', err.trim());
  };
}

// h264 mp4, at most 1280 tall: plays in Slack, GitHub and every browser.
const ENCODE = [
  '-vf',
  "scale=-2:'min(1280,ih)'",
  '-c:v',
  'libx264',
  '-preset',
  'veryfast',
  '-crf',
  '28',
  '-pix_fmt',
  'yuv420p',
  '-movflags',
  '+faststart',
  '-an',
];
function normalise(raw, file) {
  if (!existsSync(raw)) return false;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, ...ENCODE, file]);
  if (r.status === 0) rmSync(raw, { force: true });
  return r.status === 0;
}
const durationOf = f => {
  const r = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f],
    { encoding: 'utf8' },
  );
  return Math.round(Number(r.stdout.trim()) * 10) / 10 || null;
};
const poster = video => {
  const jpg = video.replace(/\.mp4$/, '.jpg');
  // The last frame shows where the flow got to. Simulator video has a variable
  // frame rate, so seeking to "end - n" can land between frames: decode the
  // tail and keep the last frame instead, the whole file if the tail is empty.
  for (const seek of [['-sseof', '-3'], []]) {
    spawnSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      ...seek,
      '-i',
      video,
      '-vf',
      'scale=-2:480,format=yuvj420p',
      '-update',
      '1',
      jpg,
    ]);
    if (existsSync(jpg) && statSync(jpg).size > 0) return basename(jpg);
  }
  return null;
};

// ── steps and case text, for captions ──────────────────────────────────────
// Each step: { atMs (epoch), ms, status, text }. Maestro CLI writes
// commands.json under --debug-output; maestro-runner writes flows/flow-*.json.
const findFiles = (dir, test, out = []) => {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) findFiles(p, test, out);
    else if (test(e.name)) out.push(p);
  }
  return out;
};
const SILENT = /^(defineVariables|applyConfiguration|waitForAnimationToEnd|takeScreenshot|startRecording|stopRecording|repeat|retry|evalScript|runScript)/i;
const target = (o = {}) => {
  const sel = o.selector || o;
  const v = sel.idRegex || sel.id || sel.textRegex || sel.text || o.element?.id || o.element?.text;
  return v ? readableId(String(v).replace(/^\^|\$$/g, '')) : '';
};
// testIDs read better as words: btn-alert-modal-close -> "the alert modal close button"
function readableId(id) {
  if (!/^[a-z0-9]+([-_][a-z0-9]+)+$/i.test(id)) return id; // visible text: keep as is
  const parts = id.split(/[-_]/);
  const kinds = { btn: 'button', button: 'button', tab: 'tab', screen: 'screen', input: 'field', field: 'field', list: 'list', modal: 'pop-up', menu: 'menu item', link: 'link', toggle: 'switch', switch: 'switch' };
  const kind = kinds[parts[0].toLowerCase()];
  const words = (kind ? parts.slice(1) : parts).join(' ');
  return kind ? `the ${words} ${kind}` : words;
}
function describe(type, o = {}) {
  const t = type.replace(/Command$/, '').replace(/^tapOnElement$/, 'tapOn');
  if (SILENT.test(t)) return null;
  const x = target(o);
  const verbs = {
    launchApp: () => 'Open the app',
    stopApp: () => 'Close the app',
    openLink: () => 'Open ' + (o.link || o.url || 'the link'),
    tapOn: () => `Tap ${x || 'the screen'}`,
    tapOnPoint: () => 'Tap the screen',
    longPressOn: () => `Long-press ${x}`,
    // never show typed text: it can be a password
    inputText: () => 'Type text',
    inputRandomText: () => 'Type text',
    eraseText: () => 'Clear the text',
    assertVisible: () => `Check ${x} is shown`,
    assertNotVisible: () => `Check ${x} is gone`,
    assertCondition: () => 'Check the screen',
    extendedWaitUntil: () => `Wait for ${target(o.visibleCondition || o.visible || o.notVisible) || 'the screen'}`,
    scroll: () => 'Scroll',
    scrollUntilVisible: () => `Scroll to ${x}`,
    swipe: () => 'Swipe',
    back: () => 'Go back',
    pressKey: () => `Press ${o.code || o.key || 'a key'}`,
    hideKeyboard: () => 'Hide the keyboard',
    runFlow: () => `Run ${basename(String(o.sourceDescription || o.file || o.path || 'steps')).replace(/\.ya?ml$/, '')}`,
    clearState: () => 'Clear app data',
  };
  return (verbs[t] || (() => t.replace(/([A-Z])/g, ' $1').toLowerCase()))();
}
function readSteps(reportDir, platform) {
  try {
    if (platform === 'web') {
      const f = findFiles(reportDir, n => /^flow-\d+\.json$/.test(n))[0];
      if (!f) return [];
      return JSON.parse(readFileSync(f, 'utf8')).commands
        .map(c => {
          const text = c.label || describe(c.type, c.params || {});
          return text && { atMs: Date.parse(c.startTime), ms: c.duration, status: c.status, text, labelled: !!c.label };
        })
        .filter(Boolean);
    }
    const f = findFiles(reportDir, n => n === 'commands.json')[0];
    if (!f) return [];
    return JSON.parse(readFileSync(f, 'utf8'))
      .map(c => {
        const [type, o] = Object.entries(c.command || {})[0] || [];
        if (!type) return null;
        const text = o?.label || describe(type, o);
        const st = (c.metadata?.status || '').toLowerCase();
        return text && {
          atMs: c.metadata?.timestamp,
          ms: c.metadata?.duration,
          status: st === 'completed' ? 'passed' : st === 'failed' ? 'failed' : st,
          text,
          labelled: !!o?.label,
        };
      })
      .filter(s => s && s.atMs);
  } catch {
    return [];
  }
}
// Case title from the flow's `name:`, expected result from a `# expect:` line.
function readCase(flow) {
  const y = readFileSync(flow, 'utf8');
  const name = y.match(/^name:\s*["']?(.+?)["']?\s*$/m)?.[1];
  const expect = y.match(/^#\s*expect:\s*(.+)$/im)?.[1]?.trim();
  return { ...(name && { caseName: name }), ...(expect && { expect }) };
}

// ── run one flow on one platform ────────────────────────────────────────────
function run(cmd, args, logFile) {
  return new Promise(res => {
    const p = spawn(cmd, args, { env: { ...process.env, MAESTRO_CLI_NO_ANALYTICS: '1' } });
    let out = '';
    p.stdout.on('data', d => (out += d));
    p.stderr.on('data', d => (out += d));
    p.on('exit', code => {
      writeFileSync(logFile, scrub(out));
      res(code === 0);
    });
  });
}

const slug = f =>
  basename(f)
    .replace(/\.ya?ml$/, '')
    .replace(/[^a-zA-Z0-9.-]+/g, '-');

async function lane(platform, device) {
  const results = [];
  for (const flow of lanes[platform]) {
    const name = slug(flow);
    const base = join(OUT, `${platform}-${name}`);
    const relFlow = rel(flow);
    const entry = {
      platform,
      flow: relFlow,
      device: device?.name || device?.udid || device?.serial || 'chrome',
      startedAt: new Date().toISOString(),
    };
    log(platform, relFlow);
    let ok;
    const t0 = Date.now();
    if (platform === 'web') {
      const profile = join(tmpdir(), `factory-web-${process.pid}-${name}`);
      rmSync(profile, { recursive: true, force: true });
      mkdirSync(profile, { recursive: true });
      const stop = recordWeb(profile, `${base}.raw.mp4`);
      ok = await run(
        RUNNER,
        [
          '--platform',
          'web',
          '--user-data-dir',
          profile,
          '--window-size',
          process.env.MAESTRO_WINDOW_SIZE || '390x844',
          '--artifacts',
          'on-failure',
          '--output',
          `${base}.report`,
          '--flatten',
          ...envArgs('runner'),
          'test',
          flow,
        ],
        `${base}.log`,
      );
      await stop();
      rmSync(profile, { recursive: true, force: true });
      const side = `${base}.raw.mp4.json`;
      if (existsSync(side)) {
        entry.recStartMs = JSON.parse(readFileSync(side, 'utf8')).startMs;
        rmSync(side, { force: true });
      }
    } else {
      const raw = `${base}.raw.${platform === 'ios' ? 'mp4' : 'webm'}`;
      const stop =
        platform === 'ios' ? recordIos(device.udid, raw) : recordAndroid(device.serial, raw);
      entry.recStartMs = Date.now(); // video time 0, give or take the recorder's start-up
      await sleep(1500); // let the recorder spin up before the app moves
      ok = await run(
        MAESTRO,
        [
          '--device',
          device.udid || device.serial,
          'test',
          '--debug-output',
          `${base}.report`,
          ...envArgs('cli'),
          flow,
        ],
        `${base}.log`,
      );
      await sleep(1500); // keep the final state on screen
      await stop();
    }
    entry.seconds = Math.round((Date.now() - t0) / 1000);
    entry.status = ok ? 'pass' : 'fail';
    const raw = [`${base}.raw.mp4`, `${base}.raw.webm`].find(
      f => existsSync(f) && statSync(f).size > 1024,
    );
    if (raw && normalise(raw, `${base}.mp4`)) {
      entry.video = basename(`${base}.mp4`);
      entry.videoSeconds = durationOf(`${base}.mp4`);
      entry.poster = poster(`${base}.mp4`);
    } else entry.note = 'no video captured';
    entry.log = basename(`${base}.log`);
    entry.steps = readSteps(`${base}.report`, platform);
    Object.assign(entry, readCase(flow));
    if (!ok) entry.error = lastError(`${base}.log`);
    log(
      platform,
      `${entry.status.toUpperCase()} ${relFlow} (${entry.seconds}s)${entry.video ? '' : ' - no video'}`,
    );
    results.push(entry);
  }
  return results;
}
const lastError = logFile => {
  const lines = readFileSync(logFile, 'utf8')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);
  const hit = [...lines].reverse().find(l => /fail|error|not found|assert/i.test(l));
  return (hit || lines.at(-1) || '').slice(0, 300);
};
const skipped = (platform, why) =>
  lanes[platform].map(f => ({
    platform,
    flow: rel(f),
    status: 'skip',
    note: why,
  }));

// ── main ────────────────────────────────────────────────────────────────────
const jobs = [];
const skips = [];
if (lanes.ios.length) {
  const d = await iosDevice();
  if (!d) skips.push(...skipped('ios', 'no booted simulator (pass --boot or --ios UDID)'));
  else if (!hasIosApp(d.udid, env.APP_ID))
    skips.push(...skipped('ios', `${env.APP_ID} is not installed on ${d.name || d.udid}`));
  else jobs.push(['ios', d]);
}
if (lanes.android.length) {
  const d = await androidDevice();
  if (!d) skips.push(...skipped('android', 'no Android device (pass --boot or --android SERIAL)'));
  else if (!d.serial.startsWith('emulator-'))
    skips.push(
      ...skipped('android', `${d.serial} is not an emulator; the console recorder needs one`),
    );
  else if (!hasAndroidApp(d.serial, env.APP_ID))
    skips.push(...skipped('android', `${env.APP_ID} is not installed on ${d.name}`));
  else jobs.push(['android', d]);
}
if (lanes.web.length) {
  let up = false;
  try {
    up = (await fetch(env.WEB_URL, { signal: AbortSignal.timeout(5000) })).ok;
  } catch {}
  if (!existsSync(RUNNER)) skips.push(...skipped('web', 'maestro-runner is not installed'));
  else if (!up)
    skips.push(...skipped('web', `${env.WEB_URL} is not answering (start \`yarn web\`)`));
  else jobs.push(['web', null]);
}
for (const s of skips) log(s.platform, `SKIP ${s.flow} - ${s.note}`);

const results = opt.sequential
  ? await jobs.reduce(
      async (acc, [p, d]) => [...(await acc), ...(await lane(p, d))],
      Promise.resolve([]),
    )
  : (await Promise.all(jobs.map(([p, d]) => lane(p, d)))).flat();

const manifest = {
  createdAt: new Date().toISOString(),
  label: opt.label || null,
  env: opt.env,
  appId: env.APP_ID,
  webUrl: env.WEB_URL,
  branch: git('rev-parse', '--abbrev-ref', 'HEAD'),
  commit: git('rev-parse', '--short', 'HEAD'),
  dirty: git('status', '--porcelain', '--untracked-files=no') !== '',
  runs: [...results, ...skips].sort(
    (a, b) => a.flow.localeCompare(b.flow) || a.platform.localeCompare(b.platform),
  ),
};
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));

// One captioned video per case with the platforms side by side (combine-video.mjs).
if (!opt.noCombine && manifest.runs.some(r => r.video)) {
  const c = spawnSync(process.execPath, [join(HERE, 'combine-video.mjs'), OUT], { stdio: 'inherit' });
  if (c.status !== 0) console.error('record-evidence: combined video failed; the per-platform videos are fine');
}

console.log(`\n════════ evidence: ${OUT}`);
for (const r of manifest.runs)
  console.log(
    `  ${r.status.toUpperCase().padEnd(4)}  ${r.platform.padEnd(7)}  ${r.flow}${
      r.note ? '  - ' + r.note : ''
    }`,
  );
process.exit(manifest.runs.some(r => r.status === 'fail') ? 1 : 0);
