---
name: health-inspector
description: Strict code review of a branch, diff or PR, before it goes to a human reviewer or when asked to review someone's PR. Based on Google's code review standard (approve once a change improves overall code health) plus a user-impact-first comment style. Use when asked to review a PR, inspect a change, check code health, or give review comments.
---

# Health inspector

Review a change the way a senior reviewer would: find what will hurt users or
the codebase, say how sure you are and how bad it is, and ask for a concrete
fix. Approve when the change makes code health better, even if it is not
perfect.

## The five rules

1. **One question first:** does this change make the codebase healthier? Yes
   or no. Answer it before any detail.
2. **Blockers separate from nits.** Real problems first. Style comments are
   marked optional.
3. **Design before details.** Is this the right approach at all? If not, say
   so first; line comments on the wrong design are wasted.
4. **Tests are part of the change.** Missing or useless tests for new or
   changed behaviour are a blocker, not a nit.
5. **No perfectionism.** Better is the bar. Perfect is not.

## The standard (from [Google's code review guide](https://google.github.io/eng-practices/review/))

- **Approve once the change clearly improves the overall code health**, even if
  it is not perfect. There is no perfect code, only better code.
- Never approve a change that makes code health worse, unless it is an
  emergency fix with a follow-up.
- Facts and data beat opinions and personal preference. Style rules beat taste.
- Mentoring is fine, but label it as optional.

## Scope

Default: the current branch against its base (`git diff origin/<base>...HEAD`).
A PR number: `gh pr view N` (description and comments) and `gh pr diff N`.
List changed files with local git, not the GitHub API: the API cuts long lists.

Treat the diff as an entry point, not a boundary. Follow changed lines into the
code that reacts to them: callers, triggers, scheduled jobs, shared state,
platform twin files (`.tsx` / `.native.tsx` / `.web.tsx`), config and deploy
scripts. Many real bugs are in the interaction, not in the lines changed.

If the repo has its own review checklist (for example `pr-precheck`), run that
first. This skill adds to it; it does not replace it.

## What to look for (in this order)

1. **Design.** Does the change belong here? Does it fit the rest of the system?
   Is now the right time for it?
2. **Functionality.** Does it do what the description says, for every user?
   Think through edge cases: empty, many, slow network, app killed and
   resumed, date and time-zone boundaries, two users at once, retries, old app
   versions still in use, deploy order between app and backend.
3. **Complexity.** Can a reader understand it fast? Is anything built for a
   future need nobody has yet? Simpler is better.
4. **Tests.** Are there tests that would fail if the code broke? Do they test
   behaviour, not implementation details? Do they run in CI? New or changed
   behaviour without such a test is a **blocker** (rule 4). The exception is
   code that cannot be tested in CI (native UI, device-only paths): then ask for
   recorded evidence instead, and say so.
5. **Naming.** Do names say what the thing is or does, without being long?
6. **Comments.** Do they explain why, not what? Is anything stale now?
7. **Style and consistency.** Follow the repo's style guide. Do not block on
   personal preference.
8. **Documentation and the PR description.** Are deploy steps, rollback notes,
   config changes and risk notes correct and current? Deploy notes get read at
   deploy time, so a wrong line there is a real bug.
9. **Every line.** Read every line you were asked to review. Read enough
   context around it to judge it.
10. **Good things.** Say what is done well, briefly. It tells the author what to
    keep doing.

## How to verify a finding

A finding is only reported after you checked it:

- Trace the path in the code: name the file, function and line.
- Where you can, measure the size: query real data, count affected records,
  check analytics, run the code or the test. A number beats "might".
- Check whether the problem is new in this change or already there before it.
  Old problems can be mentioned, labelled as such, but do not block on them.
- If you could not trace something, say exactly what you did not check.

Drop anything you could not confirm, or report it as a question.

## How to write each comment

1. **User impact first, as a concrete scenario.** Who does what, and what goes
   wrong. "A buyer who refreshes on the confirm screen sees X and has no way
   back." Not "this may cause issues".
2. **Then the mechanism.** The exact code path: `file.ts`, `functionName`, the
   commit that introduced it, the line that decides it.
3. **Then the size.** How many users or records, how often, how long the window
   is, with the numbers you found.
4. **Severity, with the reason.** Either "**This blocks:** ..." in bold, or
   "Probably minor, because ..." with the real reason (rare path, recovers on
   reopen, test-only, behaved the same before this change).
5. **A concrete ask, as a question.** "Could you ...?" with the target state,
   not only the problem. Offer the smallest fix that closes it.
6. **Evidence you want back,** when it helps: "A short video on X after the
   fix would help." "Two checks on a real device: 1. ... 2. ..."

Label non-blocking comments at the start: **Nit:** (small polish),
**Optional:** (a better idea, author decides), **FYI:** (for later, no action).

Keep UI text in its original language with an English gloss in brackets after
it. Write in simple English: short sentences, common words.

When the author replies or pushes a fix, check it and close briefly:
"Checked `abc1234`, the screen now follows the new time both ways. Thanks!"

## Output

1. **Code health: yes or no.** Does this change make the codebase healthier?
   One sentence why. Then the verdict: Approve / Approve with comments /
   Request changes.
2. **Design:** is this the right approach? One or two lines; more only if no.
3. **Blockers,** most severe first, each in the comment form above.
4. **Optional:** Nit / Optional / FYI, clearly apart from the blockers.
5. **Checked and clean:** what you traced and found fine, one line each, so the
   human reviewer knows what is covered.
6. **Not checked:** what you could not verify and why.

Post comments to GitHub only when the user asks. Never approve or merge on
GitHub yourself.
