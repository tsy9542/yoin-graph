// One fixed-size index per catalog version. No requests or pairs of all titles.
export const fields = ['genre','story','mood']
export const tags = w => w.genre.concat(w.story,w.mood)
export function normalize(text){
  let key=text.normalize('NFKC').toLowerCase()
  if(/^[一-鿿0-9ァ-ヺーa-z]+$/.test(key))return key
  if(/[ぁ-ゖ]/.test(key))key=key.replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96))
  if(/(?![a-z])\p{Script=Latin}/u.test(key))
    key=key.replace(/\p{Script=Latin}/gu,c=>c.normalize('NFD').replace(/\p{M}/gu,''))
  return key.replace(/[\p{P}\p{Z}\p{S}\s]/gu,'')
}
export const scoreLabel = score => Math.round(100 * score)

// Visit each field once. Keep the shared tags in display order and reuse
// the mood count for the mood lens without changing score rounding.
function collect(left,right,shared){
  const start=shared.length
  for(const tag of left)if(right.includes(tag))shared.push(tag)
  return shared.length-start
}
export function compare(a,b) {
  const shared=[]
  const genre=collect(a.genre,b.genre,shared)
  const story=collect(a.story,b.story,shared)
  const mood=collect(a.mood,b.mood,shared)
  return scoreMatch(a,b,shared,genre,story,mood)
}
function scoreMatch(a,b,shared,genre,story,mood){
  const moodNorm=Math.sqrt(a.mood.length*b.mood.length)||1
  const score=.28*genre/(Math.sqrt(a.genre.length*b.genre.length)||1)
    +.38*story/(Math.sqrt(a.story.length*b.story.length)||1)
    +.34*mood/moodNorm
  return {work:b,score:Math.min(1,score),shared,mood:mood/moodNorm}
}

export function makeIndex(catalog,extraKeys=()=>[],translate=k=>[k]) {
  const byId=new Map(), postings=new Map(), titles=[]
  const keys=[], owners=[], common=new Map()
  const Row=catalog.length<=65536?Uint16Array:Uint32Array
  // Names are almost all unique. Index them directly and share the short
  // posting lists for translations, providers, media, years and formats.
  function add(text,rows){
    const key=normalize(text)
    keys.push(key)
    owners.push(rows)
    return key
  }
  catalog.forEach((w,i)=>{
    byId.set(w.id,w)
    titles.push(add(w.title,i))
    if(w.original!==w.title)add(w.original,i)
    for(const name of w.aliases)if(name!==w.title&&name!==w.original)add(name,i)
    for(const tag of tags(w)){
      if(!postings.has(tag))postings.set(tag,[])
      postings.get(tag).push(i)
    }
    for(const word of extraKeys(w)){
      if(!common.has(word))common.set(word,[])
      common.get(word).push(i)
    }
  })
  for(const [tag,ids] of postings){
    const rows=new Row(ids)
    postings.set(tag,rows)
    for(const spelling of new Set(translate(tag)))add(spelling,rows)
  }
  for(const [key,ids] of common)add(key,new Row(ids))
  common.clear()

  function tagged(tag){
    if(!Array.isArray(tag))return Array.from(postings.get(tag)||[],i=>catalog[i])
    if(!tag.length)return []
    if(tag.length===1)return tagged(tag[0])
    const lists=tag.map(k=>postings.get(k))
    if(lists.some(list=>!list))return []
    lists.sort((a,b)=>a.length-b.length)
    const matches=[]
    for(const i of lists[0]){
      const work=catalog[i]
      if(tag.every(k=>fields.some(field=>work[field].includes(k))))matches.push(work)
    }
    return matches
  }

  function find(text){
    const q=normalize(text)
    if(!q)return text.trim()?[]:catalog
    const terms=text.trim().split(/\s+/)
    const words=terms.length>1?terms.map(normalize).filter(Boolean):[]
    const buckets=[[],[],[],[],[]], rank=new Uint8Array(catalog.length).fill(5)
    // Count each word at most once per series, even for duplicate aliases.
    const hits=words.length>1?new Uint32Array(catalog.length):null
    const unique=hits?[...new Set(words)]:[]
    for(let j=0;j<keys.length;j++){
      const k=keys[j], at=k.indexOf(q)
      if(at<0)continue
      const score=at>0?3:k===q?1:2, ids=owners[j]
      if(typeof ids==='number')rank[ids]=Math.min(rank[ids],score)
      else for(const i of ids)rank[i]=Math.min(rank[i],score)
    }
    for(let w=0;w<unique.length;w++){
      let any=false
      for(let j=0;j<keys.length;j++){
        if(!keys[j].includes(unique[w]))continue
        any=true
        const ids=owners[j]
        if(typeof ids==='number'){
          if(hits[ids]===w)hits[ids]++
        }else for(const i of ids)if(hits[i]===w)hits[i]++
      }
      if(!any)break
    }
    for(let i=0;i<catalog.length;i++){
      const best=rank[i]
      if(best<5)buckets[best===1&&titles[i]===q?0:best].push(catalog[i])
      else if(hits&&hits[i]===unique.length)buckets[4].push(catalog[i])
    }
    return buckets.flat()
  }

  // Record which seed labels matched while visiting the posting lists.
  // This is one temporary word per series, never a matrix of title pairs.
  // A pair shares the same word. The left seed uses the low bits, the
  // right seed the high bits. A label common to both sets both bits.
  function overlaps(seed,other=null){
    const left=tags(seed), right=other?tags(other):[]
    if(left.length+right.length>32)return null
    const bits=new Uint32Array(catalog.length)
    const first=record(seed,left,bits,0)
    const second=other?record(other,right,bits,left.length):null
    return {bits,match:first.match,mask:first.mask,second}
  }
  function record(seed,labels,bits,offset){
    const range=(2**labels.length-1)<<offset
    for(let k=0;k<labels.length;k++){
      const mask=1<<(k+offset)
      for(const i of postings.get(labels[k])||[])bits[i]|=mask
    }
    const genreEnd=seed.genre.length,storyEnd=genreEnd+seed.story.length
    function describe(bits){
      const shared=[]
      let genre=0,story=0,mood=0
      // Remove the lowest set bit first, preserving seed display order.
      for(let mask=bits;mask;mask&=mask-1){
        const k=31-Math.clz32(mask&-mask)
        shared.push(labels[k])
        if(k<genreEnd)genre++
        else if(k<storyEnd)story++
        else mood++
      }
      return {shared:cache?Object.freeze(shared):shared,genre,story,mood}
    }
    // Repeated overlaps have identical field counts and ordered labels for
    // one seed. Bound the scratch table to 256 entries, discard after each query.
    const cache=labels.length<=8?[]:null
    function match(i){
      const mask=(bits[i]&range)>>>offset
      const hit=cache?(cache[mask]??=describe(mask)):describe(mask)
      return scoreMatch(seed,catalog[i],hit.shared,hit.genre,hit.story,hit.mood)
    }
    return {mask:range,match}
  }

  function counts(seed,focus){
    const hits=new Uint8Array(catalog.length)
    for(const t of (focus?[focus]:tags(seed))){
      for(const i of postings.get(t)||[])hits[i]++
    }
    return hits
  }

  // One count per catalog row. A pair needs a match on each side.
  function candidates(seed,second,focus){
    if(focus&&!tags(seed).includes(focus))return []
    if(focus&&!second)return tagged(focus)
    const hits=counts(seed,focus)
    const rows=[]
    if(second){
      for(const t of tags(second))for(const i of postings.get(t)||[]){
        if(hits[i]){rows.push(catalog[i]);hits[i]=0}
      }
    }else{
      for(let i=0;i<hits.length;i++)if(hits[i]>=2)rows.push(catalog[i])
    }
    return rows
  }

  function related(seed,{media='',focus='',exclude=new Set()}={}){
    const results = []
    for (const w of candidates(seed,null,focus)) {
      if (w.id===seed.id || exclude.has(w.id) || (media && !w.media.includes(media))) continue
      const match = compare(seed,w)
      // Avoid accidental links from a single generic label. An explicit choice opts in.
      if (match.shared.length>=2 || (focus && match.shared.includes(focus))) results.push(match)
    }
    return results.sort((a,b) => b.score-a.score || b.shared.length-a.shared.length ||
      a.work.id.localeCompare(b.work.id,'en'))
  }
  return {byId,find,related,candidates,overlaps,tagged,labels:[...postings.keys()]}
}

