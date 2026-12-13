---
name: triple-take
description: Personal software factory experiment (adopting the software factory model). Takes a GitHub issue or ticket to a draft PR (build mode), or a PR / release / list of test cases to a verdict (verify mode), and always ends with screen recordings of the change on iOS, Android and web, published as an evidence page. Use when asked to test a PR or release on all platforms, record evidence or videos for a PR or a release thread, or take a ticket end to end.
---

# Triple take

An attempt to adopt the software factory model: agents build, check and
record; people own the spec, the risky parts and the merge.

Read `reference.md` in this folder and follow it. It holds the stations
(intake, triage, build, checks, flows, devices, record, evidence, human).
The scripts are in `scripts/` here; run them from inside the project repo:

```bash
TAKE=${CLAUDE_PLUGIN_ROOT}/skills/triple-take
node $TAKE/scripts/record-evidence.mjs <flows> --out <run>/after --label after
node $TAKE/scripts/evidence-page.mjs <run>/after --title "..." --notes <run>/notes.md
```

This skill is personal. Never commit its scripts, recordings or notes to the
project repo, and never add it to the project's AGENTS.md or `.claude/skills`.

## Pick the mode

- An issue number or a ticket to implement → `build`.
- A PR number, a release ("2.4.0 on staging"), or cases to check → `verify`.
- Unclear → `verify` if the code already exists, otherwise ask.

## Skills per station

Use every skill the session lists that fits a station: repo, user, org or
plugin skills. Check the list at the start of each run; new skills join here.

| Station | Skills |
|---|---|
| 1 Intake, 2 Triage | `mise-en-place`: the plan, in rounds over as many days as it needs (requirements, push backs, gap list, tasks, cases). Do not build while a blocking gap is open; start from the plan's `cases` and `tasks` once it says ready to cook. |
| 3 Build | `copycat` (house components, design system, token budget) and [ponytail](https://github.com/DietrichGebert/ponytail) (restraint) |
| 4 Checks | `pr-precheck` (required where the repo has it), `code-review`, `security-review` when auth, rules or payments change, `simplify` before the PR |
| 4 Review | `health-inspector`: run after `pr-precheck`, put findings in the notes |
| 5 Flows | `maestro-flow` |
| 6 Devices | `controlling-mobile-devices`, `slimming-simulators` ([simslim](https://github.com/mobai-app/simslim): boot and slim iOS simulators), [avdslim](https://github.com/kdbhalala/avdslim) for lighter Android emulators, `run` |
| 8 Evidence | `say-it-plain` on `notes.md`, `pr-comment.md`; `pr-diet` for the PR text |
| any | `dataviz` if the evidence includes charts (e.g. memory numbers) |

If a skill named here is not installed, say so in the report and go on. Do
not invent its rules.

## Claude Code specifics

- Run folder: a new directory in this session's scratchpad, e.g.
  `<scratchpad>/triple-take/<pr-or-issue>/`. Recordings never go in the repo.
- Build: use a worktree under `.claude/worktrees/`, never the main checkout.
- Devices: commands are in the user's CLAUDE.md (simctl, [idb](https://fbidb.io), adb). Check which
  simulators and emulators are booted and which app ids are installed before
  choosing `--env` / `--set APP_ID`. Do not erase devices or sign anyone out
  to make a run work.
- Evidence: publish the page folder with `publish_files` (index.html plus every
  .mp4 and .jpg), then give the user the link and the `pr-comment.md` text with
  the link filled in.
- Background long steps (`yarn web`, Metro, recording) with `run_in_background`
  and wait for the notification instead of polling.

## Report

End with: the evidence link, one line per case (pass / fail / skipped per
platform), what was not covered, and in build mode the PR link and its state:
**ready** (every Done item in `reference.md` station 9 met) or **draft**, with
the exact items still open. A PR is never marked ready with anything open. Say
plainly when a platform was skipped or a run failed.
