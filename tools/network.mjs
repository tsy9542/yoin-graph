// Offline pipeline. No hosted models, external APIs or viewer data.
import {writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {catalog} from '../docs/catalog.js'
import {compare,tags} from '../docs/engine.js'
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const unit=x=>{const n=Math.hypot(...x)||1;return x.map(v=>v/n)}
const matrix=n=>Array.from({length:n},()=>new Float64Array(n))

// TF-IDF over title-independent descriptors. Use character pairs to avoid a
// language-specific tokenizer. Only features in >=2 works affect the latent space.
export function embed(works,dimensions=20) {
  const df=new Map()
  const docs=works.map(w=>{
    const words=new Map(tags(w).map(t=>['#'+t,2]))
    for(const run of (w.year?"":w.note).match(/[\p{Script=Han}]+/gu)||[]){
      for(let i=1;i<run.length;i++){
        const k=run.slice(i-1,i+1)
        words.set(k,1+(words.get(k)||0))
      }
    }
    for(const k of words.keys())df.set(k,1+(df.get(k)||0))
    return words
  })
  const vocab=[...df.keys()].filter(k=>df.get(k)>1)
  // Keep sparse rows. Evaluate X(Xᵀv) without forming the dense Gram matrix.
  const columns=new Map(vocab.map((k,i)=>[k,i]))
  const X=docs.map((t,i)=>{
    const entries=[...t].filter(([k])=>columns.has(k))
    const row=unit(entries.map(([k,n])=>n*(1+Math.log((1+works.length)/(1+df.get(k))))))
    // Repeated templates have less influence on the fitted directions.
    const weight=works[i].year ? .25 : 1
    return {cols:entries.map(([k])=>columns.get(k)),values:row.map(x=>weight*x)}
  })
  const tmp=new Float64Array(vocab.length)
  function project(v){
    tmp.fill(0)
    for(let i=0;i<X.length;i++){
      const {cols,values}=X[i]
      for(let j=0;j<cols.length;j++)tmp[cols[j]]+=values[j]*v[i]
    }
    return X.map(({cols,values})=>{
      let sum=0
      for(let j=0;j<cols.length;j++)sum+=values[j]*tmp[cols[j]]
      return sum
    })
  }
  const basis=[], coords=works.map(()=>[])
  for(let k=0;k<Math.min(works.length,dimensions);k++){
    let v=unit(X.map((_,i)=>Math.sin((i+1)*(k+1)*1.23)+.07))
    for(let it=0;it<90;it++){
      let z=project(v)
      for(const b of basis){
        const overlap=dot(z,b)
        z=z.map((a,i)=>a-overlap*b[i])
      }
      const next=unit(z), converged=Math.abs(dot(next,v))>1-1e-10
      v=next
      if(converged) break
    }
    const lambda=dot(v,project(v))
    if(lambda<=1e-9)break
    basis.push(v)
    v.forEach((x,i)=>coords[i].push(x*Math.sqrt(lambda)))
  }
  return coords.map(v=>unit(v).map(x=>Number(x.toFixed(6))))
}

// Undirected weighted modularity. Loops on quotient graphs count twice.
export function modularity(A,labels){
  const degree=A.map(r=>r.reduce((s,x)=>s+x,0))
  const total=degree.reduce((s,x)=>s+x,0)
  if(!total)return 0
  let q=0
  for(let i=0;i<A.length;i++)for(let j=0;j<A.length;j++)
    if(labels[i]===labels[j])q+=A[i][j]-degree[i]*degree[j]/total
  return q/total
}
export function louvain(A) {
  let groups=A.map((_,i)=>i)
  for(;;){
    const c=A.map((_,i)=>i), d=A.map(r=>r.reduce((s,x)=>s+x,0))
    const total=d.reduce((s,x)=>s+x,0), volume=d.slice()
    if(!total)return groups
    const adjacent=A.map(row=>{
      const a=[]
      row.forEach((w,j)=>{if(w>0)a.push([j,w])})
      return a
    })
    for(;;){
      let changes=0
      for(let i=0;i<A.length;i++){
        const weights=new Map([[c[i],0]])
        for(const [j,w] of adjacent[i])if(i!==j)weights.set(c[j],(weights.get(c[j])||0)+w)
        volume[c[i]]-=d[i]
        const gain=k=>weights.get(k)-d[i]*volume[k]/total
        let best=c[i]
        for(const k of weights.keys())if(gain(k)>gain(best)+1e-12)best=k
        if(best!==c[i])changes++
        c[i]=best;volume[best]+=d[i]
      }
      if(!changes)break
    }
    const ids=[...new Set(c)]
    if(ids.length===A.length)return groups
    const map=c.map(x=>ids.indexOf(x)), next=matrix(ids.length)
    adjacent.forEach((r,i)=>r.forEach(([j,w])=>next[map[i]][map[j]]+=w))
    groups=groups.map(x=>map[x])
    A=next
  }
}

// Brandes' unweighted shortest paths on the fixed topology. Each source
// accumulates dependencies over ALL tied shortest paths before normalization.
export function betweenness(adjacency) {
  const n=adjacency.length, central=Array(n).fill(0)
  if(n<3)return central
  for(let s=0;s<n;s++){
    const pred=adjacency.map(()=>[]), dist=Array(n).fill(-1)
    const paths=Array(n).fill(0), dep=Array(n).fill(0), queue=[s]
    paths[s]=1;dist[s]=0
    for(let h=0;h<queue.length;h++){
      const v=queue[h]
      for(const w of adjacency[v]){
        if(dist[w]<0){dist[w]=dist[v]+1;queue.push(w)}
        if(dist[w]===dist[v]+1){paths[w]+=paths[v];pred[w].push(v)}
      }
    }
    for(const w of queue.reverse()){
      for(const v of pred[w])dep[v]+=paths[v]/paths[w]*(1+dep[w])
      if(w!==s)central[w]+=dep[w]
    }
  }
  return central.map(x=>x/((n-1)*(n-2)))
}
export function build(works) {
  const A=matrix(works.length)
  // Preserve curated neighborhoods. New entries connect to two reviewed
  // anchors and three peers from the same theme. Year only breaks ties.
  const core=[], peers=new Map(), totals=new Map()
  works.forEach((w,i)=>{
    if(!w.year)core.push(i)
    else{
      if(!peers.has(w.topic))peers.set(w.topic,[])
      peers.get(w.topic).push(i)
    }
    for(const tag of tags(w))totals.set(tag,(totals.get(tag)||0)+1)
  })
  works.forEach((w,i)=>{
    function link(pool,limit){
      const candidates=[]
      for(const j of pool){
        if(i===j)continue
        const {score,shared}=compare(w,works[j])
        if(shared.length>=2)candidates.push({j,score,delta:Math.abs((w.year||0)-(works[j].year||0))})
      }
      candidates.sort((a,b)=>b.score-a.score||a.delta-b.delta||a.j-b.j).slice(0,limit)
        .forEach(({j,score})=>{A[i][j]=A[j][i]=+score.toFixed(6)})
    }
    link(core,w.year?2:5)
    if(w.year)link(peers.get(w.topic),3)
  })
  const adj=A.map(row=>{
    const a=[]
    row.forEach((w,i)=>{if(w)a.push(i)})
    return a
  })
  const groups=louvain(A), central=betweenness(adj), vectors=embed(works)
  const communities=[...new Set(groups)].map(g=>{
    const ids=groups.flatMap((x,i)=>x===g?[i]:[])
    const counts=new Map()
    for(const i of ids)for(const t of tags(works[i]))counts.set(t,(counts.get(t)||0)+1)
    const labels=[...counts].map(([t,n])=>[t,n*Math.log((works.length+1)/(totals.get(t)+1))])
      .sort((a,b)=>b[1]-a[1]).slice(0,4).map(([t])=>t)
    return {labels,size:ids.length}
  })
  const nodes=works.map((w,i)=>({id:w.id,group:groups[i],central:+central[i].toFixed(7),
    neighbors:adj[i].map(j=>[j,A[i][j]]),vec:vectors[i]}))
  return {modularity:+modularity(A,groups).toFixed(6),edges:adj.flat().length/2,communities,nodes}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const graph=build(catalog)
  // Deduplicate vectors for equal descriptors. Export aligned, bounded modules.
  // Lower rows use flat (neighbor, weight index) pairs. Put frequent weights first.
  const counts=new Map()
  for(const node of graph.nodes)for(const [,w] of node.neighbors)counts.set(w,(counts.get(w)||0)+1)
  const weights=[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a))
  const weightId=new Map(weights.map((w,i)=>[w,i]))
  const ids=new Map(), vectors=[]
  const rows=graph.nodes.map(({id,group,central,neighbors,vec},i)=>{
    const key=vec.join(',')
    if(!ids.has(key)){ids.set(key,vectors.length);vectors.push(vec.map(x=>Math.round(x*1e6)))}
    // Store each edge at its higher endpoint. Restoring rows in order puts
    // every reverse edge after the lower neighbors, preserving path tie breaks.
    const lower=[]
    for(const [j,w] of neighbors)if(j<i)lower.push(j,weightId.get(w))
    const uid=/^bgm-[1-9]\d*$/.test(id)?Number(id.slice(4)):id
    if(typeof uid==='number'&&!Number.isSafeInteger(uid))throw new Error('Invalid series ID')
    return [uid,group,Math.round(central*1e7),lower,ids.get(key)]
  })
  // The published coordinates already have six decimals. Store exactly three
  // bytes per signed value, grouped by significance so the high bytes compress.
  const width=vectors[0].length, count=width*vectors.length, data=Buffer.alloc(3*count)
  let offset=0
  for(const v of vectors){
    if(v.length!==width)throw new Error('Inconsistent vector size')
    for(const n of v){
      if(!Number.isSafeInteger(n)||Math.abs(n)>1e6)throw new Error('Invalid coordinate')
      data[offset]=n>>16
      data[offset+count]=n>>8
      data[offset+2*count]=n
      offset++
    }
  }
  const {nodes,...summary}=graph
  const preamble='// Generated by tools/network.mjs\n'
  const write=(name,s)=>writeFile(new URL('../docs/'+name+'.js',import.meta.url),preamble+s+'\n')
  const parts=[]
  for(let i=0;i<rows.length;i+=850){
    const name='graph'+String.fromCharCode(97+parts.length)
    parts.push(name)
    await write(name,'export const '+name+'='+JSON.stringify(JSON.stringify(rows.slice(i,i+850))))
  }
  await write('network',[
    ...parts.map(name=>"import {"+name+"} from './"+name+".js?v=66'"),
    // The graph already rounds vectors to six decimals and centrality to seven.
    'const weights='+JSON.stringify(weights),
    `// Three byte planes, most significant first. Sign-extend the high byte.
function decode(text,width){
  const bytes=atob(text), count=bytes.length/3, vectors=[]
  if(!width||count%width)throw new Error('Invalid vector length')
  for(let i=0;i<count;){
    const row=[]
    for(let k=0;k<width;k++,i++){
      const high=bytes.charCodeAt(i)<<24>>8
      const n=high | (bytes.charCodeAt(i+count)<<8) | bytes.charCodeAt(i+2*count)
      row.push(n/1e6)
    }
    vectors.push(row)
  }
  return vectors
}
function unpack(parts,vectors){
  const nodes=[]
  for(const text of parts){
    const rows=JSON.parse(text)
    for(let r=0;r<rows.length;r++){
      const row=rows[r], uid=row[0], lower=row[3], neighbors=[], i=nodes.length
      const id=typeof uid==='number'?'bgm-'+uid:uid
      for(let p=0;p<lower.length;p+=2){
        const j=lower[p], w=weights[lower[p+1]]
        neighbors.push([j,w])
        nodes[j].neighbors.push([i,w])
      }
      nodes.push({id,group:row[1],central:row[2]/1e7,neighbors,vec:vectors[row[4]]})
    }
  }
  return nodes
}`,
    'export const graph='+JSON.stringify(summary),
    'graph.nodes=unpack(['+parts.join(',')+'],decode("'+data.toString('base64')+'",'+width+'))'
  ].join('\n'))
  console.log(graph.edges,graph.modularity,graph.communities)
}
