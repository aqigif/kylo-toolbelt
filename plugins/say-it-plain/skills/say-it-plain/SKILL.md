---
name: say-it-plain
description: Write or rewrite text in simple, direct English that readers whose first language is not English read fast - PR descriptions, PR and issue comments, chat messages, release notes, test notes, reports and replies. Use when asked to "use simple English", "make it shorter", "to the point", "unslop", or before posting text other people will read.
---

# Say it plain

Write for a busy reader whose first language is not English. They should get
the point in one read, without a dictionary.

These rules come from real corrections on real PR descriptions, review comments
and chat messages. The most common one was "make it shorter, to the point".

## The rules

**Sentences**
- About 15 words or fewer. Never past 25. Split at "and", "which", "so".
- One idea per sentence. Active voice: "The app shows the pop-up".
- Common words: use, start, fix, check, show, need, about. Not utilize,
  initiate, remediate, ensure, leverage, facilitate, furthermore, robust,
  seamless, comprehensive, delve, crucial.
- No idioms or phrasal verbs with hidden meaning: roll out, circle back, kick
  off, on the fence.

**Point first**
- Lead with the result or the ask. Background after, only if needed.
- A question to the reader is one clear question, with the choices: "Can I
  close the old PRs? Or you can close them. Both are OK."

**Concrete**
- Numbers, not adjectives: "from 410 MB to 150 MB", not "much less memory".
- Dates as 2026-12-14, times with a zone (JST, UTC). Never "soon" or "later":
  give a date, even a best guess, and say it is a guess.
- Names of things exactly as they are: files, functions, ids, PR numbers, in
  backticks where it is code.
- UI text stays in its language, with an English gloss: ログイン (log in).

**Simple is not short**
- Keep every fact, number, caveat, owner, decision and open item.
- A longer line that plainly lists what happened beats a short, vague one.
  "I slimmed the simulator, ran Android apps without an emulator and swapped
  two heavy tools; here is what each saved" beats "Less memory, same work."
- Shortening never removes a table. Tables are the shortest form of a
  comparison.

**Cut**
- AI filler: "Great question", "It's worth noting", "In summary", "I hope this
  helps", restating the question, apologies, tool chatter.
- Narration: "This PR...", "In this change I...", how you got there.
- Anything the reader already has (it is in the PR, the ticket, the thread).
  Say where it is in one line if it matters.
- Material meant only for the author (private explainers, notes to self).
- Text about questions that are already settled. Replace it with the decision.

**Show, don't tell**
- When explaining, planning or comparing, lead with a visual and keep the text
  short: a table, a before / after pair, a flow of boxes and arrows (ASCII in
  chat, SVG or Mermaid on a page), an annotated screenshot.
- A reader in their second language decodes a picture faster than a
  paragraph. Text explains only what the visual cannot.
- One visual per idea. Label it with the same words the text uses.

**Lists and checkboxes**
- Lists over paragraphs. Same word for the same thing every time.
- Checkboxes: tick everything that is done. What is not done goes in a short
  "Not done yet" list, with who or what it waits on. Never leave open boxes for
  things that are finished.

## Shapes that work

**Asking for a review (chat)**
```
Hi <name>, can you review PR #123?
<link>

Fixes #120: <what changes for the user, one line>.

Small change, CI green. Tested on iOS, Android and web, evidence is in the PR. Thanks!
```

**Flagging a problem to a teammate**
```
@<name> <what is wrong, where>. I think it's from #123 (<what that PR did>).

- <fact 1>
- <fact 2>

<who is not affected, if that matters>.

Can you check? Maybe <option A>, or <option B>.
```

**Status update with a wait**
```
<what you did, 1-2 short lines>

I still need time to test:
- <platform>: <test>
- <platform>: <test>

I will share the results by 2026-12-17 (JST).
```

**Steps for a human tester** (PR "How to test")
```
1. Open <app/build> and go to <screen>.
2. Do <action>.
3. Check: <what they should see>, <second thing>.
```

## Before you finish

1. Read it once as the reader. Could they act on it without asking anything?
2. Split any sentence over 25 words. Replace any word a learner might look up.
3. Check nothing was lost: every fact, number, table, link and open item is
   still there.
4. For text to paste elsewhere, put it in a code block so it copies cleanly,
   and say in one line anything the user must do before sending (share a link,
   add a screenshot).
