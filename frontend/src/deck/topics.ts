/** One line in "What are you studying?". `path` is the same on every device, so ticks can sync. */
export type Topic = { path: string; name: string; cards: Uint32Array; kids: Topic[] }
type Node = { name: string; path: string; cards: number[]; kids: Map<string, Node> }

const node = (name: string, path: string): Node => ({ name, path, cards: [], kids: new Map() })

function grow(root: Node, parts: string[], card: number) {
  let at = root
  for (const name of parts) {
    let kid = at.kids.get(name)
    if (!kid) at.kids.set(name, kid = node(name, at.path ? at.path + '::' + name : name))
    if (kid.cards.at(-1) !== card) kid.cards.push(card)
    at = kid
  }
}

/** Skip levels that offer no choice: "Mnemosyne > First Aid > Pharmacology" starts at Pharmacology's topics. */
function firstChoice(n: Node): Node {
  while (n.kids.size === 1) {
    const only = n.kids.values().next().value!
    if (!only.kids.size) break
    n = only
  }
  return n
}

/** "#04_Cardio-vascular" reads as "Cardio-vascular". */
export const niceName = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, '').replace(/^\d+_+(?=\p{L})/u, '').replaceAll('_', ' ').trim() || s

function finish(n: Node): Topic[] {
  return [...n.kids.values()]
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
    .map((k) => ({ path: k.path, name: niceName(k.name), cards: Uint32Array.from(k.cards), kids: finish(k) }))
}

/**
 * Folders when the deck has them; otherwise its First Aid tags (AnKing keeps every card in one folder),
 * otherwise all tags. Cards that fit nowhere go under "Everything else", so none is ever lost.
 */
export function buildTopics(deckName: string, folders: string[][], tags: string[][]): Topic[] {
  const byFolder = node('', ''), byTag = node('', '')
  folders.forEach((f, i) => grow(byFolder, f, i))
  let from = firstChoice(byFolder)
  if (from.kids.size < 2) {
    tags.forEach((list, i) => list.forEach((t) => grow(byTag, t.split('::').filter(Boolean), i)))
    let best: Node | null = null
    const look = (n: Node) => { for (const k of n.kids.values()) { if (/first_?-?aid/i.test(k.name) && k.kids.size > 1 && k.cards.length > (best?.cards.length || 0)) best = k; look(k) } }
    look(byTag)
    const tagged = best || firstChoice(byTag)
    if (tagged.kids.size > 1) from = tagged
  }
  const topics = finish(from)
  const seen = new Uint8Array(folders.length)
  topics.forEach((t) => t.cards.forEach((c) => { seen[c] = 1 }))
  const rest = Uint32Array.from(folders.keys()).filter((i) => !seen[i])
  if (rest.length) topics.push({ path: deckName + '::*', name: topics.length ? 'Everything else' : 'All cards', cards: rest, kids: [] })
  return topics
}
