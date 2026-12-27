import {translations} from './locale.js'
import {adjustScore} from './feedback.js?v=68'
import {catalog} from './catalog.js?v=68'
import {graph} from './network.js?v=68'
import {makeIndex,compare,normalize,tags} from './engine.js?v=68'
import {providers,refsFor} from './references.js?v=68'

export {catalog,graph}
export const index=makeIndex(catalog,w=>{
  const extra=[]
  for(const k of w.media)extra.push(...translations(k))
  if(w.year)extra.push(String(w.year),...translations(w.format))
  for(const p of refsFor(w))extra.push(...translations(p.label),...p.aliases)
  return extra
},translations)
const labels=new Map()
for(const tag of index.labels)for(const name of translations(tag))labels.set(normalize(name),tag)
labels.set('sciencefiction','科幻')
export const exactTag=text=>labels.get(normalize(text))||''
// A complete translated name takes precedence (e.g. "Science Fiction").
// Use "+" for an explicit intersection of multi-word labels.
export function exactTags(text){
  const plus=/[+＋]/.test(text)
  const single=plus?'':exactTag(text)
  if(single)return [single]
  const keys=text.trim().split(plus?/[+＋]/:/\s+/).map(exactTag)
  return keys.length>1&&keys.every(Boolean)?[...new Set(keys)]:[]
}
export function search(text,{source='',kind='',exclude=null,tag=''}={}){
  const provider=providers.find(p=>p.key===source)
  let rows=tag?index.tagged(tag):index.find(text)
  if(!tag){
    const input=text.normalize('NFKC')
    const alias=input.replace(/\bscience[\s-]*fiction\b/gi,'Sci-fi')
    if(alias!==input)rows=[...new Set([...rows,...index.find(alias)])]
  }
  if(!exclude&&!kind&&!source&&rows!==catalog)return rows
  return rows.filter(w=>w!==exclude&&(!kind||w.media.includes(kind))&&
    (!source||(provider&&refsFor(w).includes(provider))))
}
export const nodes=new Map(graph.nodes.map((n,i)=>[n.id,{...n,i}]))
export const info=w=>nodes.get(w.id)
export const groupName=i=>graph.communities[i].labels.slice(0,2).join('・')
export const bridges=[...catalog].sort((a,b)=>info(b).central-info(a).central)
const maxCentral=info(bridges[0]).central
function cosine(a,b){
  let sum=0
  for(let i=0;i<a.length;i++)sum+=a[i]*b[i]
  return Math.min(1,Math.max(0,sum))
}
export const harmonic=(x,y)=>x+y?2*x*y/(x+y):0

export function evidence(a,b,lens,left=info(a),right=info(b)){
  return measure(a,b,lens,compare(a,b),cosine(left.vec,right.vec))
}
function measure(a,b,lens,{score,shared,mood},meaning){
  const total=lens==='mood' ? .25*score+.65*mood+.10*meaning :
    lens==='semantic' ? .25*score+.75*meaning : .75*score+.25*meaning
  // Short descriptors yield many ties. Discount them, then give nearby
  // releases a small tie-breaking bonus only when both years are known.
  const calibrated=a.year&&b.year ? .68*total+.04*total/(1+Math.abs(a.year-b.year)) :
    a.year||b.year ? .72*total : total
  return {work:b,score,shared,meaning,mood,total:calibrated}
}

// Pair mode must match BOTH seeds. Never pad sparse results with unrelated titles.
export function discover(a,{second=null,media='',focus='',lens='balanced',omit=new Set(),personal=null,signal=null}={}){
  const result=[], left=info(a), right=second&&info(second)
  // Unfocused semantic search may qualify with no shared labels.
  const semantic=lens==='semantic'&&!second&&!focus
  const fast=!focus&&index.overlaps(a,second)
  const pool=fast||semantic?catalog:index.candidates(a,second,focus)
  for(let i=0;i<pool.length;i++){
    const mask=fast?fast.bits[i]:0
    // Clear one set bit. Zero remaining means fewer than two shared tags.
    if(fast&&second&&(!(mask&fast.mask)||!(mask&fast.second.mask)))continue
    const weak=fast&&!second&&!(mask&(mask-1))
    if(weak&&!semantic)continue
    const w=pool[i]
    if(w===a||w===second||(omit.size&&omit.has(w.id))||(media&&!w.media.includes(media)))continue
    const node=fast?graph.nodes[i]:info(w), row=fast?i:node.i
    if(lens==='bridge'&&(node.group===left.group||!node.central))continue
    if(lens==='mood'&&!a.mood.some(t=>w.mood.includes(t))&&
       (!second||!second.mood.some(t=>w.mood.includes(t))))continue
    const meaning=cosine(left.vec,node.vec)
    if(weak&&meaning<.30)continue
    const match=fast?fast.match(i):compare(a,w)
    if(!fast&&semantic&&meaning<.30&&match.shared.length<2)continue
    const first=measure(a,w,lens,match,meaning)
    if(focus&&!first.shared.includes(focus))continue
    const other=second?measure(second,w,lens,fast?fast.second.match(i):compare(second,w),
      cosine(right.vec,node.vec)):null
    if(other && (!first.shared.length||!other.shared.length))continue
    let score=other?harmonic(first.total,other.total):first.total
    if(lens==='bridge'){
      score=.62*score+.38*node.central/maxCentral
    }
    if(signal)score=adjustScore(score,signal[row],personal?.[row])
    // The UI reads shared tags without mutation. Only pairs need a new union.
    const shared=other?[...first.shared]:first.shared
    if(other)for(const tag of other.shared)if(!shared.includes(tag))shared.push(tag)
    result.push({work:w,score,first,other,shared})
  }
  // IDs contain only ASCII lowercase letters, digits and hyphens.
  return result.sort((x,y)=>y.score-x.score||(x.work.id<y.work.id?-1:x.work.id>y.work.id?1:0))
}
export function route(a,b){
  const start=info(a).i, end=info(b).i
  if(start===end)return [catalog[start]]
  // Each vertex enters the queue once. Stop on first discovery of the
  // destination to preserve the original breadth-first tie order.
  const queue=new Uint32Array(catalog.length), pred=new Int32Array(catalog.length).fill(-1)
  queue[0]=start
  pred[start]=start
  let tail=1
  for(let head=0;head<tail;head++){
    const current=queue[head]
    for(const [j] of graph.nodes[current].neighbors){
      if(pred[j]!==-1)continue
      pred[j]=current
      if(j===end){
        const path=[catalog[end]]
        for(let i=end;i!==start;i=pred[i])path.push(catalog[pred[i]])
        return path.reverse()
      }
      queue[tail++]=j
    }
  }
  return []
}

// Optional picks are a separate view over the current ranking. Never rescore
// or promote a result. Require shared evidence and a new story element.
export function differentThemes(results,seed,second){
  const picks=[]
  if(results.length<=6)return picks
  const known=new Set([...seed.story,...(second?.story||[])])
  for(let i=0;i<6;i++)for(const tag of results[i].work.story)known.add(tag)
  for(let i=6;i<results.length&&picks.length<3;i++){
    const match=results[i]
    if(results[5].score-match.score>.15+1e-12)break
    if(!match.shared.length)continue
    const extra=match.work.story.find(tag=>!known.has(tag))
    if(!extra)continue
    picks.push({match,extra,rank:i+1})
    for(const tag of match.work.story)known.add(tag)
  }
  return picks
}

// Only the explicit public controls go into a shared view. The URL fragment
// holds the series and optional filters. Ordinary title links remain unchanged.
export function viewLink(location,seed,second,lang,lens,focus){
  const url=new URL(location.href)
  url.search=''
  url.searchParams.set('lang',lang)
  const params=new URLSearchParams({lens})
  if(focus)params.set('tag',focus)
  url.hash=seed.id+(second?'+'+second.id:'')+'?'+params
  return url.href
}
export function parseView(hash,lenses){
  const [pair,config]=hash.slice(1,512).split('?')
  const [a,b]=pair.split('+')
  const first=index.byId.get(a),second=first&&b!==a?index.byId.get(b):null
  if(!first||!config)return {first:first||catalog[0],second:second||null}
  const params=new URLSearchParams(config)
  const lens=params.get('lens'),focus=params.get('tag')
  return {first,second:second||null,lens:Object.hasOwn(lenses,lens)?lens:'balanced',
    focus:tags(first).includes(focus)?focus:''}
}
