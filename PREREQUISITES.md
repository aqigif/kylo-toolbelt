# Prerequisites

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

Back to the [README](README.md).
