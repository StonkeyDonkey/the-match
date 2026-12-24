# The Match, phase 2: Flashcards Implementation Plan

> Executed natively in this session: the owner approved the design and said to start.

**Goal:** Add a big Anki deck on an iPhone or laptop, tick systems, study them offline with every picture, and see the same progress on both devices.

**Architecture:** A web worker reads the APKG and turns it into three things on the device: a card index (IndexedDB), one file of card words and one file of pictures (both in the browser's private file storage, OPFS). Progress is a list of events; schedules are replayed from it with FSRS. Events sync in batches through a Google Apps Script to one sheet tab per person.

**Tech stack:** Vite, React, TypeScript, plain CSS, `vite-plugin-pwa`, `sql.js`, `fzstd`, `ts-fsrs`; Apps Script. Tests run with plain `node`.

**Spec:** `docs/design.md`

## Global constraints
- A card is never shown without its pictures. Study only draws from cards whose media are all saved.
- Free services only. No deck content, First Aid text, PINs or names in the repo.
- Deck HTML is untrusted: it is shown only in a sandboxed frame without scripts.
- One 10-minute step, longest wait 60 days, 20 new cards a day, day starts at 4 am local time.
- Buttons: Forgot, Hard, Got it, Easy. No Anki words on screen.
- iPhone first: safe areas, 44 px targets, 16 px inputs. Also Chrome and Edge on Windows.

## Review focus
1. Import interrupted (phone locked, tab closed) -> saved pictures are kept, the rest resume, nothing is shown half-saved. (Task 2)
2. Storage runs out mid-save -> clear message, already-saved systems still work. (Task 2)
3. Re-choosing a different file when pictures are asked for -> refused. (Task 2)
4. Same answers sent twice, or phone and laptop answering offline -> one identical schedule. (Tasks 3, 4)
5. Pictures behind AnKing-style hidden "hint" buttons, which rely on scripts -> still reachable. (Task 1)

## Files
| File | Job |
|---|---|
| `frontend/src/deck/zip.ts` | List a zip and read single entries, any size |
| `frontend/src/deck/apkg.ts` | Anki file, new or old format -> `Parsed` |
| `frontend/src/deck/topics.ts` | Folder or First Aid tag tree -> `Topic[]` |
| `frontend/src/deck/render.ts` | Card template -> front/back HTML; media names in HTML |
| `frontend/src/deck/worker.ts` | Import, save pictures, verify, remove |
| `frontend/src/deck/library.ts` | Page side: talk to the worker, load notes and pictures |
| `frontend/src/schedule.ts` | Events -> card states -> today's queue |
| `frontend/src/store.tsx` | Decks, events, ticks, syncing |
| `frontend/src/screens/*` | Login, Today, Study, Library, Deck |
| `backend/core.js`, `backend/Code.js` | Checks and router |

## Tasks

### Task 1: Read decks and render cards
**Produces:** `listZip(src)`, `readEntry(src, entry)`; `parseApkg(src, SQL): Parsed`; `buildTopics(paths, tags): Topic[]`; `renderCard(type, ord, fields): {front, back}`; `mediaNames(html): string[]`. `src` is anything with `size` and `slice(a, b)`.
- [ ] Tests: old and new format give the same cards; zip64; nested blanks, hints, conditionals; `{{hint:X}}` and hidden hint boxes become expandable sections; media names with quotes, spaces, `%20`, `&amp;`; every card lands in at least one topic; sample deck gives 588 cards.
- [ ] Implement, run `node src/deck/*.test.ts`.

### Task 2: Keep decks on the device
**Produces:** worker messages `add`, `save`, `remove`; `DeckRecord` with `mediaAt/mediaLen` (`mediaLen = 0` means not saved); `cardReady(deck, k)`.
- [ ] Media bytes are written and flushed before the index says they are saved.
- [ ] A re-chosen file must match the deck's media list.
- [ ] Browser check with a virtual deck over 4 GB.

### Task 3: Timing and progress
**Produces:** `type Ev = [t, key, code, ref?]`; codes 0 undo, 1-4 answers, 5 pause, 6 resume, 7 skip today, 8 tick, 9 untick; `Progress.add(events): Ev[]` returns only new ones; `queue(progress, cards, now)`; `choices(state, now)`.
- [ ] Tests: merge order and duplicates don't matter; undo; pause; skip ends next day; 20 new a day; 60-day cap; 4 am.

### Task 4: Server
**Produces:** actions `names`, `login`, `logout`, `sync {after, events} -> {rows, last, more}`.
- [ ] Tests: wrong PIN lockout; no token refused; one person never gets another's events; bad events refused; long history comes in parts.

### Task 5: Screens
- [ ] Login, Today, Study, Library, Deck, account sheet. Light and dark. Picture zoom.

### Task 6: Prove it
- [ ] Phone and desktop sizes, offline, two devices, 4 GB deck, iOS Simulator if available.
