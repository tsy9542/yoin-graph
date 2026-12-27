import {translations} from './locale.js'
import {adjustScore} from './feedback.js?v=64'
import {catalog} from './catalog.js?v=64'
import {graph} from './network.js?v=64'
import {makeIndex,compare,normalize,tags} from './engine.js?v=64'
import {providers,refsFor} from './references.js?v=64'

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
const cosine=(a,b)=>Math.min(1,Math.max(0,a.reduce((s,x,i)=>s+x*b[i],0)))
export const harmonic=(x,y)=>x+y?2*x*y/(x+y):0

export function evidence(a,b,lens){
  const base=compare(a,b)
  const meaning=cosine(info(a).vec,info(b).vec)
  const mood=a.mood.filter(t=>b.mood.includes(t)).length/Math.sqrt(a.mood.length*b.mood.length)
  const total=lens==='mood' ? .25*base.score+.65*mood+.10*meaning :
    lens==='semantic' ? .25*base.score+.75*meaning : .75*base.score+.25*meaning
  // Short descriptors yield many ties. Discount them, then give nearby
  // releases a small tie-breaking bonus only when both years are known.
  const calibrated=a.year&&b.year ? .68*total+.04*total/(1+Math.abs(a.year-b.year)) :
    a.year||b.year ? .72*total : total
  return {...base,meaning,mood,total:calibrated}
}

// Pair mode must match BOTH seeds. Never pad sparse results with unrelated titles.
export function discover(a,{second=null,media='',focus='',lens='balanced',omit=new Set(),personal=null,signal=null}={}){
  const result=[]
  // Unfocused semantic search may qualify with no shared labels.
  const pool=lens==='semantic'&&!second&&!focus?catalog:index.candidates(a,second,focus)
  for(const w of pool){
    if(w===a||w===second||omit.has(w.id)||(media&&!w.media.includes(media)))continue
    const first=evidence(a,w,lens)
    if(focus&&!first.shared.includes(focus))continue
    const other=second?evidence(second,w,lens):null
    if(other && (!first.shared.length||!other.shared.length))continue
    if(!other&&!focus&&first.shared.length<2 && !(lens==='semantic'&&first.meaning>=.30))continue
    if(lens==='mood'&&!first.mood&&(!other||!other.mood))continue
    let score=other?harmonic(first.total,other.total):first.total
    if(lens==='bridge'){
      if(info(w).group===info(a).group||!info(w).central)continue
      score=.62*score+.38*info(w).central/maxCentral
    }
    if(signal)score=adjustScore(score,signal[info(w).i],personal?.[info(w).i])
    result.push({work:w,score,first,other,shared:[...new Set([...first.shared,...(other?.shared||[])])]})
  }
  return result.sort((x,y)=>y.score-x.score||x.work.id.localeCompare(y.work.id,'en'))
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
