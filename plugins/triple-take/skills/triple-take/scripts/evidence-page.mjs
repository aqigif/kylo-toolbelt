#!/usr/bin/env node
// Turn one or more record-evidence.mjs runs into a review page.
//
//   node ${CLAUDE_PLUGIN_ROOT}/skills/triple-take/scripts/evidence-page.mjs <run-dir> [<run-dir>...] [options]
//
//   --title TEXT     page heading (default: "Test evidence")
//   --pr N           PR number, linked from the page
//   --notes FILE     markdown-ish notes shown above the videos (cases, caveats)
//   --out DIR        where to write the page (default: the first run dir)
//
// Writes <out>/index.html with the videos beside it, ready for the artifact
// server's publish_files (index.html + *.mp4 + *.jpg), and <out>/pr-comment.md,
// a results table to paste into the PR or the Slack release thread.
// Several run dirs (e.g. --label before and after) become sections, in order.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const dirs = [];
const opt = { title: 'Test evidence' };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--title') opt.title = argv[++i];
  else if (a === '--pr') opt.pr = argv[++i];
  else if (a === '--notes') opt.notes = argv[++i];
  else if (a === '--out') opt.out = argv[++i];
  else dirs.push(resolve(a));
}
if (!dirs.length) {
  console.error(
    'usage: evidence-page.mjs <run-dir> [...] [--title T] [--pr N] [--notes FILE] [--out DIR]',
  );
  process.exit(2);
}
const OUT = resolve(opt.out || dirs[0]);
// PR links point at the repo you run this from (its origin remote).
const REPO_URL = (() => {
  // gh gives the repo's current name; a remote URL can be a pre-rename one.
  try {
    return execFileSync('gh', ['repo', 'view', '--json', 'url', '-q', '.url'], { encoding: 'utf8' }).trim();
  } catch {}
  try {
    const u = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
    return u.replace(/^git@github\.com:/, 'https://github.com/').replace(/\.git$/, '');
  } catch {
    return '';
  }
})();
mkdirSync(OUT, { recursive: true });

const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]),
  );
// Small markdown subset for notes: headings, bullets, **bold**, `code`, paragraphs.
const md = text =>
  text
    .split(/\n{2,}/)
    .map(block => {
      const inline = s =>
        esc(s)
          .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
          .replace(/`(.+?)`/g, '<code>$1</code>');
      const lines = block.split('\n');
      if (/^#{1,3} /.test(lines[0]))
        return `<h3>${inline(lines[0].replace(/^#+ /, ''))}</h3>${
          lines.length > 1 ? md(lines.slice(1).join('\n')) : ''
        }`;
      if (lines.every(l => /^\s*[-*] /.test(l)))
        return `<ul>${lines
          .map(l => `<li>${inline(l.replace(/^\s*[-*] /, ''))}</li>`)
          .join('')}</ul>`;
      return `<p>${lines.map(inline).join('<br>')}</p>`;
    })
    .join('\n');

const PLAT = { ios: 'iOS', android: 'Android', web: 'Web' };
const ORDER = ['ios', 'android', 'web'];
const runs = dirs.map((d, idx) => {
  const m = JSON.parse(readFileSync(join(d, 'manifest.json'), 'utf8'));
  // Copy media next to index.html; prefix when merging several runs.
  const prefix = dirs.length > 1 ? `${idx + 1}-` : '';
  for (const x of m.combined || []) {
    const src = join(d, x.video);
    const dst = `${prefix}${x.video}`;
    if (resolve(OUT, dst) !== src && existsSync(src)) copyFileSync(src, join(OUT, dst));
    x.video = dst;
  }
  for (const r of m.runs) {
    for (const k of ['video', 'poster']) {
      if (!r[k]) continue;
      const src = join(d, r[k]);
      const dst = `${prefix}${r[k]}`;
      if (resolve(OUT, dst) !== src && existsSync(src)) copyFileSync(src, join(OUT, dst));
      r[k] = dst;
    }
  }
  return m;
});

const all = runs.flatMap(m => m.runs);
const count = s => all.filter(r => r.status === s).length;
const verdict = count('fail') ? 'fail' : count('skip') ? 'partial' : 'pass';
const verdictText = {
  pass: 'All runs passed',
  partial: 'Passed, with platforms skipped',
  fail: 'Some runs failed',
}[verdict];

const card = r => `
  <figure class="card ${r.status}">
    <figcaption>
      <span class="plat">${PLAT[r.platform]}</span>
      <span class="badge ${r.status}">${r.status}</span>
    </figcaption>
    ${
      r.video
        ? `<video controls preload="metadata" playsinline ${
            r.poster ? `poster="${esc(r.poster)}"` : ''
          } src="${esc(r.video)}"></video>`
        : `<div class="novideo">${esc(r.note || 'no video')}</div>`
    }
    <dl>
      ${r.device ? `<dt>Device</dt><dd>${esc(r.device)}</dd>` : ''}
      ${
        r.seconds != null
          ? `<dt>Run</dt><dd>${r.seconds}s${
              r.videoSeconds ? ` · video ${r.videoSeconds}s` : ''
            }</dd>`
          : ''
      }
      ${r.error ? `<dt>Error</dt><dd class="err">${esc(r.error)}</dd>` : ''}
    </dl>
  </figure>`;

const section = m => {
  // group by flow "case": strip the .web/.ios/.android suffix so one case = one row
  const caseOf = f =>
    basename(f)
      .replace(/\.(web|ios|android)?\.?yaml$/, '')
      .replace(/\.$/, '');
  const cases = [...new Set(m.runs.map(r => caseOf(r.flow)))];
  return `
  <section>
    ${m.label ? `<h2>${esc(m.label)}</h2>` : ''}
    <p class="meta"><code>${esc(m.branch)}</code> @ <code>${esc(m.commit)}</code>${
    m.dirty ? ' (uncommitted changes)' : ''
  } · env <code>${esc(m.env)}</code> · app <code>${esc(m.appId)}</code> · ${esc(
    new Date(m.createdAt).toLocaleString('en-GB', { timeZone: 'Asia/Tokyo' }),
  )} JST</p>
    ${cases
      .map(c => {
        const rs = m.runs
          .filter(r => caseOf(r.flow) === c)
          .sort((a, b) => ORDER.indexOf(a.platform) - ORDER.indexOf(b.platform));
        const both = (m.combined || []).find(x => x.case === c);
        return `<h3 class="case">${esc(both?.title || c)}</h3>${
          both ? `<video class="combined" controls preload="metadata" playsinline src="${esc(both.video)}"></video>` : ''
        }<div class="grid">${rs.map(card).join('')}</div>`;
      })
      .join('\n')}
  </section>`;
};

const notes = opt.notes && existsSync(opt.notes) ? md(readFileSync(opt.notes, 'utf8')) : '';

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(opt.title)}</title>
<meta name="claude:search" content="App test evidence report: screen recordings of the same test run on iOS, Android and web, side by side, each with a pass, fail or skip result. Shows the branch, commit and device for each run, like a QA sign-off or release check page.">
<style>
  :root { --bg:#f6f5f2; --fg:#1d1c1a; --muted:#6b6862; --line:#dedbd4; --card:#fff;
          --pass:#1f7a4d; --fail:#b3261e; --skip:#8a6d00; }
  @media (prefers-color-scheme: dark) {
    :root { --bg:#161514; --fg:#ecebe8; --muted:#9c988f; --line:#33312d; --card:#1f1e1c;
            --pass:#5ccf94; --fail:#ff8a80; --skip:#e0c050; }
  }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--fg);
         font: 15px/1.5 -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Segoe UI", sans-serif; }
  main { max-width: 1180px; margin: 0 auto; padding: 32px 20px 64px; }
  header h1 { font-size: 26px; margin: 0 0 6px; letter-spacing: -0.01em; }
  .verdict { display:inline-flex; gap:10px; align-items:center; font-weight:600; margin: 4px 0 18px; }
  .verdict .dot { width:10px; height:10px; border-radius:50%; background: var(--${
    verdict === 'partial' ? 'skip' : verdict
  }); }
  .counts { color: var(--muted); font-weight: 400; }
  .notes { background: var(--card); border:1px solid var(--line); border-radius:10px; padding: 4px 18px; margin-bottom: 28px; }
  .notes h3 { font-size: 15px; margin: 14px 0 4px; }
  h2 { font-size: 20px; margin: 36px 0 4px; border-top:1px solid var(--line); padding-top: 24px; }
  h3.case { font-size: 16px; margin: 22px 0 10px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .meta { color: var(--muted); font-size: 13px; margin: 0; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.92em; }
  .grid { display:grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; }
  .card { margin:0; background: var(--card); border:1px solid var(--line); border-radius: 12px; overflow:hidden;
          display:flex; flex-direction:column; }
  .card.fail { border-color: var(--fail); }
  figcaption { display:flex; justify-content:space-between; align-items:center; padding: 10px 14px; }
  .plat { font-weight: 600; }
  .badge { font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; }
  .badge.pass { color: var(--pass); } .badge.fail { color: var(--fail); } .badge.skip { color: var(--skip); }
  video { width:100%; max-height: 620px; background:#000; display:block; }
  video.combined { width:100%; max-height:none; border-radius:12px; margin-bottom:16px; background:#111214; }
  .novideo { aspect-ratio: 9/16; max-height: 300px; display:flex; align-items:center; justify-content:center;
             color: var(--muted); padding: 20px; text-align:center; font-size: 13px; border-block: 1px dashed var(--line); }
  dl { display:grid; grid-template-columns: auto 1fr; gap: 2px 12px; margin: 0; padding: 10px 14px 14px; font-size: 13px; }
  dt { color: var(--muted); } dd { margin:0; overflow-wrap:anywhere; }
  dd.err { color: var(--fail); font-family: ui-monospace, Menlo, monospace; font-size: 12px; }
  a { color: inherit; }
</style>
</head>
<body>
<main>
  <header>
    <h1>${esc(opt.title)}</h1>
    ${
      opt.pr
        ? `<p class="meta">PR <a href="${esc(REPO_URL)}/pull/${esc(
            opt.pr,
          )}">#${esc(opt.pr)}</a></p>`
        : ''
    }
    <div class="verdict"><span class="dot"></span>${verdictText}
      <span class="counts">${count('pass')} passed · ${count('fail')} failed · ${count(
  'skip',
)} skipped</span></div>
  </header>
  ${notes ? `<div class="notes">${notes}</div>` : ''}
  ${runs.map(section).join('\n')}
</main>
</body>
</html>
`;
writeFileSync(join(OUT, 'index.html'), html);

// Paste-ready table for the PR description or the release thread.
const icon = { pass: '✅', fail: '❌', skip: '⏭️' };
const rows = runs.flatMap(m =>
  m.runs.map(
    r =>
      `| ${m.label ? esc(m.label) + ' · ' : ''}\`${basename(r.flow)}\` | ${PLAT[r.platform]} | ${
        icon[r.status]
      } ${r.status} | ${r.device || ''} | ${
        r.status === 'fail' ? (r.error || '').replace(/\|/g, '\\|').slice(0, 120) : r.note || ''
      } |`,
  ),
);
writeFileSync(
  join(OUT, 'pr-comment.md'),
  [
    `### ${opt.title}`,
    '',
    `${verdictText}: ${count('pass')} passed, ${count('fail')} failed, ${count(
      'skip',
    )} skipped. Recordings: EVIDENCE_URL`,
    '',
    '| Flow | Platform | Result | Device | Note |',
    '|---|---|---|---|---|',
    ...rows,
    '',
  ].join('\n'),
);
console.log(
  `evidence page: ${join(OUT, 'index.html')}\nPR snippet:    ${join(OUT, 'pr-comment.md')}`,
);
