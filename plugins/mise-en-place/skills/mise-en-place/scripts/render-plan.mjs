#!/usr/bin/env node
// Render a mise-en-place plan.json into index.html beside it.
//
//   node ${CLAUDE_PLUGIN_ROOT}/skills/mise-en-place/scripts/render-plan.mjs <plan.json>
//
// Claude writes the small JSON; this script draws the page, so no tokens are
// spent writing HTML. The page is local: open it with `open index.html`.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const file = resolve(process.argv[2] || '');
if (!process.argv[2] || !existsSync(file)) {
  console.error('usage: render-plan.mjs <plan.json>');
  process.exit(2);
}
const p = JSON.parse(readFileSync(file, 'utf8'));
const dir = dirname(file);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const list = a => (Array.isArray(a) ? a : []);
const req = list(p.requirements), qs = list(p.questions), tasks = list(p.tasks), cases = list(p.cases);
const count = s => req.filter(r => r.status === s).length;
const openQ = qs.length + count('question');
const PL = { ios: 'iOS', android: 'Android', web: 'Web' };
const chips = a => list(a).map(x => `<span class="chip">${esc(PL[x] || x)}</span>`).join('');
const link = s => {
  const src = list(p.sources).find(x => x.label === s);
  return src?.url ? `<a href="${esc(src.url)}">${esc(s)}</a>` : esc(s);
};
const table = (head, rows) =>
  rows.length
    ? `<div class="scroll"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows
        .map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`)
        .join('')}</tbody></table></div>`
    : '<p class="none">None.</p>';

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title || 'Plan')}</title>
<style>
:root{color-scheme:light dark;--bg:light-dark(#fbfaf7,#141413);--ink:light-dark(#1c1b19,#ecebe7);--mute:light-dark(#6b6862,#9c988f);
--line:light-dark(#e2dfd8,#2f2d2a);--card:light-dark(#fff,#1d1c1a);--ok:light-dark(#1f7a4d,#5ccf94);--warn:light-dark(#8a6d00,#e0c050);--bad:light-dark(#b3261e,#ff8a80)}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 -apple-system,BlinkMacSystemFont,"Hiragino Sans","Segoe UI",sans-serif}
main{max-width:1100px;margin:0 auto;padding:32px 20px 64px}
h1{font-size:34px;line-height:1.1;margin:0 0 8px}h2{font-size:20px;margin:36px 0 10px}
.goal{font-size:18px;margin:0 0 18px}
.kpis{display:flex;flex-wrap:wrap;gap:12px;margin:0 0 8px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 16px}
.kpi b{display:block;font-size:26px}.kpi span{color:var(--mute);font-size:13px}
.kpi.bad b{color:var(--bad)}.kpi.ok b{color:var(--ok)}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}
th,td{text-align:left;padding:9px 12px;border-bottom:1px solid var(--line);vertical-align:top;font-size:15px}
th{font-size:13px;color:var(--mute);font-weight:600}
.st{font-weight:600;font-size:13px}.confirmed{color:var(--ok)}.assumed{color:var(--warn)}.question{color:var(--bad)}
.high{color:var(--bad);font-weight:600}
.chip{display:inline-block;font-size:12px;border:1px solid var(--line);border-radius:999px;padding:1px 8px;margin:0 4px 2px 0}
code{font:13px ui-monospace,Menlo,monospace;overflow-wrap:anywhere}
.designs{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}
figure{margin:0;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}
figure img{width:100%;display:block}figcaption{padding:8px 12px;font-size:14px;color:var(--mute)}
.none{color:var(--mute)}ul{padding-left:20px}a{color:inherit}
.blocked{border-left:4px solid var(--bad);padding:8px 14px;background:var(--card);border-radius:8px}
</style></head><body><main>
<h1>${esc(p.title || 'Plan')}</h1>
${p.goal ? `<p class="goal">${esc(p.goal)}</p>` : ''}
<div class="kpis">
  <div class="kpi"><b>${req.length}</b><span>requirements</span></div>
  <div class="kpi ok"><b>${count('confirmed')}</b><span>confirmed</span></div>
  <div class="kpi"><b>${count('assumed')}</b><span>assumed</span></div>
  <div class="kpi ${openQ ? 'bad' : 'ok'}"><b>${openQ}</b><span>open questions</span></div>
  <div class="kpi"><b>${tasks.length}</b><span>tasks</span></div>
  <div class="kpi"><b>${cases.length}</b><span>test cases</span></div>
</div>
${openQ ? '<p class="blocked">Open questions block building. Answer them first.</p>' : ''}

<h2>Open questions</h2>
${table(['', 'Question', 'Ask'], qs.map(q => [esc(q.id), esc(q.text), esc(q.ask || '')]))}

<h2>Requirements</h2>
${table(['', 'Requirement', 'Status', 'Platforms', 'Source'],
  req.map(r => [esc(r.id), esc(r.text), `<span class="st ${esc(r.status)}">${esc(r.status)}</span>`, chips(r.platforms), link(r.source)]))}

${list(p.designs).length ? `<h2>Designs</h2><div class="designs">${list(p.designs)
  .map(d => `<figure>${existsSync(join(dir, d.image || '')) ? `<img src="${esc(d.image)}" alt="">` : `<p class="none" style="padding:12px">missing: ${esc(d.image)}</p>`}<figcaption>${esc(d.note || '')}</figcaption></figure>`)
  .join('')}</div>` : ''}

<h2>Tasks</h2>
${table(['', 'Task', 'Size', 'Risk', 'After', 'Files', 'Reuse'],
  tasks.map(t => [esc(t.id), esc(t.title), esc(t.size || ''), `<span class="${t.risk === 'high' ? 'high' : ''}">${esc(t.risk || '')}</span>`,
    esc(list(t.deps).join(', ')), list(t.files).map(f => `<code>${esc(f)}</code>`).join('<br>'), list(t.reuse).map(r => `<code>${esc(r)}</code>`).join(', ')]))}

<h2>Test cases (for triple-take)</h2>
${table(['', 'Case', 'Expect', 'Platforms'], cases.map(c => [esc(c.id), esc(c.title), esc(c.expect), chips(c.platforms)]))}

<h2>Out of scope</h2>
${list(p.outOfScope).length ? `<ul>${list(p.outOfScope).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="none">None listed.</p>'}

<h2>Sources</h2>
<ul>${list(p.sources).map(s => `<li>${s.url ? `<a href="${esc(s.url)}">${esc(s.label)}</a>` : esc(s.label)}</li>`).join('')}</ul>
<p class="none">Rendered ${esc(new Date().toISOString().slice(0, 16).replace('T', ' '))} UTC from plan.json</p>
</main></body></html>
`;
writeFileSync(join(dir, 'index.html'), html);
console.log(`plan: ${join(dir, 'index.html')} (${req.length} requirements, ${openQ} open questions, ${tasks.length} tasks, ${cases.length} cases)`);
