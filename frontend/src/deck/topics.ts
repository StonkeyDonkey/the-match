/** One line in "What are you studying?". `path` is the same on every device, so ticks can sync. */
export type Topic = { path: string; name: string; cards: Uint32Array; kids: Topic[]; /** Another way to choose cards that are in the main topics too: the deck's own labels. */ extra?: true }
type Node = { name: string; path: string; cards: number[]; kids: Map<string, Node> }

const node = (name: string, path: string): Node => ({ name, path, cards: [], kids: new Map() })

function grow(root: Node, parts: string[], card: number) {
  let at = root
  for (const name of parts) {
    const id = name.toLowerCase() // to Anki, "Cardio" and "cardio" are the same
    let kid = at.kids.get(id)
    if (!kid) at.kids.set(id, kid = node(name, at.path ? at.path + '::' + name : name))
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

/** `prefix` keeps a tag and a folder of the same name apart. */
function finish(nodes: Iterable<Node>, prefix = ''): Topic[] {
  return [...nodes]
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
    .map((n) => {
      const kids = finish(n.kids.values(), prefix), path = prefix + n.path
      return { path, name: niceName(n.name), cards: Uint32Array.from(n.cards), kids: kids.length ? withRest(kids, n.cards, path) : kids }
    })
}

/** Cards that are in none of the topics get a line of their own, so each one can be ticked. */
function withRest(topics: Topic[], cards: Iterable<number>, path: string): Topic[] {
  const seen = new Set<number>()
  for (const t of topics) for (const c of t.cards) seen.add(c)
  const rest = Uint32Array.from(cards).filter((c) => !seen.has(c))
  return rest.length ? [...topics, { path: path + '::*', name: topics.length ? 'Everything else' : 'All cards', cards: rest, kids: [] }] : topics
}

/** The branches that neither are `chosen` nor hold it. */
const beside = (n: Node, chosen: Node): Node[] => [...n.kids.values()].flatMap((k) => (k === chosen ? [] : (chosen.path + '::').startsWith(k.path + '::') ? beside(k, chosen) : [k]))

/**
 * Folders when the deck has them; otherwise its First Aid tags (AnKing keeps every card in one folder),
 * otherwise all tags. Cards that fit nowhere go under "Everything else", so none is ever lost.
 * Whatever else Anki could pick cards by, the other tags or a folder inside, follows as `extra`.
 */
export function buildTopics(deckName: string, folders: string[][], tags: string[][]): Topic[] {
  const byFolder = node('', ''), byTag = node('', '')
  folders.forEach((f, i) => grow(byFolder, f, i))
  tags.forEach((list, i) => list.forEach((t) => grow(byTag, t.split('::').filter(Boolean), i)))
  const folder = firstChoice(byFolder)
  let from = folder, extra = finish(byTag.kids.values(), '#tags::')
  if (from.kids.size < 2) {
    let best: Node | null = null
    const look = (n: Node) => { for (const k of n.kids.values()) { if (/first_?-?aid/i.test(k.name) && k.kids.size > 1 && k.cards.length > (best?.cards.length || 0)) best = k; look(k) } }
    look(byTag)
    const tagged: Node = best || firstChoice(byTag)
    if (tagged.kids.size > 1) {
      from = tagged
      const inside = [...folder.kids.values()].filter((k) => k.cards.length < folder.cards.length)
      extra = [...finish(beside(byTag, tagged)), ...finish(inside, '#folders::')]
    }
  }
  return [...withRest(finish(from.kids.values()), folders.keys(), deckName), ...extra.map((t) => ({ ...t, extra: true as const }))]
}
