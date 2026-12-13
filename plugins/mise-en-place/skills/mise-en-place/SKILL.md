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
  needs a yes), or `question` (sources disagree or are silent).
- `platforms`: ios, android, web (which ones it applies to).

Look hard for what sources usually leave out: empty, loading and error states,
long text, small screens, signed-out users, old app versions, time zones and
date boundaries, permissions, and what happens to existing data.

When two sources disagree, record both and make it a `question`. The newest
message from the decision owner usually wins; say so.

## 3. Break down

- `tasks`: small, ordered steps, each with `size` (S / M / L), `risk`
  (low / high; high = money, auth, data rules, backend, date logic), `deps`,
  `files` it likely touches (find them: a few targeted greps, not a full read),
  and `reuse`: existing components, hooks or patterns to use (see `copycat`).
- `cases`: test cases for `triple-take`. Each has `title`, `expect` (what
  should be seen at the end) and `platforms`. These become Maestro flow
  `name:` and `# expect:` lines.
- `outOfScope`: what this task will not do, so nobody assumes it.
- `questions`: everything still open, with who can answer it.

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

Report in a few lines: requirement counts by status, the open questions
(these block building), and the plan path. Then:

- Questions open → ask the user (or draft the question for the owner with
  `say-it-plain`). Do not start building.
- All confirmed → hand `cases` to `triple-take`, `tasks` to the build (or a
  workflow, one agent per independent task).

## plan.json

```json
{
  "title": "Profile card: one width rule",
  "goal": "One sentence: what changes for the user and why.",
  "sources": [{ "label": "Chat thread", "url": "https://..." }],
  "requirements": [
    { "id": "R1", "text": "...", "source": "Chat thread", "status": "confirmed", "platforms": ["ios", "android", "web"] }
  ],
  "questions": [{ "id": "Q1", "text": "...", "ask": "designer" }],
  "designs": [{ "image": "design/frame-1.png", "note": "360 px wide, one card" }],
  "tasks": [
    { "id": "T1", "title": "...", "size": "S", "risk": "low", "deps": [], "files": ["src/..."], "reuse": ["Card"] }
  ],
  "cases": [{ "id": "C1", "title": "...", "expect": "...", "platforms": ["ios", "android", "web"] }],
  "outOfScope": ["..."]
}
```
