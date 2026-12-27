import {translations} from './locale.js'
import {adjustScore} from './feedback.js?v=66'
import {catalog} from './catalog.js?v=66'
import {graph} from './network.js?v=66'
import {makeIndex,compare,normalize,tags} from './engine.js?v=66'
import {providers,refsFor} from './references.js?v=66'

export {catalog,graph}
export const index=makeIndex(catalog,w=>[...[...w.media,...tags(w)].flatMap(translations),...(w.year?[String(w.year),...translations(w.format)]:[]),...refsFor(w).flatMap(p=>[...translations(p.label),...p.aliases])])
const labels=new Map()
for(const tag of index.labels)for(const name of translations(tag))labels.set(normalize(name),tag)
labels.set('sciencefiction','科幻')
export const exactTag=text=>labels.get(normalize(text))||''
export function search(text,{source='',kind='',exclude=null,tag=''}={}){
  const provider=providers.find(p=>p.key===source)
  let rows=tag?index.tagged(tag):index.find(text)
  if(!tag){
    const input=text.normalize('NFKC')
    const alias=input.replace(/\bscience[\s-]*fiction\b/gi,'Sci-fi')
    if(alias!==input)rows=[...new Set([...rows,...index.find(alias)])]
  }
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
  const {score,shared,mood}=compare(a,b)
  const meaning=cosine(left.vec,right.vec)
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
  const pool=lens==='semantic'&&!second&&!focus?catalog:index.candidates(a,second,focus)
  for(const w of pool){
    if(w===a||w===second||(omit.size&&omit.has(w.id))||(media&&!w.media.includes(media)))continue
    const node=info(w)
    const first=evidence(a,w,lens,left,node)
    if(focus&&!first.shared.includes(focus))continue
    const other=second?evidence(second,w,lens,right,node):null
    if(other && (!first.shared.length||!other.shared.length))continue
    if(!other&&!focus&&first.shared.length<2 && !(lens==='semantic'&&first.meaning>=.30))continue
    if(lens==='mood'&&!first.mood&&(!other||!other.mood))continue
    let score=other?harmonic(first.total,other.total):first.total
    if(lens==='bridge'){
      if(node.group===left.group||!node.central)continue
      score=.62*score+.38*node.central/maxCentral
    }
    if(signal)score=adjustScore(score,signal[node.i],personal?.[node.i])
    // The UI reads shared tags without mutation. Only pairs need a new union.
    const shared=other?[...new Set([...first.shared,...other.shared])]:first.shared
    result.push({work:w,score,first,other,shared})
  }
  // IDs contain only ASCII lowercase letters, digits and hyphens.
  return result.sort((x,y)=>y.score-x.score||(x.work.id<y.work.id?-1:x.work.id>y.work.id?1:0))
}
export function route(a,b){
  const start=info(a).i, end=info(b).i, queue=[start],pred=new Map([[start,-1]])
  for(let i=0;i<queue.length&&!pred.has(end);i++)
    for(const [j] of graph.nodes[queue[i]].neighbors)
      if(!pred.has(j)){pred.set(j,queue[i]);queue.push(j)}
  const path=[]
  if(pred.has(end)) for(let at=end;at!==-1;at=pred.get(at))path.unshift(catalog[at])
  return path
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
