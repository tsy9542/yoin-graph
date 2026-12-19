// Reproduce counts offline. The same series can occur in several catalogs.
// These counts describe our saved references, never live licensing status.
import {catalog} from '../docs/catalog.js'
import {graph} from '../docs/network.js'
import {official,validOfficial} from '../docs/sources.js'
import {providers,refsFor,reviewed} from '../docs/references.js'
import {index} from '../docs/discover.js'

const sources=catalog.map(refsFor)
const missing=catalog.filter((w,i)=>!sources[i].length&&!validOfficial(official.get(w.id)))
const count=name=>catalog.filter(w=>w.media.includes(name)).length
console.log(JSON.stringify({
  reviewed,series:catalog.length,anime:count('動畫'),manga:count('漫畫'),
  both:catalog.filter(w=>w.media.length===2).length,
  graph:{edges:graph.edges,communities:graph.communities.length,modularity:graph.modularity},
  withReference:catalog.length-missing.length,additionalLinks:official.size,
  filterable:sources.filter(list=>list.length).length,
  streaming:sources.filter(list=>list.some(p=>p.role==='串流平台')).length,
  sourcePairs:sources.reduce((n,list)=>n+list.length,0),
  bySource:Object.fromEntries(providers.map(p=>[p.label,sources.filter(list=>list.includes(p)).length])),
  missing:missing.map(w=>w.id),
  unsearchable:catalog.filter(w=>index.find(w.title)[0]!==w).map(w=>w.id)
},null,2))
