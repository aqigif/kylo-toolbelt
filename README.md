# kylo-toolbelt

Reusable Claude Code skills. Personal, not part of any team repo. MIT licensed.

## Prerequisites

macOS on Apple silicon. What each skill needs:

| Tool | Version tested | Needed by | Install |
|---|---|---|---|
| [Claude Code](https://claude.com/claude-code) | latest | all | see its docs |
| git | 2.40+ | all | Xcode Command Line Tools: `xcode-select --install` |
| [GitHub CLI `gh`](https://cli.github.com), signed in | 2.100+ | `health-inspector`, `pr-diet`, `triple-take` | `brew install gh`, then `gh auth login` |
| [Node.js](https://nodejs.org) | 22 (needs built-in WebSocket) | `triple-take`, `mise-en-place` | `brew install node@22`, or nodenv / nvm |
| [ffmpeg](https://ffmpeg.org) | 7+ | `triple-take` | `brew install ffmpeg` |
| Java ([OpenJDK](https://formulae.brew.sh/formula/openjdk@17)) | 17+ | `triple-take` (Maestro CLI) | `brew install openjdk@17` |
| [Maestro CLI](https://github.com/mobile-dev-inc/maestro) | 2.12 | `triple-take` (iOS + Android flows) | `curl -Ls https://get.maestro.mobile.dev \| bash` |
| [maestro-runner](https://open.devicelab.dev) | 1.1.27 | `triple-take` (web flows) | `curl -fsSL https://open.devicelab.dev/install/maestro-runner \| bash -s -- --version 1.1.27` |
| Chromium or Chrome | any recent | `triple-take` (web flows, captions) | maestro-runner downloads one on its first web run |
| [Xcode](https://developer.apple.com/xcode/) + an iOS simulator | Xcode 26+, iPhone 17 or any iPhone | `triple-take` (iOS) | App Store, then add a simulator in Xcode → Settings → Components |
| [Android SDK](https://developer.android.com/studio): emulator, platform-tools (`adb`) + an AVD | emulator 36+ | `triple-take` (Android) | Android Studio → SDK Manager; create an AVD in Device Manager |

Not needed: `say-it-plain`, `copycat` and `health-inspector` beyond git and gh.

Recommended:
- **[ponytail](https://github.com/DietrichGebert/ponytail)** (MIT): restraint
  for coding agents, no over-engineering. `copycat` assumes it is installed:
  `/plugin marketplace add DietrichGebert/ponytail`, then
  `/plugin install ponytail@ponytail`.
- **Connectors for `mise-en-place`**, any you use: Slack, Atlassian (Jira),
  Notion, Figma. Without one, paste the text or a screenshot instead.

Optional, to fit more devices in memory:

| Tool | What it does | Install |
|---|---|---|
| [simslim](https://github.com/mobai-app/simslim) | Turns off iOS simulator background daemons; about 4x less memory per simulator. Also the `slimming-simulators` skill. | `brew install mobai-app/tap/simslim` |
| [avdslim](https://github.com/kdbhalala/avdslim) | Cuts Android emulator (AVD) memory from about 8.5 GB to about 2.5 GB. | `brew install kdbhalala/avdslim/avdslim` |
| [apksim](https://developer.android.com/tools/agents/android-cli) | Google's DroidSim in the Android CLI (`android apksim`): runs an APK without an emulator, about 1 to 1.4 GB. Quick UI checks only: Maestro does not run on it, so no recordings. See `plugins/triple-take/skills/triple-take/reference.md`. | Install the Android CLI, then `android apksim` |

Check what you have:

```bash
gh auth status && node --version && ffmpeg -version | head -1 && java -version
maestro --version && ~/.maestro-runner/bin/maestro-runner --version
xcrun simctl list devices available | grep -m3 iPhone
~/Library/Android/sdk/emulator/emulator -list-avds
```

The app under test must be installed on the simulator and the emulator (a
debug build with Metro running, or a release build), and the web app must be
reachable (local dev server or a preview URL).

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
| `mise-en-place` | Plan first: gathers requirements from chat, docs, tickets, issues, PRs and designs into a local HTML plan with tasks and test cases. |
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
 Draft PR, description by pr-diet → integration branch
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
