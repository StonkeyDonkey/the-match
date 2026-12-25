// What a person's own answers say about their cards. Worked out on the device from the saved answers; none of it is sent.
import { fsrs } from 'ts-fsrs'
import { Code, dayOf, keepsMissing, studyDate, type CardState, type Ev, type Progress } from './schedule.ts'

/** How a card has been for this person. */
export type Feel = 'hard' | 'early' | 'middle' | 'easy'
/** From the ones to keep on a heavy day to the ones to postpone first. */
export const FEELS: Feel[] = ['hard', 'early', 'middle', 'easy']
export const FEEL_NAMES: Record<Feel, string> = { hard: 'Hard', early: 'Too early to tell', middle: 'In between', easy: 'Easy' }
const none = (): Record<Feel, number> => ({ hard: 0, early: 0, middle: 0, easy: 0 })
const model = fsrs()

/** The first answer on each study day: a repeat minutes later says little about memory. */
const daily = (s: CardState): Ev[] => s.answers.filter((a, i) => !i || dayOf(a[0]) !== dayOf(s.answers[i - 1][0]))

export function feel(s: CardState): Feel {
  const codes = daily(s).map((a) => a[2]), rough = (code: number) => code <= Code.hard
  if (codes.length < 2) return 'early'
  if (keepsMissing(s) || codes.slice(-3).filter(rough).length > 1) return 'hard'
  const since = codes.slice(codes.findLastIndex(rough) + 1)
  return since.length >= 3 || since.filter((code) => code === Code.easy).length >= 2 ? 'easy' : 'middle'
}

export function countFeels(p: Progress, cards: { key: string }[]): Record<Feel, number> {
  const n = none()
  for (const c of cards) n[feel(p.state(c.key))]++
  return n
}

export function statistics(p: Progress, now: number) {
  const today = dayOf(now), at = studyDate(now)
  const n = {
    started: 0,
    /** How many of the started cards are probably remembered right now. */
    known: 0,
    feels: none(),
    /** Cards seen again on a later day in the last 30 days, and how many of those weren't forgotten. */
    asked: 0, right: 0,
    /** Forgot, Hard, Got it, Easy: in the last 7 days, and in the 7 before. */
    weeks: [[0, 0, 0, 0], [0, 0, 0, 0]],
    /** Answers on each of the last 14 days, today last. */
    days: Array<number>(14).fill(0),
  }
  for (const s of p.answered()) {
    n.started++
    n.known += model.retrievability(s.card!, at)
    n.feels[feel(s)]++
    daily(s).forEach((a, i) => {
      const ago = today - dayOf(a[0])
      if (ago < 0) return // from a device whose clock is ahead
      if (i && ago < 30) { n.asked++; if (a[2] !== Code.forgot) n.right++ }
      if (ago < 14) n.weeks[ago < 7 ? 0 : 1][a[2] - 1]++
    })
    for (const a of s.answers) { const ago = today - dayOf(a[0]); if (ago >= 0 && ago < 14) n.days[13 - ago]++ }
  }
  return n
}

/** Seen-before cards that come back on each of the next 14 days, tomorrow first. */
export function coming(p: Progress, cards: { key: string }[], now: number): number[] {
  const today = dayOf(now), days = Array<number>(14).fill(0)
  for (const key of new Set(cards.map((c) => c.key))) {
    const s = p.state(key)
    if (!s.card || s.paused) continue
    const day = Math.max(dayOf(s.card.due.getTime()), s.skipped + 1) - today
    if (day > 0 && day <= 14) days[day - 1]++
  }
  return days
}

/** The topics with the most hard cards. */
export function tough(topics: Map<string, Set<string>>, p: Progress): { name: string; hard: number; started: number }[] {
  return [...topics].map(([name, keys]) => {
    const states = [...keys].map((key) => p.state(key)).filter((s) => s.answers.length)
    return { name, hard: states.filter((s) => feel(s) === 'hard').length, started: states.length }
  }).filter((t) => t.hard).sort((a, b) => b.hard - a.hard).slice(0, 5)
}
