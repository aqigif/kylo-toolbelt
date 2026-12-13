---
name: pr-diet
description: Write or shrink a pull request description so a reviewer gets it in one read - lean, in simple English, every fact kept. Use when opening a PR, when asked to make a PR description shorter, leaner or clearer, or before posting a PR for review.
---

# PR diet

Cut the words, keep the facts. A reviewer should know what changed, why, how
risky it is and how it was tested, in under a minute.

## Shape

If the repo has a PR template, keep its section headings and order. Fill each
one; write `none` rather than deleting a section the template requires.

Without a template, use:

```
<title: what the change does, imperative, under 70 characters>

## Why
1 to 3 sentences: the problem or goal, for a user or a developer.

## What changed
- One bullet per real change. Behaviour first, then the code that does it.
  (3 or more changes across areas: use the "Changes per area" table.)

## Risk
- What could break, for whom. "none" if none.

## Testing
| Case | iOS | Android | Web |
|---|---|---|---|
| <one observable outcome> | ✅ | ✅ | ⏭️ not run |

Links to recordings. What was not tested, and why.
```

## Rules

- **Title:** says what the change does, not what you did. "Show the sold-out
  label once every size is out of stock", not "Fix label bug".
- **First sentence of the body stands alone.** Someone reading only that line
  in a list or a notification still knows the change.
- **Why before how.** Lead with the problem or user impact.
- **One fact once.** Delete anything repeated from the title, the diff, or
  another section.
- **Delete narration:** "This PR...", "In this change I...", history of how you
  got there, apologies, tool chatter. Keep the commit or PR number when an
  older change matters.
- **Numbers, not adjectives:** "24 FPS to 58 FPS on a Pixel 8", not
  "much faster".
- **Tables first, then bullets, then sentences.** Anything that compares or
  repeats the same fields goes in a table (see below). Bullets for the rest, at
  most about 15 words each. Paragraphs only for the why.
- **Code names exact.** File paths, functions, flags, ids in backticks, as they
  are.
- **Keep every:** deploy step, config change, migration, rollback note, risk,
  owner, open question, and what was not tested. Diet removes words, never
  these.
- **Stacked or dependent PRs:** one line saying what it sits on and what must
  ship first.
- **UI text** stays in its original language with an English gloss in brackets.
- **Checkboxes:** tick every box that is done; never leave finished items open.
  An unticked box or a "Not done yet" item means the PR stays a **draft**. A
  PR leaves draft only when every box is ticked and every test is done.
- **How to test** is for a human tester: numbered steps (where to go, what to
  do, what to check), not a list of commands you ran.
- **Leave out** what only the author needs (private explainers, notes to self)
  and text about questions already settled.

Write in simple English: short sentences, common words, active voice, no
idioms. Use `say-it-plain` for the full rules when it is installed.

## Tables

Use a table whenever two or more items share the same fields. Typical ones:

| Table | Columns |
|---|---|
| Before / after | what · before · after (with units: MB, FPS, ms, px) |
| Testing | case · iOS · Android · web (✅ / ❌ / ⏭️ not run) · evidence link |
| Changes per area | area or file · what changed · why |
| Sizes per screen or device | screen width or device · value |
| Deploy | step · command or target · order · rollback |
| Risk | what could break · who sees it · how likely · how we would notice |
| Stacked PRs | PR · what it adds · sits on |

Rules for tables:
- 2 to 5 columns. Wider than that, split it or drop a column.
- Short cells: a number, a word, or a phrase. No sentences with commas.
- Same unit in a column, written in the header: `Memory (MB)`.
- Put the most important row first, or keep a natural order (time, size).
- A table replaces the prose that said the same thing; never both.

## When shrinking an existing description

1. Read it all and list every fact, step and caveat in it.
2. Rewrite in the shape above.
3. Check the list: every item is still there. Report anything you removed on
   purpose and why.
4. Show the new text in a code block, ready to paste. Update the PR on GitHub
   only when the user asks.
