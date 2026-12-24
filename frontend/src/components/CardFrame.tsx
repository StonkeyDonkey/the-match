import { useEffect, useRef, useState } from 'react'

/**
 * Shows deck HTML in a sealed frame: no scripts, no forms, and no way to load anything
 * but this card's own pictures. Safari ignores our own tap listeners in a frame without allow-scripts
 * (WebKit bug 218086), so scripts are stopped by the page's policy (default-src 'none') instead,
 * and prepare.ts also takes them out. The frame stays; only its contents change, so cards don't flash.
 */
const PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src blob: data: https:; media-src blob: https:; style-src 'unsafe-inline'">
<style id="deck"></style><style>
html,body{margin:0!important;background:#fff!important;height:auto!important}
html{-webkit-text-size-adjust:100%}
body.card{box-sizing:border-box!important;min-height:100vh!important;max-width:none!important;padding:28px 22px!important;color:#1d1d1f!important;font:400 19px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI Variable','Segoe UI',system-ui,sans-serif!important;text-align:center;overflow-wrap:break-word;display:flex;flex-direction:column}
#c{margin:auto;width:100%;max-width:720px}
.cloze{color:#1f5fe0!important;font-weight:650!important}
img{max-width:100%!important;height:auto!important;max-height:none!important;border-radius:8px;cursor:zoom-in}
a{color:#1f5fe0}
hr,[class*=divider]{border:0;border-top:1px solid #e5e5ea;margin:20px 0}
audio,video{width:100%;max-width:420px;margin:8px auto;display:block}
table{max-width:100%;margin:12px auto;border-collapse:collapse;font-size:16px}
td,th{border:1px solid #e5e5ea;padding:6px 8px}
ul,ol{text-align:left;padding-left:1.3em}
details{margin:12px 0;border-radius:14px;background:#f5f5f7;text-align:left;overflow:hidden}
summary{min-height:44px;padding:10px 16px;box-sizing:border-box;font-weight:600;font-size:16px;cursor:pointer;color:#1f5fe0}
details[open]{padding-bottom:14px}details>:not(summary){margin-inline:16px}
.no-picture{margin:12px 0;padding:14px;border-radius:14px;background:#fff4e0;color:#6b4300;font-size:15px}
</style><body class="card"><div id="c"></div>`

export default function CardFrame({ html, css, onTap, onPicture, onKey }: { html: string; css: string; onTap: () => void; onPicture: (src: string) => void; onKey: (e: KeyboardEvent) => void }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  const act = useRef({ onTap, onPicture, onKey })
  useEffect(() => { act.current = { onTap, onPicture, onKey } })

  function loaded() {
    const doc = frame.current!.contentDocument!
    doc.addEventListener('click', (e) => {
      const el = e.target as Element, link = el.closest('a')
      if (link) {
        e.preventDefault()
        if (/^https?:/.test(link.href)) window.open(link.href, '_blank', 'noopener')
      }
      if (el.tagName === 'IMG') act.current.onPicture((el as HTMLImageElement).src)
      else if (!el.closest('a, details, audio, video')) act.current.onTap()
    })
    doc.addEventListener('keydown', (e) => act.current.onKey(e))
    setReady(true)
  }

  useEffect(() => {
    const doc = frame.current?.contentDocument
    if (!ready || !doc) return
    doc.getElementById('deck')!.textContent = css
    doc.getElementById('c')!.innerHTML = html
    doc.defaultView!.scrollTo(0, 0)
    doc.getElementById('answer')?.scrollIntoView() // decks mark where the answer starts
  }, [ready, html, css])

  return <iframe ref={frame} className="card-frame" title="Flashcard" sandbox="allow-same-origin allow-scripts" srcDoc={PAGE} onLoad={loaded} />
}
