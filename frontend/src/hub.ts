// The board and the nudges. They are entries in the shared plans (plan.ts): each person writes only their own,
// the newest value of each wins, and removing one means writing null.
//   post:<id> [text, photo]   say:<whose>-<post id>:<id> [text]   like:<whose>-<post id> [emoji]
//   nudge:<to>:<id> [text]    day:<day> [cards answered, cards planned]
import type { PlanEv, Plans } from './plan'

export type Comment = { user: string; key: string; t: number; text: string }
export type Post = { ref: string; user: string; key: string; t: number; text: string; photo: string; comments: Comment[]; likes: { user: string; emoji: string }[] }

/** Until when this device has looked at the hub. */
export const SEEN = 'thematch.hubSeen'
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

const words = (e: PlanEv) => e[2] as string[]

/** Newest first. Comments and reactions of a removed post go with it. */
export function board(plans: Plans, users: string[]): Post[] {
  const posts = new Map<string, Post>()
  for (const user of users) for (const e of plans.all(user, 'post:')) {
    const ref = user + '-' + e[1].slice(5)
    posts.set(ref, { ref, user, key: e[1], t: e[0], text: words(e)[0], photo: words(e)[1] || '', comments: [], likes: [] })
  }
  for (const user of users) {
    for (const e of plans.all(user, 'say:')) posts.get(e[1].split(':')[1])?.comments.push({ user, key: e[1], t: e[0], text: words(e)[0] })
    for (const e of plans.all(user, 'like:')) posts.get(e[1].slice(5))?.likes.push({ user, emoji: words(e)[0] })
  }
  const all = [...posts.values()].sort((a, b) => b.t - a.t)
  all.forEach((p) => p.comments.sort((a, b) => a.t - b.t))
  return all
}

export function nudges(plans: Plans, users: string[], me: string, since: number): Comment[] {
  return users.filter((u) => u !== me).flatMap((user) => plans.all(user, `nudge:${me}:`).map((e) => ({ user, key: e[1], t: e[0], text: words(e)[0] })))
    .filter((n) => n.t > since).sort((a, b) => b.t - a.t)
}

/** What the others wrote after `seen`: posts, comments and nudges to me. */
export function news(plans: Plans, users: string[], me: string, seen: number): PlanEv[] {
  const refs = new Set(board(plans, users).map((p) => p.ref))
  return users.filter((u) => u !== me).flatMap((u) => [...plans.all(u, 'post:'), ...plans.all(u, 'say:').filter((e) => refs.has(e[1].split(':')[1])), ...plans.all(u, `nudge:${me}:`)])
    .filter((e) => e[0] > seen)
}

/** The last seven days, oldest first: 1 all cards done, 0 none, in between some. */
export function week(plans: Plans, user: string, today: number): number[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = plans.get(user, 'day:' + (today - 6 + i))
    return !d ? 0 : d.length < 2 ? (d[0] ? .5 : 0) : d[1] ? Math.min(1, d[0] / d[1]) : 1
  })
}
