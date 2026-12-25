// Decks on this device, study progress, and sending progress to the server and back.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, API_URL, ApiError, type Session } from './api'
import { chosenCards, tickedParts } from './chosen'
import { idbAddEvents, idbAll, idbClear, idbDeleteMany, idbGet, idbSet } from './db'
import { cardReady, loadDecks, loadSaved, removeDeck, removePictures, runJob, stillNeeded, type Deck } from './deck/library'
import type { Step } from './deck/apkg'
import { replaces } from './deck/files'
import { SEEN } from './hub'
import { Plans, type Outline, type PlanEv, type PlanValue } from './plan'
import { Code, eventId, Progress, type Ev } from './schedule'

/** `topic` is the organ system; `part` is the smallest ticked topic inside it. */
export type StudyCard = { key: string; deck: Deck; k: number; topic: string; part: string }
export type Saving = { id: string; done: number; total: number }

type Store = {
  session: Session | null
  loaded: boolean
  decks: Deck[]
  progress: Progress
  /** Changes whenever progress does, so screens know to look again. */
  version: number
  /** Cards of ticked topics whose pictures are all here. */
  cards: StudyCard[]
  /** Which cards of each deck belong to ticked topics. */
  chosen: Map<string, Set<number>>
  /** Cards of ticked topics held back until their pictures are here. */
  waiting: number
  record: (key: string, code: number, ref?: number) => Ev
  plans: Plans
  /** First Aid blocks and their topics, and who is who; null until the server has sent them once. */
  outline: Outline | null
  recordPlan: (changes: [key: string, value: PlanValue | null][]) => void
  /** True once this start has heard everything from the server. */
  synced: boolean
  addDeck: (file: File, on: (s: Step) => void) => Promise<string>
  deleteDeck: (id: string) => Promise<void>
  /** Saves pictures for the ticked topics (or all). Give the file again if the app was closed since. */
  savePictures: (id: string, all?: boolean, file?: File) => Promise<void>
  hasFile: (id: string) => boolean
  freeSpace: (id: string, chunks: number[]) => Promise<void>
  saving: Saving | null
  unsent: number
  syncProblem: string
  syncNow: () => Promise<void>
  toast: string
  say: (msg: string) => void
}

const Ctx = createContext<Store | null>(null)
export const useStore = () => useContext(Ctx)!

const PROBLEMS: Record<string, string> = {
  not_a_deck: 'That file isn’t an Anki deck. Choose a file ending in .apkg.',
  no_cards: 'There are no cards this app can show in that deck.',
  damaged_file: 'The deck file is incomplete. Download it again.',
  other_deck: 'That’s a different deck. Choose the same file you added.',
  unreadable: 'The file can’t be read. If it’s in iCloud, download it to this device first.',
  full: 'This device is out of space for the app. Everything saved so far is kept.',
}
export const explain = (e: unknown) => PROBLEMS[(e as Error).message] || `Something went wrong. Close the app, open it again and retry. (${(e as Error).message})`
export const size = (n: number) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : Math.max(1, Math.round(n / 1e6)) + ' MB')

export function StoreProvider({ session, onSignedOut, children }: { session: Session | null; onSignedOut: () => void; children: ReactNode }) {
  const [decks, setDecks] = useState<Deck[]>([])
  const [loaded, setLoaded] = useState(false)
  const [version, bump] = useState(0)
  const [saving, setSaving] = useState<Saving | null>(null)
  const [unsentCount, setUnsentCount] = useState(0)
  const [syncProblem, setSyncProblem] = useState('')
  const [synced, setSynced] = useState(false)
  const [toast, setToast] = useState('')
  const [progress] = useState(() => new Progress())
  const [plans] = useState(() => new Plans())
  const [outline, setOutline] = useState<Outline | null>(null)
  const unsent = useRef(new Map<string, Ev>())
  const planUnsent = useRef(new Map<string, PlanEv>())
  const planAfter = useRef(0)
  const after = useRef(0)
  const lastTime = useRef(0)
  const files = useRef(new Map<string, File>())
  const timer = useRef(0)

  const say = useCallback((msg: string) => {
    setToast(msg)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 5000)
  }, [])

  // ---------- progress ----------
  const syncing = useRef<Promise<void> | null>(null)
  const syncNow = useCallback((): Promise<void> => {
    if (!session || !API_URL || !lastTime.current) return Promise.resolve()
    return syncing.current ||= (async () => {
      try {
        for (;;) {
          const batch = firstOf(unsent.current), planBatch = firstOf(planUnsent.current)
          const r = await api.sync(session.token, after.current, batch, planAfter.current, planBatch)
          const sent = batch.map(eventId)
          await idbDeleteMany('unsent', sent)
          sent.forEach((id) => unsent.current.delete(id))
          const news = progress.add(r.events.flatMap((s) => JSON.parse(s) as Ev[]))
          await idbAddEvents(news.map((e) => [eventId(e), e]), false)
          await idbSet('kv', 'after', after.current = r.last)
          const planSent = planBatch.map((e) => planId(session.user, e))
          await idbDeleteMany('planUnsent', planSent)
          planSent.forEach((id) => planUnsent.current.delete(id))
          let planNews = 0
          for (const [user, text] of r.plan.rows) {
            const changed = plans.add(user, JSON.parse(text) as PlanEv[])
            planNews += changed.length
            await idbAddEvents(changed.map((e) => [planId(user, e), [user, e]]), false, 'plan')
          }
          await idbSet('kv', 'planAfter', planAfter.current = r.plan.last)
          if (news.length || planNews) bump((v) => v + 1)
          setUnsentCount(unsent.current.size + planUnsent.current.size)
          if (!r.more && !r.plan.more && !unsent.current.size && !planUnsent.current.size) break
        }
        setSyncProblem('')
        setSynced(true)
      } catch (e) {
        if (e instanceof ApiError && e.message === 'unauthorized') onSignedOut()
        else setSyncProblem(e instanceof ApiError && e.message === 'offline' ? 'offline' : 'failed')
      } finally { syncing.current = null }
    })()
  }, [session, progress, plans, onSignedOut])

  const record = useCallback((key: string, code: number, ref?: number): Ev => {
    lastTime.current = Math.max(Date.now(), lastTime.current + 1) // two taps never share a time
    const e: Ev = ref === undefined ? [lastTime.current, key, code] : [lastTime.current, key, code, ref]
    progress.add([e])
    unsent.current.set(eventId(e), e)
    setUnsentCount(unsent.current.size + planUnsent.current.size)
    bump((v) => v + 1)
    idbAddEvents([[eventId(e), e]], true).catch(() => say('This device couldn’t save that answer. Free some space.'))
    return e
  }, [progress, say])

  const recordPlan = useCallback((changes: [key: string, value: PlanValue | null][]) => {
    if (!session || !changes.length) return
    const t = lastTime.current = Math.max(Date.now(), lastTime.current + 1)
    const list = changes.map(([key, value]): PlanEv => [t, key, value])
    plans.add(session.user, list)
    list.forEach((e) => planUnsent.current.set(planId(session.user, e), e))
    setUnsentCount(unsent.current.size + planUnsent.current.size)
    bump((v) => v + 1)
    idbAddEvents(list.map((e) => [planId(session.user, e), [session.user, e]]), true, 'plan').catch(() => say('This device couldn’t save that change. Free some space.'))
  }, [session, plans, say])

  useEffect(() => { // the topic list changes rarely, so once per start is enough
    let gone = false
    idbGet<Outline>('kv', 'outline').then((o) => { if (o && !gone) setOutline((now) => now || o) }, () => {})
    if (session && API_URL) api.outline(session.token).then((o) => { if (!gone) { setOutline(o); idbSet('kv', 'outline', o).catch(() => {}) } }, () => {})
    return () => { gone = true }
  }, [session])

  useEffect(() => {
    let gone = false
    Promise.all([loadDecks(), idbAll<Ev>('events'), idbAll<Ev>('unsent'), idbGet<number>('kv', 'after'), idbAll<[string, PlanEv]>('plan'), idbAll<[string, PlanEv]>('planUnsent'), idbGet<number>('kv', 'planAfter')]).then(([d, events, waiting, seen, plan, planWaiting, planSeen]) => {
      if (gone) return
      progress.add(events)
      waiting.forEach((e) => unsent.current.set(eventId(e), e))
      plan.forEach(([user, e]) => plans.add(user, [e]))
      planWaiting.forEach(([user, e]) => { if (user === session?.user) planUnsent.current.set(planId(user, e), e) })
      after.current = seen || 0
      planAfter.current = planSeen || 0
      lastTime.current = plan.reduce((m, [user, e]) => (user === session?.user ? Math.max(m, e[0]) : m), events.reduce((m, e) => Math.max(m, e[0]), 1))
      setDecks(d); setUnsentCount(waiting.length + planWaiting.length); setLoaded(true); bump((v) => v + 1)
      syncNow()
    }, () => { if (!gone) { setLoaded(true); say('This browser won’t let the app store anything. Turn off private browsing.') } })
    const tick = setInterval(() => { if (document.visibilityState === 'visible') syncNow() }, 30_000)
    const now = () => { syncNow() }
    document.addEventListener('visibilitychange', now)
    window.addEventListener('online', now)
    return () => { gone = true; clearInterval(tick); document.removeEventListener('visibilitychange', now); window.removeEventListener('online', now) }
  }, [progress, plans, session, say, syncNow])

  // ---------- decks ----------
  const addDeck = useCallback(async (file: File, on: (s: Step) => void) => {
    navigator.storage.persist?.().catch(() => {}) // ask the browser never to clear our files by itself
    const id = await runJob({ do: 'add', file }, (r) => { if ('step' in r) on(r.step) })
    files.current.set(id, file)
    let all = await loadDecks()
    const added = all.find((d) => d.id === id)!
    // A newer version of a deck already here takes its place. Progress belongs to the cards, so it stays.
    for (const d of all) if (d.id !== id && replaces(d.keys, added.keys)) await removeDeck(d.id)
    all = await loadDecks()
    setDecks(all)
    return id
  }, [])

  const deleteDeck = useCallback(async (id: string) => {
    await removeDeck(id)
    files.current.delete(id)
    setDecks(await loadDecks())
  }, [])

  const queue = useRef<{ id: string; all: boolean }[]>([])
  const busy = useRef(false)
  const savePictures = useCallback(async (id: string, all = false, file?: File) => {
    if (file) files.current.set(id, file)
    if (files.current.has(id)) queue.current.push({ id, all })
    if (busy.current) return
    busy.current = true
    const awake = await navigator.wakeLock?.request('screen').catch(() => null) // a locked phone would pause it
    for (let job; (job = queue.current.shift());) {
      const { id, all } = job
      try {
        const deck = (await loadDecks()).find((d) => d.id === id), from = files.current.get(id)
        if (!deck || !from) continue
        const { media, size: bytes } = stillNeeded(deck, all ? deck.keys.keys() : chosenCards(deck.topics, progress))
        if (!media.length) continue
        const room = await navigator.storage.estimate().then((e) => (e.quota || 0) - (e.usage || 0), () => Infinity)
        if (bytes > room) { say(`These pictures need ${size(bytes)}, but the app has ${size(Math.max(0, room))} left here. Untick a topic, or free some space.`); continue }
        setSaving({ id, done: 0, total: media.length })
        await runJob({ do: 'save', file: from, id, media }, (r) => { if ('done' in r) setSaving({ id, ...r }) })
      } catch (e) {
        if (/unreadable|other_deck|damaged_file/.test((e as Error).message)) files.current.delete(id) // ask for the file again
        say(explain(e))
      }
      const saved = await loadSaved(id)
      if (saved) setDecks((list) => list.map((d) => (d.id === id ? { ...d, saved } : d)))
    }
    awake?.release()
    busy.current = false
    setSaving(null)
  }, [progress, say])

  const freeSpace = useCallback(async (id: string, chunks: number[]) => { await removePictures(id, chunks); setDecks(await loadDecks()) }, [])

  const chosen = useMemo(() => new Map(decks.map((d) => [d.id, chosenCards(d.topics, progress)])), [decks, progress, progress.tickCount])
  const { cards, waiting } = useMemo(() => {
    const cards: StudyCard[] = []
    let waiting = 0
    for (const deck of decks) {
      const placeOf = new Map<number, { topic: string; part: string }>()
      for (const t of deck.topics) for (const [k, part] of tickedParts([t], progress)) if (!placeOf.has(k)) placeOf.set(k, { topic: t.name, part })
      for (const k of [...chosen.get(deck.id)!].sort((a, b) => a - b)) {
        if (cardReady(deck, k)) cards.push({ key: deck.keys[k], deck, k, ...placeOf.get(k)! })
        else waiting++
      }
    }
    return { cards, waiting }
  }, [decks, chosen])

  const value: Store = {
    session, loaded, decks, progress, version, cards, chosen, waiting, record, plans, outline, recordPlan, synced, addDeck, deleteDeck, savePictures,
    hasFile: (id) => files.current.has(id), freeSpace, saving, unsent: unsentCount, syncProblem, syncNow, toast, say,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

const planId = (user: string, e: PlanEv) => `${user}|${e[0]}|${e[1]}`
/** As many as fit in one request: the server stores a batch in one cell. */
function firstOf<T>(waiting: Map<string, T>): T[] {
  const batch: T[] = []
  let room = 40_000
  for (const e of waiting.values()) { room -= JSON.stringify(e).length + 1; if (room < 0 || batch.length === 500) break; batch.push(e) }
  return batch
}

/** Whose progress is on this device, so two people's answers never mix. */
export const OWNER = 'thematch.owner'

/** Forget this person's progress on this device (it stays on the server). Decks stay. */
export async function clearProgress() {
  await Promise.all([idbClear('events'), idbClear('unsent'), idbClear('kv'), idbClear('plan'), idbClear('planUnsent')])
  localStorage.removeItem(OWNER)
  localStorage.removeItem(SEEN)
}
export { Code }
