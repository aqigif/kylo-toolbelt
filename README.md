# kylo-toolbelt

Reusable Claude Code skills. Personal, not part of any team repo. MIT licensed.

## Install

```bash
git clone https://github.com/aqigif/kylo-toolbelt ~/kylo-toolbelt
~/kylo-toolbelt/install.sh
```

`install.sh` links each folder in `skills/` into `~/.claude/skills/`, so the
skills load in every project. Edits here take effect at once (they are links).
Run it again after adding a skill.

## Skills

| Skill | What it does |
|---|---|
| `triple-take` | Trying out the software factory model: ticket or PR to screen recordings on iOS, Android and web, plus an evidence page. See `skills/triple-take/reference.md`. |
| `health-inspector` | Code review on Google's standard: does the change improve code health? Blockers apart from nits. |
| `pr-diet` | Lean PR descriptions: fewer words, every fact kept. |
| `say-it-plain` | Simple English rules for PRs, chat posts and notes. |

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
 ┌───────────────┐   risky? (backend functions, DB rules,
 │  Triage agent  │── payments, date logic) ──► human approves the plan
 └───────┬───────┘
         │ low-risk (or verify mode: skip to checks)
         ▼
 ┌───────────────┐   one git worktree per ticket,
 │ Builder agents │   several in parallel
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
 Draft PR, description by pr-diet → integration branch
         │
         ▼
 Human: watch 3 videos, review the risky parts, merge
```

## Add a skill

1. `skills/<name>/SKILL.md` with `name` and `description` front matter. The
   description decides when Claude uses it: say what it does and when.
2. Put scripts and long references beside it; link them from `SKILL.md`.
3. `./install.sh`, then commit.

Keep project rules in the project repo (for example `pr-precheck` and
`maestro-flow` live in the app repo). This repo is for skills that follow
you across projects.

## triple-take requirements

Node 22, ffmpeg, Google Chrome, Maestro CLI, maestro-runner 1.1.27, Xcode simulators, Android
emulator. Run its scripts from inside the project repo.
