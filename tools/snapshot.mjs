// One-way adapter. Only trusted, versioned modules run in the full build.
import {catalog} from '../docs/catalog.js'
import {graph} from '../docs/network.js'
import {official} from '../docs/sources.js'
import {refsFor} from '../docs/references.js'
import {translated} from '../docs/intro.js'

const works=catalog.map((work,i)=>{
  const node=graph.nodes[i]
  if(!node||node.id!==work.id)throw Error('Graph/catalog drift '+work.id)
  const sources=refsFor(work).map(p=>[p.label,p.links[work.id]])
  if(official.has(work.id))sources.push(['Official',official.get(work.id)])
  return {...work,translated:translated[work.id]||[],sources,
    community:node.group,central:node.central,embedding:node.vec}
})
const edges=graph.nodes.flatMap(({id,neighbors},i)=>
  neighbors.filter(([j])=>j>i).map(([j,weight])=>[...[id,catalog[j].id].sort(),weight]))
if(edges.length!==graph.edges)throw Error('Unexpected number of edges')
process.stdout.write(JSON.stringify({works,edges,communities:graph.communities}))
