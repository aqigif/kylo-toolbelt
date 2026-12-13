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
const req = list(p.requirements), tasks = list(p.tasks), cases = list(p.cases);
// gaps (older plans used "questions": treat each as an open question gap)
const gaps = list(p.gaps).length ? list(p.gaps) : list(p.questions).map(q => ({ ...q, kind: 'question', status: 'open' }));
const count = s => req.filter(r => r.status === s).length;
const open = gaps.filter(g => g.status !== 'answered');
const blocking = open.filter(g => list(g.blocks).length);
const openQ = open.length;
const KIND = { question: 'Question', conflict: 'Conflict', assumption: 'Assumption', pushback: 'Push back' };
// one copy-ready message per person or team to ask, in plain English
const byAsk = {};
for (const g of open) (byAsk[g.ask || 'someone'] ||= []).push(g);
const message = (who, gs) => [
  `Hi ${who}, I am planning "${p.title || 'this task'}". Can you help me with ${gs.length === 1 ? 'one question' : gs.length + ' questions'}?`,
  '',
  ...gs.flatMap((g, i) => [
    `${i + 1}. ${g.text}`,
    ...(list(g.options).length ? [`   Options: ${list(g.options).map((o, i) => i ? o : o + ' (I suggest this)').join(' / ')}`] : []),
    ...(g.why ? [`   Why it matters: ${g.why}`] : []),
  ]),
  '',
  blocking.some(g => gs.includes(g)) ? 'Some of these block the work, so an answer soon helps a lot. Thanks!' : 'Thanks!',
].join('\n');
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

// ---- visuals -------------------------------------------------------------
// flow: [{id, label, next:[ids], gap:"G1", kind:"new"|"changed"|"same"}]
// Laid out in columns by depth; boxes with a gap get a red badge.
function flowSvg(steps) {
  if (!steps.length) return '';
  const byId = Object.fromEntries(steps.map(s => [s.id, s]));
  const depth = {};
  const visit = (id, d) => { if (!byId[id] || (depth[id] ?? -1) >= d || d > 40) return; depth[id] = d; list(byId[id].next).forEach(n => visit(n, d + 1)); };
  const roots = steps.filter(s => !steps.some(o => list(o.next).includes(s.id)));
  (roots.length ? roots : [steps[0]]).forEach(r => visit(r.id, 0));
  steps.forEach(s => depth[s.id] ??= 0);
  const cols = {};
  steps.forEach(s => (cols[depth[s.id]] ||= []).push(s));
  const W = 170, H = 64, GX = 56, GY = 26, PAD = 16;
  const pos = {};
  Object.entries(cols).forEach(([c, ss]) => ss.forEach((s, r) => (pos[s.id] = { x: PAD + c * (W + GX), y: PAD + 14 + r * (H + GY) })));
  const maxC = Math.max(...Object.keys(cols).map(Number)), maxR = Math.max(...Object.values(cols).map(a => a.length));
  const w = PAD * 2 + (maxC + 1) * W + maxC * GX, h = PAD * 2 + 14 + maxR * H + (maxR - 1) * GY;
  const wrap = t => { const words = String(t).split(' '), lines = ['']; for (const x of words) { if ((lines.at(-1) + ' ' + x).trim().length > 22 && lines.at(-1)) lines.push(x); else lines[lines.length - 1] = (lines.at(-1) + ' ' + x).trim(); } return lines.slice(0, 3); };
  const edges = steps.flatMap(s => list(s.next).filter(n => pos[n]).map(n => {
    const a = pos[s.id], b = pos[n], x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x - 6, y2 = b.y + H / 2, mx = (x1 + x2) / 2;
    return `<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" class="edge" marker-end="url(#arr)"/>`;
  })).join('');
  const nodes = steps.map(s => {
    const { x, y } = pos[s.id], lines = wrap(s.label), cls = s.gap ? 'node gap' : `node ${esc(s.kind || 'same')}`;
    return `<g><rect x="${x}" y="${y}" width="${W}" height="${H}" rx="10" class="${cls}"/>` +
      lines.map((l, i) => `<text x="${x + W / 2}" y="${y + H / 2 + (i - (lines.length - 1) / 2) * 17 + 5}" text-anchor="middle">${esc(l)}</text>`).join('') +
      (s.gap ? `<g><circle cx="${x + W - 4}" cy="${y + 4}" r="15" class="badge"/><text x="${x + W - 4}" y="${y + 9}" text-anchor="middle" class="badgetext">${esc(s.gap)}</text></g>` : '') + '</g>';
  }).join('');
  return `<div class="scroll"><svg class="flow" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="User flow">
<defs><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" class="arrowhead"/></marker></defs>${edges}${nodes}</svg></div>
<p class="legend"><span class="sw new"></span>new <span class="sw changed"></span>changed <span class="sw same"></span>as today <span class="sw gap"></span>has an open gap</p>`;
}
// pins on a design image: [{x, y, label}] with x and y in % of the image
const pinned = d => `<div class="pinwrap"><img src="${esc(d.image)}" alt="">${list(d.pins)
  .map(p => `<span class="pin ${/^G/.test(p.label) ? 'g' : ''}" style="left:${+p.x}%;top:${+p.y}%">${esc(p.label)}</span>`).join('')}</div>`;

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
.blocked,.ready{border-left:4px solid var(--bad);padding:8px 14px;background:var(--card);border-radius:8px}.ready{border-color:var(--ok)}
.kind{font-size:13px;font-weight:600}.kind.conflict{color:var(--bad)}.kind.pushback{color:var(--warn)}
.flow text{font-size:14px;fill:var(--ink)}.flow .edge{fill:none;stroke:var(--mute);stroke-width:1.5}.flow .arrowhead{fill:var(--mute)}
.node{fill:var(--card);stroke:var(--line);stroke-width:1.5}.node.new{stroke:var(--ok);stroke-width:2.5}.node.changed{stroke:var(--warn);stroke-width:2.5}.node.gap{stroke:var(--bad);stroke-width:2.5;stroke-dasharray:6 4}
.badge{fill:var(--bad)}.flow .badgetext{fill:#fff;font-size:12px;font-weight:700}
.legend{font-size:13px;color:var(--mute);display:flex;gap:14px;align-items:center;flex-wrap:wrap}.sw{display:inline-block;width:14px;height:10px;border-radius:3px;border:2px solid var(--line);margin-right:-8px}
.sw.new{border-color:var(--ok)}.sw.changed{border-color:var(--warn)}.sw.gap{border-color:var(--bad);border-style:dashed}
.pinwrap{position:relative}.pinwrap img{width:100%;display:block}
.pin{position:absolute;transform:translate(-50%,-50%);background:var(--ok);color:#fff;font:700 12px/1 -apple-system,sans-serif;padding:5px 7px;border-radius:999px;box-shadow:0 0 0 3px rgba(0,0,0,.35)}.pin.g{background:var(--bad)}
.msgs{display:grid;gap:14px}.msg{background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}
.msghead{display:flex;gap:8px;align-items:center;padding:8px 12px;border-bottom:1px solid var(--line);font-size:14px}
.msghead button{margin-left:auto;font:inherit;padding:4px 12px;border-radius:8px;border:1px solid var(--line);background:transparent;color:inherit;cursor:pointer}
pre{margin:0;padding:12px;white-space:pre-wrap;font:14px/1.5 ui-monospace,Menlo,monospace}
</style></head><body><main>
<h1>${esc(p.title || 'Plan')}</h1>
${p.goal ? `<p class="goal">${esc(p.goal)}</p>` : ''}
<div class="kpis">
  <div class="kpi"><b>${req.length}</b><span>requirements</span></div>
  <div class="kpi ok"><b>${count('confirmed')}</b><span>confirmed</span></div>
  <div class="kpi"><b>${count('assumed')}</b><span>assumed</span></div>
  <div class="kpi ${blocking.length ? 'bad' : 'ok'}"><b>${blocking.length}</b><span>blocking gaps</span></div>
  <div class="kpi"><b>${openQ - blocking.length}</b><span>other open gaps</span></div>
  <div class="kpi ok"><b>${gaps.length - openQ}</b><span>answered</span></div>
  <div class="kpi"><b>${tasks.length}</b><span>tasks</span></div>
  <div class="kpi"><b>${cases.length}</b><span>test cases</span></div>
</div>
${blocking.length ? '<p class="blocked">Not ready to cook: blocking gaps are open. Take the list below to the people named.</p>' : '<p class="ready">Ready to cook: no blocking gaps open.</p>'}

${list(p.flow).length ? `<h2>User flow</h2>${flowSvg(list(p.flow))}` : ''}

${list(p.designs).length ? `<h2>Designs</h2><div class="designs">${list(p.designs)
  .map(d => `<figure>${existsSync(join(dir, d.image || '')) ? pinned(d) : `<p class="none" style="padding:12px">missing: ${esc(d.image)}</p>`}<figcaption>${esc(d.note || '')}</figcaption></figure>`)
  .join('')}</div>` : ''}

<h2>Gap list</h2>
${table(['', 'Kind', 'Gap', 'Why it matters', 'Options', 'Ask', 'Blocks'],
  open.map(g => [esc(g.id), `<span class="kind ${esc(g.kind)}">${esc(KIND[g.kind] || g.kind || '')}</span>`, esc(g.text), esc(g.why || ''),
    list(g.options).map((o, i) => `${i ? '' : '<b>'}${esc(o)}${i ? '' : '</b>'}`).join('<br>'), esc(g.ask || ''), esc(list(g.blocks).join(', '))]))}

${Object.keys(byAsk).length ? `<h2>Messages to send</h2><div class="msgs">${Object.entries(byAsk).map(([who, gs], i) =>
  `<div class="msg"><div class="msghead"><b>To ${esc(who)}</b> · ${gs.length} gap${gs.length > 1 ? 's' : ''}<button onclick="navigator.clipboard.writeText(document.getElementById('m${i}').innerText);this.textContent='Copied'">Copy</button></div><pre id="m${i}">${esc(message(who, gs))}</pre></div>`).join('')}</div>` : ''}

${gaps.length - openQ ? `<h2>Answered</h2>${table(['', 'Gap', 'Answer', 'By'], gaps.filter(g => g.status === 'answered').map(g => [esc(g.id), esc(g.text), esc(g.answer || ''), esc(g.answeredBy || '')]))}` : ''}

<h2>Requirements</h2>
${table(['', 'Requirement', 'Status', 'Platforms', 'Source'],
  req.map(r => [esc(r.id), esc(r.text), `<span class="st ${esc(r.status)}">${esc(r.status)}</span>`, chips(r.platforms), link(r.source)]))}

<h2>Tasks</h2>
${table(['', 'Task', 'Size', 'Risk', 'After', 'Files', 'Reuse'],
  tasks.map(t => [esc(t.id), esc(t.title), esc(t.size || ''), `<span class="${t.risk === 'high' ? 'high' : ''}">${esc(t.risk || '')}</span>`,
    esc(list(t.deps).join(', ')), list(t.files).map(f => `<code>${esc(f)}</code>`).join('<br>'), list(t.reuse).map(r => `<code>${esc(r)}</code>`).join(', ')]))}

<h2>Test cases (for triple-take)</h2>
${table(['', 'Case', 'Expect', 'Platforms'], cases.map(c => [esc(c.id), esc(c.title), esc(c.expect), chips(c.platforms)]))}

<h2>Out of scope</h2>
${list(p.outOfScope).length ? `<ul>${list(p.outOfScope).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="none">None listed.</p>'}

${list(p.rounds).length ? `<h2>Rounds</h2>${table(['Date', 'What came in, what changed'], list(p.rounds).map(r => [esc(r.date), esc(r.note)]))}` : ''}

<h2>Sources</h2>
<ul>${list(p.sources).map(s => `<li>${s.url ? `<a href="${esc(s.url)}">${esc(s.label)}</a>` : esc(s.label)}</li>`).join('')}</ul>
<p class="none">Rendered ${esc(new Date().toISOString().slice(0, 16).replace('T', ' '))} UTC from plan.json</p>
</main></body></html>
`;
writeFileSync(join(dir, 'index.html'), html);
console.log(`plan: ${join(dir, 'index.html')} (${req.length} requirements, ${blocking.length} blocking gaps, ${openQ - blocking.length} other open, ${gaps.length - openQ} answered, ${tasks.length} tasks, ${cases.length} cases)${blocking.length ? '' : ' READY TO COOK'}`);
