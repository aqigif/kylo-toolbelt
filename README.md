# kylo-toolbelt

Reusable Claude Code skills. Personal, not part of any team repo. MIT licensed.

## Prerequisites

`say-it-plain`, `pr-diet`, `copycat` and `health-inspector` need only Claude
Code, git and `gh`. `triple-take` and `mise-en-place` need more: Node 22,
ffmpeg, Maestro, Xcode and the Android SDK. Full list with versions, links and
install commands: **[PREREQUISITES.md](PREREQUISITES.md)**.

## Install

In Claude Code, add the marketplace once:

```
/plugin marketplace add aqigif/kylo-toolbelt
```

Then pick the skills you want: run `/plugin`, open **Discover**, and install
any of them. Or install one directly:

```
/plugin install say-it-plain@kylo-toolbelt
```

Each skill is its own plugin, so you only get what you choose. Get updates
with `/plugin marketplace update kylo-toolbelt`. Remove one with
`/plugin uninstall <name>@kylo-toolbelt`.

## Skills

| Skill | What it does |
|---|---|
| `mise-en-place` | Plan first, in rounds: gathers requirements from chat, docs, tickets, issues, PRs and designs, pushes back, and gives a gap list with copy-ready questions for the product team. Local HTML plan with tasks and test cases. |
| `copycat` | Build like the repo: reuse house components, follow the design system and sibling screens, spend few tokens. Pairs with ponytail. |
| `triple-take` | Trying out the software factory model: ticket or PR to screen recordings on iOS, Android and web, plus an evidence page. See `plugins/triple-take/skills/triple-take/reference.md`. |
| `health-inspector` | Code review on Google's standard: does the change improve code health? Blockers apart from nits. |
| `pr-diet` | Lean PR descriptions: fewer words, every fact kept. |
| `say-it-plain` | Simple, direct English for PRs, comments and chat, learned from real corrections. |

## How triple-take works

`triple-take` is an attempt to adopt the **software factory** model: agents do
the building, checking and recording, and people own the spec, the risky parts
and the final call. It is an experiment, not a finished factory. Today it
automates the checks and the 3-platform recording; the build stations still
need a human nearby.

```
 Ticket (issue / chat)  or  PR / release to verify
        │
        ▼
 ┌───────────────┐   chat, docs, tickets, issues, PRs, designs
 │ mise-en-place  │── → local HTML plan: requirements, questions,
 └───────┬───────┘     tasks, test cases (open questions block)
        ▼
 ┌───────────────┐   risky? (backend functions, DB rules,
 │  Triage agent  │── payments, date logic) ──► human approves the plan
 └───────┬───────┘
         │ low-risk (or verify mode: skip to checks)
         ▼
 ┌───────────────┐   one git worktree per ticket, several in
 │ Builder agents │   parallel, with copycat + ponytail
 └───────┬───────┘
         ▼
 ┌────────────────────────────────────────────┐
 │ Automatic checks (the most important part)  │
 │ • tsc, lint, unit tests                     │
 │ • time-zone boundary tests (23:59 → 00:00)  │
 │ • .native / .web twin-file sync check       │
 │ • repo precheck + health-inspector review   │
 └───────┬────────────────────────────────────┘
         │ all green
         ▼
 ┌────────────────────────────────────────────┐
 │ Record: one Maestro flow per test case      │
 │   iOS sim  │  Android emu  │  web (Chrome)   │
 │   all three at once, each screen-recorded  │
 └───────┬────────────────────────────────────┘
         ▼
 One video per case: 3 platforms side by side,
 test case on top, live step captions below
         ▼
 Evidence page + results table
         │
         ▼
 Draft PR (pr-diet); fix and re-run until every case
 passes and every box is ticked, then mark ready → integration branch
         │
         ▼
 Human: watch 3 videos, review the risky parts, merge
```

## Add a skill

1. `plugins/<name>/skills/<name>/SKILL.md` with `name` and `description`
   front matter. The description decides when Claude uses it: say what it
   does and when.
2. `plugins/<name>/.claude-plugin/plugin.json` with name, version and
   description; add the plugin to `.claude-plugin/marketplace.json`.
3. Put scripts beside `SKILL.md` and call them as
   `${CLAUDE_PLUGIN_ROOT}/skills/<name>/scripts/...`.
4. Check with `claude plugin validate .` and `claude plugin validate
   plugins/<name>`, then commit and bump the version.

To work on a skill locally, add your clone as a marketplace:
`/plugin marketplace add ~/Documents/kylo-toolbelt`.

Keep project rules in the project repo. This repo is for skills that follow
you across projects.
