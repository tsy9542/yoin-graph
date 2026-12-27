import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compare} from '../docs/engine.js'
import {build,louvain,modularity,betweenness} from '../tools/network.mjs'
import {catalog,graph,index,route,discover,info,bridges,harmonic} from '../docs/discover.js'
import {affinity,adjustScore} from '../docs/feedback.js'
import {learn,normalized} from '../docs/preference.js'
const work=id=>index.byId.get(id)
const first=work('frieren'),second=work('violet')
const close=(actual,expected,epsilon=1e-8)=>assert.ok(Math.abs(actual-expected)<epsilon,actual+' != '+expected)

test('rebuilding the graph reproduces structural and numerical results',()=>{
  const copy=build(catalog)
  const structure=g=>g.nodes.map(({vec,...n})=>n)
  assert.deepEqual(structure(copy),structure(graph))
  assert.deepEqual(copy.communities,graph.communities)
  assert.equal(copy.edges,graph.edges)
  assert.equal(copy.modularity,graph.modularity)
  graph.nodes.forEach(({vec},i)=>{
    assert.equal(vec.length,20)
    close(Math.hypot(...vec),1,0.000003)
    vec.forEach((x,k)=>close(copy.nodes[i].vec[k],x,0.00001))
  })
})
test('every fixed edge has a reverse edge, two shared tags and its declared weight',()=>{
  let count=0
  graph.nodes.forEach(({neighbors,id},i)=>{
    assert.equal(id,catalog[i].id)
    assert.equal(new Set(neighbors.map(e=>e[0])).size,neighbors.length)
    for(const [j,w] of neighbors){
      count++
      assert.notEqual(i,j)
      assert.ok(graph.nodes[j].neighbors.some(([k,x])=>k===i&&x===w))
      const c=compare(catalog[i],catalog[j])
      assert.ok(c.shared.length>=2)
      close(w,c.score,.000001)
    }
  })
  assert.equal(count,graph.edges*2)
})
test('Louvain recovers two dense triangles with a weak bridge',()=>{
  const A=Array.from({length:6},(_,i)=>Array.from({length:6},(_,j)=>
    i===j?0:Math.floor(i/3)===Math.floor(j/3)?1:i+j===5&&Math.abs(i-j)===1?.1:0))
  const groups=louvain(A)
  assert.deepEqual(groups,[0,0,0,1,1,1])
  close(modularity(A,groups),6/6.1-.5)
  assert.deepEqual(louvain([[0,0],[0,0]]),[0,1])
})
test('Brandes normalizes paths, splits ties, and handles disconnected nodes',()=>{
  assert.deepEqual(betweenness([[1],[0,2],[1]]),[0,1,0])
  for(const b of betweenness([[1,2],[0,3],[0,3],[1,2]]))close(b,1/6)
  assert.deepEqual(betweenness([[],[],[]]),[0,0,0])
  assert.ok(bridges.every((w,i)=>!i||info(w).central<=info(bridges[i-1]).central))
})
test('breadth-first routes include endpoints and no shortcut',()=>{
  assert.deepEqual(route(first,first),[first])
  // Independently relax all edges until distances stabilize. Adding a series
  // can change both the top-five neighborhood and the shortest route.
  const dist=catalog.map(w=>w===first?0:Infinity)
  for(let pass=0;pass<catalog.length-1;pass++){
    let changed=false
    graph.nodes.forEach(({neighbors},i)=>{
      for(const [j] of neighbors)if(dist[i]+1<dist[j]){
        dist[j]=dist[i]+1
        changed=true
      }
    })
    if(!changed)break
  }
  for(const b of catalog){
    const path=route(first,b)
    assert.equal(path[0],first)
    assert.equal(path.length-1,dist[info(b).i])
    assert.equal(path.at(-1),b)
    for(let i=1;i<path.length;i++)assert.ok(info(path[i-1]).neighbors.some(([j])=>j===info(path[i]).i))
  }
})
test('two seeds require evidence on each side, and balanced ranking is symmetric',()=>{
  const pair=discover(first,{second})
  assert.deepEqual(pair.slice(0,3).map(m=>m.work.id),['immortal','anohana','maquia'])
  assert.deepEqual(pair.map(m=>m.work.id),discover(second,{second:first}).map(m=>m.work.id))
  for(const m of pair){
    assert.ok(m.first.shared.length&&m.other.shared.length&&![first,second].includes(m.work))
    close(m.score,harmonic(m.first.total,m.other.total))
  }
  assert.equal(harmonic(0,0),0)
})
test('all four lenses respect format, omissions and evidence constraints',()=>{
  for(const seed of catalog)for(const lens of ['balanced','mood','semantic','bridge']){
    const rows=discover(seed,{lens,media:'動畫',omit:new Set([second.id])})
    for(const [i,m] of rows.entries()){
      assert.ok(m.work!==second&&m.work!==seed&&m.work.media.includes('動畫'))
      assert.ok(m.score>=0&&m.score<=1&&(!i||m.score<=rows[i-1].score))
      if(lens==='mood')assert.ok(m.first.mood>0)
      if(lens==='bridge')assert.ok(info(m.work).group!==info(seed).group&&info(m.work).central>0)
      if(lens==='semantic')assert.ok(m.shared.length>=2||m.first.meaning>=.3)
    }
  }
  assert.ok(discover(first,{focus:'告別'}).every(m=>m.shared.includes('告別')))
})
test('graph convolution requires opt-in and both classes, changes scores by at most 15 points',()=>{
  const votes={frieren:1,violet:1,slam:-1,haikyu:-1}
  assert.equal(learn(graph.nodes,votes,false),null)
  assert.equal(learn(graph.nodes,{...votes,slam:0},true),null)
  const s=normalized([{neighbors:[[1,1]]},{neighbors:[[0,1]]}])
  close(s[0][0][1],.5)
  const personal=learn(graph.nodes,votes,true)
  assert.ok(personal.every(x=>x>=0&&x<=1))
  assert.ok(personal[info(first).i]>personal[info(work('haikyu')).i])
  const signal=affinity(catalog,votes,true)
  const scores=new Map(discover(first).map(m=>[m.work,m.score]))
  for(const m of discover(first,{personal,signal})){
    close(m.score,adjustScore(scores.get(m.work),signal[info(m.work).i],personal[info(m.work).i]))
    assert.ok(Math.abs(m.score-scores.get(m.work))<=.15)
  }
})

test('a second module URL cannot mutate the first graph or reinsert reverse edges',async()=>{
  const count=g=>g.nodes.reduce((n,w)=>n+w.neighbors.length,0)
  const {graph:copy}=await import('../docs/network.js?check=independent')
  assert.equal(count(graph),2*graph.edges)
  assert.equal(count(copy),2*copy.edges)
  assert.deepEqual(copy,graph)
})
