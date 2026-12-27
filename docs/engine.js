// One fixed-size index per catalog version. No requests or pairs of all titles.
export const fields = ['genre','story','mood']
export const tags = w => fields.flatMap(f => w[f])
export const normalize = text => text.normalize('NFKC').toLowerCase()
  .replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96))
  .replace(/\p{Script=Latin}/gu,c=>c.normalize('NFD').replace(/\p{M}/gu,''))
  .replace(/[\p{P}\p{Z}\p{S}\s]/gu, '')
export const scoreLabel = score => Math.round(100 * score)

const weights = [0.28,0.38,0.34]
export function compare(a,b) {
  // Keep field and tag order while avoiding a temporary array per field.
  const shared = []
  let score = 0
  for (let i=0;i<fields.length;i++) {
    const left=a[fields[i]], right=b[fields[i]], start=shared.length
    for (const tag of left) if (right.includes(tag)) shared.push(tag)
    const norm = Math.sqrt(left.length * right.length)
    if (norm) score += weights[i] * (shared.length-start) / norm
  }
  return {work:b,score:Math.min(1,score),shared}
}

export function makeIndex(catalog,extraKeys=()=>[]) {
  const byId=new Map(), postings=new Map(), names=[], keys=[], cache=new Map()
  // Rank each distinct spelling once, even when thousands of rows share it.
  const keyId=k=>{
    if(!cache.has(k))cache.set(k,keys.push(normalize(k))-1)
    return cache.get(k)
  }
  catalog.forEach((w,i)=>{
    byId.set(w.id,w)
    const labels=tags(w)
    for(const tag of labels){
      if(!postings.has(tag))postings.set(tag,[])
      postings.get(tag).push(i)
    }
    names.push([...new Set([w.title,w.original,...w.aliases,...labels,...extraKeys(w)].map(keyId))])
  })
  cache.clear()
  const Row=catalog.length<=65536?Uint16Array:Uint32Array
  for(const [tag,ids] of postings)postings.set(tag,new Row(ids))
  const tagged=tag=>Array.from(postings.get(tag)||[],i=>catalog[i])

  function find(text){
    const q=normalize(text)
    if(!q)return text.trim()?[]:catalog
    const words=text.trim().split(/\s+/).map(normalize).filter(Boolean)
    const buckets=[[],[],[],[],[]], rank=new Uint8Array(keys.length)
    for(let j=0;j<keys.length;j++){
      const k=keys[j], at=k.indexOf(q)
      rank[j]=at<0?5:at>0?3:k===q?1:2
    }
    for(let i=0;i<names.length;i++){
      const row=names[i]
      let best=rank[row[0]]===1?0:5
      for(let j=0;best>1&&j<row.length;j++)best=Math.min(best,rank[row[j]])
      if(best===5&&words.length>1&&words.every(t=>row.some(id=>keys[id].includes(t))))best=4
      if(best<5)buckets[best].push(catalog[i])
    }
    return buckets.flat()
  }

  // One count per catalog row. A pair needs a match on each side.
  function candidates(seed,second,focus){
    if(focus&&!tags(seed).includes(focus))return []
    if(focus&&!second)return tagged(focus)
    const hits=new Uint8Array(catalog.length)
    for(const t of (focus?[focus]:tags(seed))){
      for(const i of postings.get(t)||[])hits[i]++
    }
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
  return {byId,find,related,candidates,tagged,labels:[...postings.keys()]}
}

