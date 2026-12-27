import {test} from 'node:test'
import assert from 'node:assert/strict'
import {catalog,discover,differentThemes,index,parseView,viewLink,search} from '../docs/discover.js'
import {positions} from '../docs/map.js'
import {tags} from '../docs/engine.js'
const get=id=>index.byId.get(id),a=get('frieren'),b=get('violet')
const lenses={balanced:1,mood:1,semantic:1,bridge:1}

test('optional themes use the existing filtered ranking and show a genuinely new story element',()=>{
  const picked=new Set()
  for(const lens of Object.keys(lenses))for(const second of [null,b])for(const focus of ['','告別']){
    const omit=new Set(['maquia','natsume'])
    const rows=discover(a,{lens,second,focus,omit,media:'動畫'})
    const prior=rows.slice()
    const known=new Set([a,second,...rows.slice(0,6).map(m=>m.work)].flatMap(w=>w?.story||[]))
    const extras=differentThemes(rows,a,second)
    assert.deepEqual(rows,prior)
    assert.ok(extras.length<=3)
    let last=6
    for(const {match,extra,rank} of extras){
      assert.ok(rank>last);last=rank
      assert.equal(match,rows[rank-1])
      assert.ok(match.shared.length&&match.work.story.includes(extra)&&!known.has(extra))
      assert.ok(rows[5].score-match.score<=.15+1e-12)
      assert.ok(match.work.media.includes('動畫')&&!omit.has(match.work.id))
      if(focus)assert.ok(match.shared.includes(focus))
      if(second)assert.ok(match.first.shared.length&&match.other.shared.length)
      for(const tag of match.work.story)known.add(tag)
      picked.add(match.work.id)
    }
  }
  assert.ok(picked.size>2)
  assert.deepEqual(differentThemes([],a),[])
})
test('candidates past the score limit and without shared evidence are never substituted',()=>{
  const rows=Array(6).fill({work:a,score:.80})
  const match={work:get('dungeon'),shared:['奇幻']}
  assert.deepEqual(differentThemes([...rows,{...match,score:.69,shared:[]},{...match,score:.649}],a),[])
  assert.equal(differentThemes([...rows,{...match,score:.65}],a).length,1)
})
test('view links share only the explicit context and reject unknown or unrelated settings',()=>{
  const current=new URL('https://example.test/yoin-graph/?news=following&saved=private&votes=test#private')
  for(const lang of ['zh','ja','en'])for(const lens of Object.keys(lenses))for(const second of [null,b]){
    const target=new URL(viewLink(current,a,second,lang,lens,'告別'))
    assert.equal(target.search,'?lang='+lang)
    assert.deepEqual(parseView(target.hash,lenses),{first:a,second,lens,focus:'告別'})
    assert.doesNotMatch(target.hash,/private|saved|following|votes/)
  }
  assert.deepEqual(parseView('#frieren+violet',lenses),{first:a,second:b})
  assert.deepEqual(parseView('#frieren+frieren?lens=constructor&tag=殺手',lenses),{first:a,second:null,lens:'balanced',focus:''})
  assert.deepEqual(parseView('#unknown+violet?tag=xxx',lenses),{first:catalog[0],second:null})
})
test('the wider touch layout keeps tap targets apart in landscape',()=>{
  // positions() takes the surface after CSS sizing, not the viewport.
  // Phones have a 516px minimum workspace including a 1px border.
  for(const [width,height] of [[667,515],[932-337,556],[575,515],[655,515]]){
    for(const scale of [.75,.5]){
      const points=positions(width,height,scale,true)
      assert.ok(points.length>=positions(width,height,scale).length)
      for(let i=1;i<points.length;i++)for(let j=1;j<i;j++){
        const [x,y]=points[i],[a,b]=points[j]
        assert.ok(Math.hypot((x-a)*width*.96,(y-b)*Math.max(218,height-220))>=3000)
      }
    }
  }
})
test('explicit editorial additions are found by tag while a food court setting alone does not qualify',()=>{
  for(const [tag,ids] of Object.entries({'推理':['hyouka','ron','detective'],'醫療':['bgm-410203','bgm-488177'],
    '創作':['bakuman','bgm-413741'],'料理':['bgm-531159','bgm-229393'],'樂團':['bluegiant','nana'],'職場':['bgm-353805']})){
    const hits=search('',{tag})
    for(const id of ids)assert.ok(tags(get(id)).includes(tag)&&hits.includes(get(id)),id)
  }
  assert.ok(!search('',{tag:'料理'}).includes(get('bgm-528438')))
})

test('graph prefix, deferred full order and score ties match the complete list',async()=>{
  const {rank}=await import('../docs/discover.js')
  for(const n of [0,1,9,10,11,40,41,64,604]){
    const rows=catalog.slice(0,n).map((work,i)=>({work,score:i%4}))
    const full=rank(rows.slice())
    for(const input of [rows,full.slice().reverse(),full.slice()]){
      const quick=rank(input,true)
      assert.deepEqual(quick.slice(0,10),full.slice(0,10))
      assert.deepEqual(rank(quick),full)
    }
  }
  for(const lens of Object.keys(lenses))for(const second of [null,b])for(const focus of ['','告別']){
    const opts={second,lens,focus,omit:new Set(['maquia']),media:'動畫'}
    const full=discover(a,opts), preview=discover(a,{...opts,preview:true})
    assert.deepEqual(preview.slice(0,10),full.slice(0,10))
    assert.deepEqual(rank(preview),full)
  }
})
test('distinct results retain the first matching set without changing the ranking',async()=>{
  const {distinctTags}=await import('../docs/discover.js')
  const w=(genre,story,mood)=>({work:{genre,story,mood}})
  const x=w(['A','B'],['C'],['D']),y=w(['B','A'],['C'],['D']),z=w(['A','B'],['C'],['E'])
  const input=[x,y,z]
  assert.deepEqual(distinctTags(input),[x,z])
  assert.deepEqual(input,[x,y,z])
  assert.deepEqual(distinctTags([]),[])
})
test('two-hop destination marks preserve the exact queue order of shortest paths',async()=>{
  const {graph,route}=await import('../docs/discover.js')
  for(const start of [0,41,145,733,2014]){
    const pred=new Int32Array(catalog.length).fill(-1)
    pred[start]=start
    const queue=[start]
    for(const i of queue)for(const [j] of graph.nodes[i].neighbors){
      if(pred[j]===-1){pred[j]=i;queue.push(j)}
    }
    for(let end=0;end<catalog.length;end+=71){
      const expected=[]
      if(pred[end]!==-1){
        for(let j=end;j!==start;j=pred[j])expected.push(catalog[j])
        expected.push(catalog[start])
      }
      assert.deepEqual(route(catalog[start],catalog[end]),expected.reverse())
    }
  }
})
