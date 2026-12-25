# The Match: design

Approved 24 December 2026, with the changes to name, look and pictures made that day.
Lines marked **(my call)** were my choices, shown to you before approval.

## Why

Three friends are preparing for USMLE Step 1. Flashcards matter, but Anki's screens, add-ons and vocabulary take too much effort. The app keeps what works in Anki, removes what has to be learned, and lets the three of you plan together and notice when someone slips.

**It works if:** all three do their cards on most days without anyone explaining how, and a missed day is noticed by a partner.

**It fails if:** it needs a tutorial, loses anyone's progress, or feels like Anki with new colours.

## What it does

### 1. Add a deck
- Tap **Add deck** and choose an APKG file, on iPhone or laptop. Both the newer and older Anki formats work.
- The deck stays on that device and works offline. Each person adds it once per device.
- Everyone starts fresh. Progress already inside a deck file is ignored. **(my call)**
- **A card is never shown without its pictures.** This is non-negotiable.
  - Ticking a system saves that system's pictures on the device, and only that system's.
  - A later tick needs the deck file again, unless you chose **Keep every picture** (offered when the whole deck fits).
  - A system stays "waiting for pictures" and its cards are held back until every picture is saved and checked.
  - After unticking a system, "Free up space" in the deck removes its pictures. Its progress stays.
  - A picture the deck only links to on a website is shown when online, and the card says so when offline.
  - A picture that is missing from the deck file itself is reported when the deck is added.
- Adding a newer version of the same deck keeps your progress. It takes the old one's place when it has more than half of the old one's cards, so a small deck cut out of a big one sits beside it.

### 2. Choose what you're studying

```
What are you studying?
[x] Endocrine            1,240 cards
[x] Pharmacology           588 cards
    [x] Autonomic drugs    298
    [ ] Toxicities         136
[ ] Renal                  910 cards

New cards a day:  [ 40 ]
You'll have seen every ticked card by 20 January
```

(Card numbers for Endocrine and Renal are invented.)

- Ticking a system adds its cards a few each day. Unticking pauses them and keeps their progress.
- Topics come from the deck's own folders. Decks organised by tags, as AnKing is, use the First Aid tags.
- **Nothing Anki could pick is missing.** Everything else the deck sorts its cards by (its other tags, or its folders when the tags are the topics) is under **Or choose by label**, below the topics. Cards that sit in a topic but in none of its subtopics have their own line, **Everything else**.
- A card is in when any ticked topic or label has it. If you untick one and some of its cards stay because of another, the app says so and names it.
- A deck added before labels existed shows them after its file is added once more. Ticks and progress stay.

### 3. Study

```
Endocrine                      23 left

   Which drug causes ...?
   [...]

   [ Show answer ]

 Forgot     Hard      Got it    Easy
 10 min    15 min     2 days   8 days
```

- Today and Study split what is left into **new** (never shown to you) and **seen before**, and each card says which it is.
- **Edit** on Today sets how many new and seen-before cards are left today. The others are postponed: seen-before cards to tomorrow (the longest waiting stay), new ones to a later day. **Choose specific cards** opens a page of its own with the seen-before ones, to postpone chosen cards for up to 2 weeks. A postponed card can be brought back, or postponed further, any day until then.
- Each button shows when the card will return. Those are real first-answer times from the test.
- A menu on each card has **Pause this card**, **Skip until tomorrow** and **Undo**.
- **Cards you keep missing** lists cards forgotten 3 times or more, for extra practice. A card leaves once it's right 3 times in a row in the daily cards. Practice never changes when a card comes back.
- **New cards take turns between the ticked topics**, the smallest ones the deck has (one disease, not its whole organ system). Inside a topic they keep the deck's order. The topic that has waited longest goes next, so with more topics than new cards a day each still gets its turn. A switch in **New cards a day** turns this off: then one topic is finished before the next starts. It is on unless you turn it off, and it follows you to your other devices.
- **Cards seen before come mixed**, in another order each day and the same one on every device, starting with the day that has waited longest. In a fixed order, one card gives away the next. Which cards come, and when, doesn't change. There is no shuffle button: Anki mixes them by itself too. **(my call)**
- **How a card has been for you** is worked out from your first answer to it on each day:

  | Group | Rule |
  |---|---|
  | Easy | Easy on 2 different days, or right 3 days in a row, with no Forgot or Hard since |
  | Hard | Forgot or Hard on 2 of the last 3 days you saw it, or on the "keep missing" list |
  | In between | Everything else |
  | Too early to tell | Seen on only one day |

  Anki's own difficulty score isn't used: one press of Easy already takes it to 0%.
- Today says how many of the seen-before cards are easy, and can postpone those, to tomorrow or for up to 2 weeks. The Seen before slider postpones easy cards first and hard ones last, because waiting costs an easy card almost nothing.
- **Your statistics**, opened from Today and seen only by you: your cards by group, how often you remember (first answers on a later day, last 30 days; only Forgot is a miss, as in Anki), what you likely remember now (the sum of each card's FSRS recall chance), the topics with the most hard cards, your mix of buttons this week against last, and the cards of the last and next two weeks. Extra practice isn't recorded, so it isn't counted.
- No card waits longer than 60 days, so cards keep returning before the exam. **(my call)**
- The day changes at 4 am, so late-night study counts for the day before. **(my call)**

### 4. Plan
- Each person picks First Aid 2026 blocks (6 general subjects, 10 systems) with a start date and a deadline.
- **Deadlines are suggested, never fixed.** With an exam day set, each block's suggested deadline is its fair share of the study days left before the last 6 weeks, by the time its First Aid pages and practice questions take, with room kept for a review of every block. Light, Normal and Deep give it half, the usual, or one and a half times that. **(my call)** You can always pick your own dates.
- **Practice questions** count in that time. Each person gives a total (3,579 unless changed in Plan, 0 to leave them out; practice exams are not counted) and, if they know it, the number in any block. Typed numbers stand, and the other blocks share the rest. What the numbers rest on:

  | Number | From |
  |---|---|
  | Questions in each block | The friends' UWorld Step 1 bank by system, December 2026. Its 25 systems add up to the same 3,579 as its subjects, so none is counted twice. Biochemistry is with Genetics, Microbiology with Infectious Diseases, Pharmacology with Poisoning, Public Health Sciences is Biostatistics and Social Sciences, Neurology has Ophthalmology and ENT, Musculoskeletal has Dermatology, Reproductive is female, male and pregnancy. The 24 mixed ones are for the last 6 weeks. |
  | Half with the first read, 15% with the review, 35% in the last 6 weeks | Real UWorld use of 256 students, of whom 97% passed: 54% before the last two months, about 64% before the last 6 weeks (Denton 2026, doi 10.1007/s40670-026-02879-1). Half and 15% is my split of that 64%. |
  | 4.5 minutes a question | UWorld: an hour for 40 questions, then about two hours of explanations |
  | About 14 minutes a page the first time, so one page is 3 questions | Students report about 10 pages an hour on a later read; Blueprint's schedule does 10 pages a day the first time and 23 the second |
  | A review takes 43% of the first read | The same schedule, 10 against 23 |
  | Deep is 1.5 times Normal | The USMLE-Rx planner, for subjects that need rereading. Light at half is my call. |

  The page speeds are the weakest of these: no study has measured them.
- **Suggestions** in Plan offer a short review of a block 28 days after it was finished or last reviewed, and the last 6 weeks before the exam with 5 practice exams, 8 or 9 days apart. Nothing is added until you tap it. Once added, both are blocks like any other: move, tick, change or remove them. **(my call)**
- The app spreads the block's topics across the days with as even a share of the pages as possible, skipping your rest days and giving half days half as much. Blocks planned before this keep their days until you change their dates. You can move any topic: hold it and drag it to its new place, in the same day or another, or pick a date from its three dots. The others move apart where it will land. Free study days are shown too, so there is somewhere to drop it.
- **Select** moves several topics together, for example all of thyroid, then all of adrenal. They all land where you drop them, in the order they had, and no other topic changes day. Sharing out is what spreads them. **Undo** puts them back. **(my call)**
- **Share out again** spreads everything left evenly from today to the deadline, in the order it has now. So you can pile topics on a few days just to order them, then share them out. The order inside a day counts too. A topic sent to a day from its three dots goes after the ones already there. In **Select**, **Share out** does it from the day of the first selected topic: the selected ones follow each other, the ones after make room, and earlier days stay. Without a study day after that one, everything is shared out.
- Changing the dates or rest days shares out what is left again, in the order you gave the topics. **(my call)**
- You tick topics off. A block shows as on track or "2 days behind".
- One calendar shows everyone's plan, with a switch for each person.
- Starting a block offers to tick its matching cards. You confirm the match, which is made by topic name, not page number, because decks cite older editions.
- "New cards a day" suggests the number that shows you all of a block's cards by its deadline.

### 5. Hub

```
Today
You         42 of 60 cards    Endocrine: on track
Partner A   60 of 60 cards    Renal: 1 day ahead
Partner B    0 of 55 cards    Cardio: 2 days behind   [ Nudge ]
```

- A board for posts and photos, with comments and reactions, as in Couple Hub.
- **Nudge** sends a ready-made or typed message to that person's phone and laptop.
- Notifications for nudges, posts and comments.
- Partners see your plan, your daily card totals and the last seven days as dots. They never see which cards you got wrong. **(my call)**
- A nudge is shown for a day, and only to the person it was sent to.
- The Hub tab shows how many things are new since you last looked on that device.

### 6. Automatic reminders
- An evening reminder to you, shortly after 8 pm Cairo time, if today's cards or topics aren't done. It stops after a week without opening the app. **(my call)**
- After two missed days your partners are told once, that evening, so they can nudge you. Studying that day cancels it. **(my call)**
- A missed day is one with something to do and nothing done. Rest days bring no reminder and never count as missed. **(my call)**
- A countdown to each person's exam, on Today and in the Hub. The date is set in Plan.

## What it won't do
Making or editing cards, Anki add-ons, syncing back to Anki, or replacing AnkiHub updates. Cards that hide parts of a picture come later, if your decks use them.

## Limits it must respect
- Free: no paid servers, stores or services.
- iPhones for all three; one Mac, two Windows laptops (Chrome or Edge).
- On iPhone it must be added to the Home Screen, for notifications and storage.
- The code is public on GitHub. Decks, First Aid text, PINs and personal data never go there.
- Fully separate from Couple Hub: its own code, sheet and logins.

## How it's built

| Part | Choice |
|---|---|
| App | Same foundation as Couple Hub: React web app on GitHub Pages |
| Shared data | A new Google Apps Script and Google Sheet in your account; board photos too, made small first, in a private tab |
| Login | Each person opens a one-time invite link and picks their own PIN |
| Look | White and blue, cute but premium. A drawn character per person. Matchy, the Match Day letter folded into an M, is both the mascot and the app icon |
| Decks | Saved in each device's browser storage |
| Card timing | FSRS (`ts-fsrs`), with one 10-minute step for new and forgotten cards. Each person can set their own first waits and longest wait; a change counts from the next answer. Days are counted as Anki does, from 4 am to 4 am where you are |
| Light or dark | Follows the phone, unless chosen under your avatar (saved per device) |
| Laptop | From 1000px wide: a sidebar, two columns, centred windows. All of it sits in one block of `styles.css`, so the phone never changes |
| Look | Apple-like and premium: system type, real depth, calm colour, fluid motion |
| Icon | Matchy as a bold white M with a heart, on blue (`frontend/public/icons`) |

**Progress is a list of answers, not a list of due dates.** Each device records "this card, this button, this time" and sends new answers in batches. Due dates are worked out from the list. So a phone and a laptop used offline on the same day can be combined without losing anything. In a test, 8,000 answers split across two devices gave identical due dates, worked out in 0.02 seconds.

- Cards are recognised by Anki's own permanent id, so a newer deck version keeps progress.
- Answers save on the device first and stay queued until the server confirms them.
- Undo, pause and skip are entries in the same list, so they sync the same way and nothing is deleted.
- The server returns only answers newer than the device has, never the whole history each time.
- Only the owner can read their answers. Partners receive daily totals.
- Plans are small settings (a block's dates, a topic done, a topic moved) in one shared tab. The newest value of each wins. Everyone can read all plans, and write only their own.
- Posts, comments, reactions, nudges and daily totals are entries in that same shared list, so they sync and work offline the same way. Photos need the internet to post.
- Notifications are standard web push, sent by the server (`backend/push.js`). Script Property `PUSH_KEYS` must never change: every device would have to turn them on again.
- The evening check (`evening` in `backend/push.js`, rules in `core.js`) is a Google time trigger made by The Match > Turn on. It runs the newest pushed code, not the released version. The app sends it the day's card total and the topics left as soon as they change.
- Deck contents are untrusted: scripts inside cards never run.
- First Aid topic names and pages live in the private sheet's "First Aid" tab, one column per block, taken from your 2026 book. You can correct them there, but renaming a topic after ticking it starts it unticked.

## Ways considered

| | Good | Bad |
|---|---|---|
| **Decks on each device (chosen by you)** | Free, offline, simple | Import once per device |
| One shared upload to Google Drive | One import | Slow and fragile for multi-gigabyte decks |
| Improve Anki with add-ons | Nothing to build | Keeps the clutter you want to leave, and add-ons don't run on iPhone |

## What's proven and what isn't

| Question | Answer so far |
|---|---|
| Can a web page read a real deck? | Yes: 588 cards, 159 pictures |
| Does it work on your iPhone? | Yes: opened in 0.2 seconds |
| Can it handle AnKing's number of cards? | Yes on the Mac, with a 35,000-card stand-in. Not tried on iPhone |
| Can an iPhone hold AnKing's pictures? | Unknown for a whole deck. If not, pictures are saved per system, and none are skipped |
| Windows laptops, sound, older deck format | Not tested yet |

## Phases
Each phase works on real devices before the next begins.

1. **Deck test:** done, except a real AnKing file.
2. **Flashcards:** your login, add deck, tick systems, study with a fixed 20 new cards a day, offline, progress backup. *Done when* you study the pharmacology deck on iPhone and Mac for three days with matching progress, and it opens on one Windows laptop.
3. **Choose what you're studying:** First Aid tags for AnKing-style decks, daily new cards, pause, skip, cards you keep missing. Built. *Done when* a real AnKing file works on one iPhone.
4. **Planner:** all three logins, First Aid blocks, deadlines, calendar. Built, with the topics of all 16 blocks. *Done when* each of you has a real plan in it.
5. **Hub:** partners' progress, board, nudges, notifications. Built. Notifications are on at the server; each person turns them on per device. *Done when* a nudge reaches an iPhone and a Windows laptop.
6. **Automatic reminders:** evening reminder, two-day alert, exam countdown. Built. The evening check starts once the owner clicks The Match > Turn on.

Exams are at the end of 2027, so this order stands.
