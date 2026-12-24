import type { Outline, PlanEv } from './plan'
import type { Ev } from './schedule'

// The Apps Script address (ends in /exec); the only thing the app knows about the server.
// Until it is filled in, the app works on one device without signing in.
export const API_URL: string = import.meta.env.VITE_API_URL || ''

export type Person = { id: string; name: string }
export type Session = { token: string; user: string; name: string }

const KEY = 'thematch.session'
export const loadSession = (): Session | null => JSON.parse(localStorage.getItem(KEY) || 'null')
export const saveSession = (s: Session | null) => (s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY))

export class ApiError extends Error {}

// Apps Script cannot answer a CORS preflight, so JSON travels as text/plain.
async function call<T>(body: Record<string, unknown>): Promise<T> {
  let res: Response
  const text = JSON.stringify(body)
  // Lets the last answers still go out when the app is being closed. Browsers allow 64 KB for that.
  const keepalive = document.visibilityState === 'hidden' && text.length < 20_000
  try {
    res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: text, keepalive })
  } catch { throw new ApiError('offline') }
  const r = await res.json().catch(() => ({ ok: false, error: 'offline' }))
  if (!r.ok) throw new ApiError(r.error)
  return r.data as T
}

const device = () => (/iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Windows/.test(navigator.userAgent) ? 'Windows' : /Mac/.test(navigator.userAgent) ? 'Mac' : 'Other')
export const api = {
  names: () => call<Person[]>({ action: 'names' }),
  login: (user: string, pin: string) => call<{ token: string }>({ action: 'login', user, pin, device: device() }),
  join: (user: string, code: string, pin: string) => call<{ token: string }>({ action: 'join', user, code, pin, device: device() }),
  logout: (token: string) => call<null>({ action: 'logout', token }),
  sync: (token: string, after: number, events: Ev[], planAfter: number, plan: PlanEv[]) =>
    call<{ events: string[]; last: number; more: boolean; plan: { rows: [user: string, list: string][]; last: number; more: boolean } }>({ action: 'sync', token, after, events, planAfter, plan, device: device() }),
  addPhoto: (token: string, data: string) => call<{ id: string }>({ action: 'addPhoto', token, data }),
  photo: (token: string, id: string) => call<{ data: string }>({ action: 'photo', token, id }),
  dropPhoto: (token: string, id: string) => call<null>({ action: 'dropPhoto', token, id }),
  notify: (token: string) => call<{ key: string; ready: boolean; on: string[] }>({ action: 'notify', token }),
  notifyOn: (token: string, sub: PushSubscriptionJSON) => call<null>({ action: 'notifyOn', token, sub }),
  notifyOff: (token: string, endpoint: string) => call<null>({ action: 'notifyOff', token, endpoint }),
  notifyTest: (token: string) => call<{ sent: boolean; code: number }>({ action: 'notifyTest', token }),
  outline: (token: string) => call<Outline>({ action: 'outline', token }),
}
