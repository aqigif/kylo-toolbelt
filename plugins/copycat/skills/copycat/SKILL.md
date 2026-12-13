---
name: copycat
description: Build like the repo already builds - reuse existing components, hooks and helpers, follow the design system (colors, type, spacing, icons) and the UI patterns already on similar screens, and spend as few tokens as possible doing it. Use when writing or changing UI or app code, before adding a new component, style, dependency or helper, and alongside ponytail.
---

# Copycat

Copy the house. New code should look like it was written by the team that
wrote the rest of the repo, and use what they already built.

Restraint (do less, delete more, no speculative code) is
[ponytail](https://github.com/DietrichGebert/ponytail)'s job; install it too.
Copycat adds the two things it does not cover: the repo's own design system
and UI patterns, and a strict token budget.

## Before writing anything new: find the house version

Search in this order, and stop at the first hit:

1. **The same thing exists.** A component, hook, util or constant that already
   does it. Use it as is.
2. **A sibling screen does it.** Another screen with the same kind of UI (a
   list with pull-to-refresh, a bottom sheet with tabs, a form with
   validation). Copy its structure, its components and its spacing.
3. **The design system has the parts.** Theme colors, font sizes, spacing
   scale, radius, icons, button and text components. Build from those.
4. **Nothing fits.** Only now write something new, in the house style, in the
   folder where similar things live. Say in the PR why nothing existing fit.

Cheap searches that find the house version (adjust names to the repo):

```bash
git ls-files | grep -iE 'components?/|hooks?/|theme|tokens|colors?|spacing|typography'
rg -l "BottomSheet|Modal|FlatList" --type-add 'ui:*.{tsx,jsx}' -t ui | head
rg -n "export (const|function) use[A-Z]" hooks/ | head -40
rg -n "<SimilarThing" -g '*.tsx' | head      # who already renders it, and how
```

## Design system rules

- **Never hard-code** a color, font size, spacing, radius or shadow when the
  theme has one. Use the token or constant. If the exact value is missing,
  pick the nearest token and say so; do not add a near-duplicate.
- **Use the house components** for text, buttons, inputs, lists, modals,
  sheets and icons, not raw primitives with custom styles.
- **Match sibling screens:** same header, same padding, same empty, loading
  and error states, same list item shape, same way of showing dates and money.
- **Platform twins:** if the repo splits files by platform (`.native.tsx`,
  `.web.tsx`, `.ios.tsx`), change every twin, or say why one is left alone.
- **Copy text** follows the existing tone and language of nearby screens.
- **Design differs from the house?** If a design asks for something the system
  does not have, build it from the closest parts and list the difference for
  the designer. Do not invent a new token silently.
- **No new dependency** for something a component, the platform or a few lines
  can do.
- **No tool marker comments.** Never write `ponytail:`, `shortcut:`, `copycat:`,
  `AI:` or similar tags in project code. This overrides ponytail's rule to tag
  shortcuts. If a shortcut has a real limit, write a normal comment in the
  repo's own style only where a reader needs it, and list the limit in the PR
  description under "Not done yet" or "Risk".

## Token budget

Every read costs tokens. Read the least that answers the question.

- **Search, then read.** `rg -n` / `git ls-files | grep` first; open only the
  files that match, and only the lines you need (`offset` / `limit`,
  `sed -n 120,180p`).
- **Never read a whole large file** to find one function. Never read
  generated files, lockfiles, `node_modules`, build output or snapshots.
- **One sibling, not five.** One good example screen is enough to copy.
- **Do not re-read** a file you just edited or already read this session.
- **Trim command output:** `| tail -20`, `| head`, `--quiet`, `-q`. Tests: show
  only failures. Logs: grep for the error.
- **Batch** independent searches into one step.
- **Broad sweeps** across many folders go to a read-only search agent that
  returns only the answer, not the file dumps.
- **Write less:** reply with the result, not a tour of what you did. Skip
  restating the plan, the diff or the file contents back to the user.

## Done check

- [ ] Every new style value is a theme token or an existing constant.
- [ ] Every new component was checked against the house list; reuse noted.
- [ ] The screen matches a named sibling screen (say which one).
- [ ] Platform twins changed together.
- [ ] No new dependency, or one line on why it was needed.
