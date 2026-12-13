---
name: mise-en-place
description: Plan a task before building it - gather every requirement from chat threads, pasted text, Notion or Jira, GitHub issues and PRs, Figma links and design screenshots, then break it into tasks and test cases in a local HTML plan. Use before triple-take or a multi-agent workflow, or when asked to plan, scope, break down, or "catch all requirements" for a ticket.
---

# Mise en place

Everything in its place before cooking. Collect every requirement, find the
gaps, and break the work down, so building starts with nothing missing.

The output is a local HTML page, rendered from a small JSON file by
`scripts/render-plan.mjs`. Write the JSON; never write the HTML by hand.

## 1. Gather (every source the user gave, and the ones they link to)

| Source | How to read it |
|---|---|
| Chat thread link (Slack) | Slack connector: read the whole thread, not only the first message. Follow links posted in it. |
| Pasted text | Read as given. Note who wrote it if known. |
| Notion page | Notion connector if available; otherwise ask the user to paste it or export it. |
| Jira ticket | Atlassian connector if signed in; otherwise ask for the text. |
| GitHub issue / PR | `gh issue view N --comments`, `gh pr view N --comments`, linked issues. |
| Figma link | Figma connector if available; otherwise ask for screenshots of each frame. Never guess a design. |
| Design screenshot | Read the image. List every visible text, state and size it shows. |

Follow links one level deep. Stop and ask when a source cannot be opened;
never fill the gap with a guess.

Save copies of screenshots beside the plan (`design/<name>.png`).

## 2. Extract requirements

One requirement = one thing a user or system must see or do. For each:

- `text`: plain, testable sentence. UI text keeps its language, with an
  English gloss: 「在庫切れ」 (sold out).
- `source`: where it came from (link, or "screenshot 2"). Every requirement
  has one.
- `status`: `confirmed` (stated by the owner), `assumed` (your reading;
  needs a yes), or `question` (sources disagree or are silent; add a gap).
- `platforms`: ios, android, web (which ones it applies to).

Look hard for what sources usually leave out: empty, loading and error states,
long text, small screens, signed-out users, old app versions, time zones and
date boundaries, permissions, and what happens to existing data.

When two sources disagree, record both and make it a gap. The newest
message from the decision owner usually wins; say so.

## 2b. Push back

Do not only collect. Challenge the ask, the way a senior engineer would in a
planning meeting. Each push back is a gap with `kind: "pushback"`:

- **Simpler way:** the same user outcome with less work (an existing screen,
  component or setting). Say what it saves.
- **Cost vs value:** a requirement that is expensive (backend change, new
  data, migration, every platform) for a small gain.
- **Conflict:** two requirements, or a requirement and the current product
  behaviour, that cannot both be true.
- **Scope creep:** something that looks like a second task. Suggest splitting.
- **Risk:** money, auth, data rules, date boundaries, existing users' data.
- **Untestable:** a requirement with no observable outcome ("feels faster").
  Ask for a number or a visible result.

Be direct and give a recommendation; the user decides.

## 3. Break down

- `tasks`: small, ordered steps, each with `size` (S / M / L), `risk`
  (low / high; high = money, auth, data rules, backend, date logic), `deps`,
  `files` it likely touches (find them: a few targeted greps, not a full read),
  and `reuse`: existing components, hooks or patterns to use (see `copycat`).
- `cases`: test cases for `triple-take`. Each has `title`, `expect` (what
  should be seen at the end) and `platforms`. These become Maestro flow
  `name:` and `# expect:` lines.
- `outOfScope`: what this task will not do, so nobody assumes it.
- `gaps`: everything still open (see below).

## Show, don't tell

The plan is read by people in a hurry, often in their second language. Prefer
a picture or a table to a paragraph:

- `flow`: the user flow as boxes and arrows. Mark each step `new`, `changed`
  or `same`, and put the gap id on the step it affects (`gap: "G1"`). One look
  shows where the unknowns are.
- `designs[].pins`: numbered pins on screenshots (`x`, `y` in % of the image,
  `label` = a requirement or gap id), so "which part of the screen" needs no
  words.
- Gaps: options side by side, the suggested one first.
- Before / after as a 2-column table, not as prose.

Text only explains what a picture cannot. Keep each text cell to one sentence.

## Gaps: the list to take to the product team

Every unknown, conflict, assumption and push back is one gap:

- `id`, `kind`: `question` (nobody said), `conflict` (sources disagree),
  `assumption` (your reading, needs a yes) or `pushback`.
- `text`: always a question, in one plain sentence a product person can
  answer (an assumption becomes "Is it OK that ...?").
- `why`: what goes wrong or what we would build differently, per answer.
- `options`: the likely answers, with the one you recommend first.
- `ask`: who can answer (role: product, design, backend, QA, the user).
- `blocks`: the task or case ids that cannot start without it.
- `status`: `open` or `answered`; when answered, `answer` and `answeredBy`
  (with a link or "said in chat on 2026-12-14").

The page groups open gaps by who to ask and gives a **copy-ready message** per
group, written with `say-it-plain` rules, so the user can paste it into chat.

## Rounds: cook until it is ready

Planning takes several rounds, often over days. That is expected.

1. Round 1: gather, extract, push back, render. Hand the user the gap list.
2. The user explores, answers, or brings back answers from the product team
   (pasted text, a thread link, a screenshot).
3. Next round: read the new input, mark gaps `answered` with their source,
   update requirements, add any new gaps the answers open, and re-render.
   Add one line to `rounds`: date, what came in, what changed.
4. Repeat until no gap with a non-empty `blocks` is open.

Keep the same plan folder across rounds; never start over. A gap whose
answer is "not now" becomes an `outOfScope` line.

## 4. Render and open

```bash
P=${CLAUDE_PLUGIN_ROOT}/skills/mise-en-place
node $P/scripts/render-plan.mjs <plan.json>     # writes index.html beside it
open <dir>/index.html
```

Plan folder: `${PLANS_DIR:-~/Documents/task-plans}/<yyyy-mm-dd>-<short-name>/`
with `plan.json`, `index.html` and `design/`. It is local and never committed
to the project repo.

## 5. Hand off

Report in a few lines: requirement counts by status, open gaps (blocking and
not blocking), your top push backs, and the plan path. Then:

- Blocking gaps open → stop. Give the user the gap list; do not start
  building, and do not guess the answers to move on.
- Only non-blocking gaps open → say which tasks can start now.
- All blocking gaps answered → the plan is **ready to cook**: hand `cases` to
  `triple-take`, `tasks` to the build (or a workflow, one agent per
  independent task).

## plan.json

```json
{
  "title": "Profile card: one width rule",
  "goal": "One sentence: what changes for the user and why.",
  "sources": [{ "label": "Chat thread", "url": "https://..." }],
  "requirements": [
    { "id": "R1", "text": "...", "source": "Chat thread", "status": "confirmed", "platforms": ["ios", "android", "web"] }
  ],
  "gaps": [
    { "id": "G1", "kind": "conflict", "text": "Does the carousel use the same 65% width as one card?",
      "why": "Yes: one helper for both. No: two rules and two test cases.",
      "options": ["Same rule (recommended)", "Carousel keeps its own width"],
      "ask": "design", "blocks": ["T2", "C2"], "status": "open" }
  ],
  "rounds": [{ "date": "2026-12-14", "note": "Round 1: thread, issue, 2 screenshots. 5 gaps." }],
  "flow": [
    { "id": "open", "label": "Open profile", "next": ["card"], "kind": "same" },
    { "id": "card", "label": "Card sized by width rule", "next": ["swipe"], "kind": "changed" },
    { "id": "swipe", "label": "Swipe the carousel", "kind": "changed", "gap": "G1" }
  ],
  "designs": [{ "image": "design/frame-1.png", "note": "360 px wide, one card",
    "pins": [{ "x": 40, "y": 62, "label": "R1" }, { "x": 70, "y": 80, "label": "G1" }] }],
  "tasks": [
    { "id": "T1", "title": "...", "size": "S", "risk": "low", "deps": [], "files": ["src/..."], "reuse": ["Card"] }
  ],
  "cases": [{ "id": "C1", "title": "...", "expect": "...", "platforms": ["ios", "android", "web"] }],
  "outOfScope": ["..."]
}
```
