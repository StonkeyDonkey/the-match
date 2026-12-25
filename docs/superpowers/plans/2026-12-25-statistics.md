# Statistics and postponing easy cards: Implementation Plan

> Executed natively in this session: the owner approved the design and said to build it.

**Goal:** Show each person how their cards have been for them, and let them postpone the easy ones on a heavy day.

**Architecture:** `stats.ts` works everything out from the saved answers, so nothing new is stored or sent. Today and its Edit sheet use the groups; a new page shows the statistics.

**Spec:** `docs/design.md`, section 3.

## Global constraints
- No new dependency, server change or event code. Partners never see any of it.
- Never called "performance". No Anki words on screen.
- Only the first answer to a card on each study day (from 4 am) counts towards its group.

## Review focus
1. A card forgotten and repeated within minutes counts as one bad day, not several.
2. A card on the "keep missing" list is never offered as easy.
3. Undone answers don't count.
4. No answers yet, or none last week: no `NaN%`, no empty chart.
5. The same card in two decks counts once.

## Tasks
- [x] **1. Calculations.** `frontend/src/stats.ts` + `stats.test.ts` (added to `npm test`); `Progress.answered()` in `schedule.ts`. Produces `feel(s)`, `FEELS`, `countFeels(p, cards)`, `statistics(p, now)`, `coming(p, cards, now)`, `tough(topics, p)`.
- [x] **2. Today.** Groups under the seen-before number, a row that opens Edit with the easy ones postponed, a tick and a return day for them in Edit, slider order from `FEELS`.
- [x] **3. Statistics page.** `frontend/src/screens/Statistics.tsx`, opened from a row on Today through `App.tsx`; styles.
- [x] **4. Check** in the running app: phone and laptop width, light and dark, no answers yet, a made-up month of answers.
