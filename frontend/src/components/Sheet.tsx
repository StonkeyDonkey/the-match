import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'

import Icon from './Icon'

const DESKTOP = '(min-width: 1000px)' // the same width as in styles.css
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)' // the curve of iPhone sheets
const translateY = (el: HTMLElement) => new DOMMatrix(getComputedStyle(el).transform).m42

/**
 * A bottom sheet that slides up over the screen; drag it down (or flick it) to close it.
 * On a laptop it is a window in the middle instead; Escape closes it.
 * On iPhone the keyboard covers the bottom of the screen without resizing the page, so the sheet
 * follows the visible area (window.visualViewport) and stays above the keyboard.
 */
export default function Sheet({ title, onClose, children }: { title?: string; onClose: () => void; children: ReactNode }) {
  const backdrop = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const vv = window.visualViewport
    const fit = () => {
      const el = backdrop.current
      if (!el || !vv) return
      el.style.top = `${vv.offsetTop}px`
      el.style.height = `${vv.height}px`
      el.style.bottom = 'auto'
      // When the keyboard is open the visible area is much shorter than the screen.
      el.classList.toggle('keyboard-open', window.innerHeight - vv.height > 120)
    }
    // Keep the box being typed in visible once the keyboard has finished opening.
    const onFocus = (e: FocusEvent) => {
      const target = e.target as HTMLElement
      if (!target.matches('input, textarea, select')) return
      setTimeout(() => target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300)
    }
    fit()
    vv?.addEventListener('resize', fit)
    vv?.addEventListener('scroll', fit)
    const s = sheet.current
    s?.addEventListener('focusin', onFocus)
    return () => {
      document.body.style.overflow = prev
      vv?.removeEventListener('resize', fit)
      vv?.removeEventListener('scroll', fit)
      s?.removeEventListener('focusin', onFocus)
    }
  }, [])

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current() }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [])

  // Drag to close. Written straight to the element, so the sheet stays under the finger.
  useEffect(() => {
    const el = sheet.current!
    const back = backdrop.current!
    let start: { x: number; y: number; from: number } | null = null
    let dragging = false
    let y = 0
    let last = { y: 0, at: 0, speed: 0 } // speed in px per ms

    const down = (e: TouchEvent) => {
      const f = e.touches[0]
      // Two fingers, or a box that scrolls or slides by itself, is not a drag.
      start = e.touches.length > 1 || (e.target as Element).closest('textarea, input[type="range"]') ? null
        : { x: f.clientX, y: f.clientY, from: translateY(el) }
      last = { y: f.clientY, at: e.timeStamp, speed: 0 }
    }
    const move = (e: TouchEvent) => {
      if (!start) return
      const f = e.touches[0]
      const dy = f.clientY - start.y
      if (!dragging) {
        // Sideways, upwards or in the middle of a long sheet: that is scrolling, leave it alone.
        if (dy <= Math.abs(f.clientX - start.x) || el.scrollTop > 0) { if (dy) start = null; return }
        dragging = true
        el.style.transition = back.style.transition = 'none'
      }
      e.preventDefault()
      y = Math.max(0, start.from + dy)
      const ms = e.timeStamp - last.at
      if (ms > 0) last = { y: f.clientY, at: e.timeStamp, speed: (f.clientY - last.y) / ms }
      el.style.transform = `translateY(${y}px)`
      back.style.backgroundColor = `rgba(0, 0, 0, ${0.32 * (1 - y / el.offsetHeight)})`
    }
    const up = (e: TouchEvent) => {
      if (!dragging) return
      dragging = false
      el.style.transition = back.style.transition = ''
      // Where the flick would come to rest (Apple's scroll slow-down), not where the finger let go.
      const speed = e.timeStamp - last.at > 80 ? 0 : last.speed
      if (e.type === 'touchend' && y + speed * 499 > el.offsetHeight / 2) return close.current()
      el.style.transform = back.style.backgroundColor = ''
    }
    el.addEventListener('touchstart', down, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', up)
    el.addEventListener('touchcancel', up)
    return () => {
      el.removeEventListener('touchstart', down)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', up)
      el.removeEventListener('touchcancel', up)
    }
  }, [])

  // Slide away however it was closed (drag, button, or after saving): once React has taken the
  // sheet off the page, the same element goes back for a moment, only to be seen leaving.
  useLayoutEffect(() => {
    const el = sheet.current!
    const back = backdrop.current!
    return () => {
      const from = translateY(el)
      const colour = getComputedStyle(back).backgroundColor
      queueMicrotask(() => {
        if (back.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) return
        back.inert = true
        back.style.pointerEvents = 'none'
        back.style.transition = el.style.transition = 'none' // or it would slide in again
        document.body.append(back)
        const timing = { duration: 350, easing: EASE, fill: 'forwards' } as const
        back.animate({ backgroundColor: [colour, 'rgba(0, 0, 0, 0)'] }, timing)
        el.animate(matchMedia(DESKTOP).matches ? { transform: ['none', 'translateY(12px) scale(.98)'], opacity: [1, 0] } : { transform: [`translateY(${from}px)`, 'translateY(100%)'] }, timing).finished.finally(() => back.remove())
      })
    }
  }, [])

  return (
    <div className="sheet-backdrop" ref={backdrop} onClick={onClose}>
      <div className="sheet" ref={sheet} role="dialog" aria-modal="true" aria-label={title || undefined} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  )
}
