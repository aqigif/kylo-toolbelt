# Triple take: a software factory experiment

This skill tries to adopt the software factory model: agents build, check and
record; people own the spec, the risky parts and the merge.

A pipeline that takes a ticket to a reviewable change, or an existing PR or
release to a verdict. Either way, it ends with **screen recordings of the change
working on iOS, Android and web**. People spend their time on the spec, on the
risky parts and on watching three videos, not on typing code or recording by
hand.

This is a personal skill (repo `aqigif/kylo-toolbelt`), not part of any
team repo. It is written for a React Native app that ships iOS, Android and
web from one codebase; the recorder works in any repo with a `.maestro/` folder. `SKILL.md` is the entry point;
this file holds the stations.

`$TAKE` below means this skill's folder: `${CLAUDE_PLUGIN_ROOT}/skills/triple-take`.

## Modes

| Mode | Input | Output |
|---|---|---|
| `verify` | a PR number, a release (e.g. 2.4.0 on staging) or a list of test cases | evidence page + results table |
| `build` | an issue number or a written ticket | draft PR on a new branch, with the evidence page linked |

`verify` is the common case: "test #123 on iOS, Android and web" or the staging
release thread asking each author for a video.

## Stations

```
 intake ─► triage ─► [build] ─► draft PR ─► checks ─► flows ─► record ─► evidence
             │                     ▲                                        │
             │                     └──── fix and repeat until all pass ◄────┤
             └─ risky: human approves the plan first                        ▼
                                                     ready for review ─► human
```

**A PR is draft until it is done.** An open (non-draft) PR means "ready to
review". In build mode the PR is created as a draft at the first push and stays
a draft while any check, case or checkbox is open.

### 1. Intake

Read the source with `gh issue view N` / `gh pr view N` (and comments). Write the
**cases** to `notes.md` in the run folder: numbered, one observable outcome each,
platform(s) each applies to. Put an English gloss beside every Japanese UI term,
e.g. ライブ (live), チケット (ticket). If the source has no testable outcome, stop
and ask.

### 2. Triage

The change is **risky** when it touches any of these:

- backend code (cloud functions, server jobs), database or storage security
  rules, database indexes
- money: in-app currency, points, rewards, payments, sales
- date or time logic (the product counts days in JST, 00:00 to 23:59)
- live video or streaming, push notifications, auth
- scripts that write to a real backend (data migrations, one-off admin
  scripts, deploy scripts)

Risky in `build` mode: post the plan (files, approach, cases) and **wait for a
human to approve it** before writing code. Risky in `verify` mode: proceed, but
list the risky parts at the top of the evidence notes so the reviewer looks there.

Never, in any mode, without an explicit request from the user in this session:
write to production data, run deploy or admin scripts, change sign-in state on a
personal device, merge, or post to Slack or GitHub.

### 3. Build (build mode only)

- New worktree off `origin/develop`:
  `git worktree add -b <type>/<short-name> .claude/worktrees/<short-name> origin/develop`.
  Never switch branches in the main checkout; other sessions use it.
  Nothing from this skill (scripts, recordings, notes) is committed to the
  project repo.
- Keep platform twins in sync (`.tsx` / `.native.tsx` / `.web.tsx`, duplicated
  constants). Follow changed lines into the code that reacts to them (AGENTS.md).
- Commit in small steps.
- First push: open the PR as a **draft** (`gh pr create --draft --base
  <integration or develop>`), description by `pr-diet`, every unfinished item
  as an unticked checkbox. Push after each loop below; keep the description
  current.

### 4. Checks

All must pass before recording. A red check is fixed or reported, never skipped
quietly.

```bash
yarn typecheck
npx eslint <changed files>
npx jest --findRelatedTests <changed files>
# plus the backend's own lint and build, if backend code changed
```

Then run the repo's own pre-submit review if it has one (for example a
`pr-precheck` skill), and `health-inspector`. For each changed twin file, confirm its siblings changed too,
or say why not.

### 5. Flows

One Maestro flow per case, written with the rules in `.maestro/AUTHORING.md`
(Claude: the `maestro-flow` skill).

- A journey worth keeping goes in `.maestro/flows/` and is committed.
- A one-off check (this PR only) goes in the run folder, outside the repo. It can
  still reuse repo subflows: `runFlow: <absolute path>/.maestro/subflows/x.yaml`.
- Native `<name>.yaml` + web `<name>.web.yaml` per case, the body in shared
  subflows. A case that only applies to one platform uses `.ios.yaml`,
  `.android.yaml` or `.web.yaml` alone.
- Pace for humans: add `waitForAnimationToEnd` after each screen change, and end
  with the outcome on screen (`assertVisible` on it), so the last frame of the
  video is the proof.
- Write for the captions. The combined video shows these as text:

  ```yaml
  appId: ${APP_ID}
  name: Startup pop-ups show one at a time     # case title (top banner)
  # expect: Each pop-up closes, then taps on Home work.   (expected result)
  ---
  - launchApp:
      label: Open the app as a signed-in fan      # step caption
  - runFlow:
      file: ../subflows/dismiss-modals-steps.yaml
      label: Close each pop-up                    # hides the subflow's own steps
  - tapOn:
      id: tab-my-page                             # no label: "Tap the my page tab"
  ```

  Give a `label:` to the steps that tell the story; plain steps get a generated
  caption from their testID. Typed text is never shown (it can be a password).
  Put Japanese UI text in labels with an English gloss: ログイン (log in).
- Use the QA accounts in `.maestro/.env.<env>`. `clearState: true` only on
  devices that use the QA accounts, never on a device signed in as a person.

### 6. Devices and app

| Platform | Default device | App under test |
|---|---|---|
| iOS | booted simulator, else iPhone 17 (`--boot`) | branch build (`yarn ios` + Metro) or the release build |
| Android | first emulator, else the first AVD (`--boot`) | branch build (`yarn android` + Metro) or the release build |
| web | Chrome driven by maestro-runner | `yarn web` (localhost:19006) or a hosting preview URL |

Android recording needs an emulator (not a USB phone). Point the flows at a
different app or web URL with `--set APP_ID=...` / `--set WEB_URL=...`.

Check what is installed before recording; the recorder skips a platform whose
app is missing and says so.

**Emulator or apksim?** Evidence (flows, videos) always runs on the Android
emulator. apksim (Google's DroidSim, `android apksim`, part of the [Android CLI](https://developer.android.com/tools/agents/android-cli)) is only for quick UI
checks while building: it starts in about 1 s and uses about 1 to 1.4 GB
instead of 3.3+ GB. It has no Play services, camera, system UI or screen
recorder. Maestro does not run on it (tested 2026-12-14, apksim 1.1.17205650,
via `android apksim -- adbd`): the Maestro CLI's driver never starts under
`am instrument`, and maestro-runner's UIAutomator2 start is refused because the
adb bridge runs single commands only (no `&`). Both need Android's UI
automation service, which apksim does not have. Re-test when apksim updates.

| Use apksim for | Use the emulator for |
|---|---|
| a screenshot of a screen after a change | Maestro flows and recordings |
| layouts on several sizes (`--profile phone-small`, `tablet`, `foldable`) | Google sign-in, push, Play services |
| memory and launch-time numbers | camera, live streaming, system dialogs |
| simple taps with `input tap/swipe/text` | the final evidence for a PR or release |

```bash
# needs LD_LIBRARY_PATH=$HOME/.apksim/syslibs for React Native apps
android apksim -- run <package> --instance <name> --headless --timeout 120 &
android apksim -- screenshot <name> shot.png
android apksim -- input <name> tap 540 1200
```

Each `android apksim` call takes about 0.6 s to start. For many screenshots in a
row, the running app's socket `~/.apksim/run/<name>/control.sock` answers the
same commands directly: send `screenshot\n`, read `OK <bytes>\n` and then the
PNG.

### 7. Record

```bash
node $TAKE/scripts/record-evidence.mjs <flow files or names> \
  --env development --out <run>/after --label after
```

All three platforms run at the same time, each recorded:

| Platform | How it records |
|---|---|
| iOS | `simctl io recordVideo`, stopped with SIGINT and waited on |
| Android | emulator console recorder (`adb emu screenrecord`), 3-minute segments joined |
| web | `web-screencast.mjs` attaches to the runner's Chrome over DevTools |

For a bug fix, also record the bug: run the same flows on `develop` with
`--label before`. A fix with a before/after pair needs no further explanation.

Output per run folder: `<platform>-<flow>.mp4` (h264, at most 1280 high), a
poster frame per video, logs with secrets scrubbed, `manifest.json` (with each
step's time), and **`combined-<case>.mp4`**: one video per case with iOS,
Android and web side by side, the case title and expected result on top, and
under each platform a caption with the step running at that moment. Each
column keeps its own clock (iOS often runs slower) and holds its last frame
until the longest ends. This is the video to watch or post.
`combine-video.mjs <run>` rebuilds it; `--no-combine` skips it.

### 8. Evidence

```bash
node $TAKE/scripts/evidence-page.mjs <run>/before <run>/after \
  --title "#123 startup pop-ups" --pr 123 --notes <run>/notes.md --out <run>/page
```

- `index.html` shows each case's combined video first, then iOS, Android and
  web one by one. Publish the folder (index.html, *.mp4, *.jpg) as a private
  artifact and give the user the link.
- `pr-comment.md` is a results table. Replace `EVIDENCE_URL` with the link. In
  build mode it goes into the draft PR description; in verify mode it is the text
  for the release thread.

The evidence notes say plainly what was **not** covered: skipped platforms, cases
without a flow, anything checked by eye only.

### 9. Loop until done (build mode)

After each evidence run, if anything is not green, fix it and go back to
station 4 (checks), then re-run only the flows the fix affects, then the full
set once at the end. Stop the loop and ask the user when:

- the same case fails 3 times for the same reason,
- the fix needs a decision (product, design, a risky area from triage),
- a platform cannot run here (no device, no app build), or
- the next step needs something outside the rules above (production, deploy,
  sign-in changes).

**Done** means all of these are true:

- [ ] typecheck, lint, related tests and the repo's pre-submit review pass
- [ ] `health-inspector` has no open blockers
- [ ] every case passes on every platform it applies to, with recordings
- [ ] CI is green on the PR
- [ ] the evidence page is published and linked in the description
- [ ] every checkbox in the PR description is ticked; nothing is "not done yet"

Only then mark it ready: `gh pr ready <n>`. Do this yourself when the user
asked to take the ticket end to end in this session; otherwise report that it
is ready and ask. Never mark ready with a skipped platform or an unticked box.
Say what is missing instead.

### 10. Human

The reviewer reads the notes, watches the videos and decides. The factory never
merges. A failed or skipped run is reported as such, with its error, never
re-labelled as a pass.

## Tools

| File | Does |
|---|---|
| `$TAKE/scripts/record-evidence.mjs` | run flows on 3 platforms in parallel, record each, write `manifest.json` |
| `$TAKE/scripts/web-screencast.mjs` | record maestro-runner's Chrome via DevTools screencast |
| `$TAKE/scripts/combine-video.mjs` | one captioned side-by-side video per case (runs after record-evidence) |
| `$TAKE/scripts/evidence-page.mjs` | manifest(s) to `index.html` + `pr-comment.md` |

Requirements: [Node 22](https://nodejs.org), [ffmpeg](https://ffmpeg.org),
[Maestro CLI](https://github.com/mobile-dev-inc/maestro) (`~/.maestro/bin`, needs
[Java 17](https://formulae.brew.sh/formula/openjdk@17)),
[maestro-runner](https://open.devicelab.dev) 1.1.27 (`~/.maestro-runner/bin`; its
Chromium also draws the captions), [Xcode](https://developer.apple.com/xcode/)
simulators, [Android SDK](https://developer.android.com/studio) emulator. Full
list: [PREREQUISITES.md](https://github.com/aqigif/kylo-toolbelt/blob/main/PREREQUISITES.md).
