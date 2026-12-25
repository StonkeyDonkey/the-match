// Which topics of a deck belong to a First Aid block. Decks name them freely, so this only makes a
// suggestion, which is always confirmed by hand.
import type { Topic } from './deck/topics.ts'

const STEMS: Record<string, RegExp> = {
  Biochemistry: /biochem/, Immunology: /immun/, Microbiology: /microb|^micro$/, Pathology: /patholog|^path(oma)?$/, Pharmacology: /pharmac|^pharm$/,
  'Public Health Sciences': /public health|biostat|epidemiol|ethics/, Cardiovascular: /cardi/, Endocrine: /endocrin|^endo$/, Gastrointestinal: /gastro|^gi$/,
  'Hematology and Oncology': /h(a?e)mat|^heme|oncolog/, 'Musculoskeletal, Skin, and Connective Tissue': /musculo|^msk|dermat|connective/,
  'Neurology and Special Senses': /neuro/, Psychiatry: /psych/, Renal: /renal|nephro|kidney/, Reproductive: /reproduc|^repro|ob.?gyn/, Respiratory: /respir|pulmon/,
}
export const BLOCKS = Object.keys(STEMS)
const GENERAL = new Set(BLOCKS.slice(0, 6)) // "Pathology" inside Renal is about the kidney, so these match only at the top

export type Match = { top: Topic; topic: Topic }
export function matching(deckName: string, topics: Topic[], block: string): Match[] {
  const stem = STEMS[block]
  if (!stem) return []
  const is = (name: string) => stem.test(name.toLowerCase().replace(/^[^a-z]+/, ''))
  const out: Match[] = []
  topics = topics.filter((t) => !t.extra) // the same cards again
  for (const top of topics) {
    if (is(top.name)) out.push({ top, topic: top })
    else if (!GENERAL.has(block)) for (const topic of top.kids) if (is(topic.name)) out.push({ top, topic })
  }
  return out.length || !is(deckName) ? out : topics.map((top) => ({ top, topic: top }))
}
