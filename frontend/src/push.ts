// Notifications on this device. The server sends them (backend/push.js); this asks for permission and
// tells the server where this device can be reached.
import { api } from './api'

export type PushState = 'unsupported' | 'off' | 'blocked' | 'on'

/** On an iPhone this is only supported when the app is opened from the Home Screen. */
export function pushState(): PushState {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return Notification.permission === 'granted' ? 'on' : Notification.permission === 'denied' ? 'blocked' : 'off'
}

/** Must be called straight from a tap: iPhones ignore the question otherwise. */
export async function turnOnPush(token: string): Promise<PushState> {
  if ((await Notification.requestPermission()) === 'granted') await connectPush(token)
  return pushState()
}

/** Gives the server this device's address. Safe to repeat: it runs at every start, so it repairs itself. */
export async function connectPush(token: string): Promise<void> {
  if (pushState() !== 'on') return
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes((await api.notify(token)).key) }))
  await api.notifyOn(token, sub.toJSON())
}

/** On signing out: this device stops getting that person's notifications. */
export async function disconnectPush(token: string): Promise<void> {
  if (pushState() !== 'on') return
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()
  if (sub) await Promise.allSettled([api.notifyOff(token, sub.endpoint), sub.unsubscribe()])
}

const bytes = (b64url: string) => Uint8Array.from(atob(b64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
