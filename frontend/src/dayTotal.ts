import { useCallback } from 'react'
import { dayOf } from './schedule'
import { useStore } from './store'

/**
 * Tells the partners and the evening reminder how many cards are done: a number, never which ones. Written only when
 * it grows, so two devices with different decks don't keep correcting each other, or when today's cards were `edited`.
 */
export function useDayTotal(): (done: number, left: number, edited?: boolean) => void {
  const { session, synced, cards, plans, progress, recordPlan, syncNow } = useStore()
  return useCallback((done, left, edited) => {
    if (!session || !synced || !cards.length) return
    const now = Date.now(), today = dayOf(now)
    const changes: [string, number[]][] = [], before = plans.get(session.user, 'day:' + today), last = plans.get(session.user, 'day:' + (today - 1))
    if (edited || !before || done > before[0]) changes.push(['day:' + today, [done, done + left]])
    const missed = progress.answeredOn(now - 864e5) // the app may have been closed in the middle of studying
    if (missed > (last?.[0] || 0)) changes.push(['day:' + (today - 1), last && last.length > 1 ? [missed, Math.max(missed, last[1])] : [missed]])
    if (!changes.length) return
    recordPlan(changes)
    syncNow()
  }, [session, synced, cards, plans, progress, recordPlan, syncNow])
}
