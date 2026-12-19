// One fixed-size index per catalog version. No requests or pairs of all titles.
export const fields = ['genre','story','mood']
export const tags = w => fields.flatMap(f => w[f])
export const normalize = text => text.normalize('NFKC').toLowerCase()
  .replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96))
  .replace(/\p{Script=Latin}/gu,c=>c.normalize('NFD').replace(/\p{M}/gu,''))
  .replace(/[\p{P}\p{Z}\p{S}\s]/gu, '')
export const scoreLabel = score => Math.round(100 * score)

export function compare(a,b) {
  const shared = []
  let score = 0
  const weights = [0.28,0.38,0.34]
  for (const [i,f] of fields.entries()) {
    const match = a[f].filter(t => b[f].includes(t))
    shared.push(...match)
    const norm = Math.sqrt(a[f].length * b[f].length)
    if (norm) score += weights[i] * match.length / norm
  }
  return {work:b,score:Math.min(1,score),shared}
}

export function makeIndex(catalog,extraKeys=()=>[]) {
  const byId = new Map(), postings = new Map(), names = new Map()
  for (const w of catalog) {
    byId.set(w.id,w)
    for (const tag of tags(w)) {
      if (!postings.has(tag)) postings.set(tag,new Set())
      postings.get(tag).add(w)
    }
    names.set(w,[...new Set([w.title,w.original,...w.aliases,...tags(w),...extraKeys(w)].map(normalize))])
  }

  function find(text) {
    const q = normalize(text)
    if (!q) return text.trim() ? [] : catalog
    const words = text.trim().split(/\s+/).map(normalize).filter(Boolean)
    const matches = []
    for (const [work,keys] of names) {
      const rank = keys[0]===q ? 5 : keys.includes(q) ? 4 : keys.some(k=>k.startsWith(q)) ? 3 :
        keys.some(k=>k.includes(q)) ? 2 :
        words.length>1 && words.every(term=>keys.some(k=>k.includes(term))) ? 1 : 0
      if (rank) matches.push({work,rank})
    }
    return matches.sort((a,b)=>b.rank-a.rank).map(m=>m.work)
  }

  function related(seed,{media='',focus='',exclude=new Set()}={}) {
    const candidates = new Set()
    for (const tag of (focus ? [focus] : tags(seed))) {
      for (const w of postings.get(tag) || []) candidates.add(w)
    }
    const results = []
    for (const w of candidates) {
      if (w.id===seed.id || exclude.has(w.id) || (media && !w.media.includes(media))) continue
      const match = compare(seed,w)
      // Avoid accidental links from a single generic label. An explicit choice opts in.
      if (match.shared.length>=2 || (focus && match.shared.includes(focus))) results.push(match)
    }
    return results.sort((a,b) => b.score-a.score || b.shared.length-a.shared.length ||
      a.work.id.localeCompare(b.work.id,'en'))
  }
  return {byId,find,related}
}

