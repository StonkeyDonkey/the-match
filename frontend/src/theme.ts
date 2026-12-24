/** Light or dark, chosen on this device; nothing saved means it follows the phone. index.html applies it before the first paint. */
export type Theme = 'light' | 'dark'
const KEY = 'thematch.theme', LIGHT = '#f3f7ff', DARK = '#070b16'

export const savedTheme = () => localStorage.getItem(KEY) as Theme | null

/** Colours the page, and the bar around it through the two theme-color tags (light, then dark). */
export function applyTheme(t = savedTheme()) {
  document.documentElement.dataset.theme = t || ''
  const [light, dark] = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
  light.content = t === 'dark' ? DARK : LIGHT
  dark.content = t === 'light' ? LIGHT : DARK
}
export function saveTheme(t: Theme | null) {
  if (t) localStorage.setItem(KEY, t)
  else localStorage.removeItem(KEY)
  applyTheme(t)
}
