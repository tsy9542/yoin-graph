// Check observable results rather than machine-dependent speed limits.
import test from 'node:test'
import assert from 'node:assert/strict'
import {compare,tags} from '../docs/engine.js'
import {translations} from '../docs/locale.js'
import {catalog,discover,evidence,exactTag,search} from '../docs/discover.js'
import {refsFor} from '../docs/references.js'
import {learn} from '../docs/preference.js'

test('precise tags are separate from title, alias and provider search',()=>{
  for(const tag of new Set(catalog.flatMap(tags))){
    for(const name of translations(tag))assert.equal(exactTag(name),tag)
    assert.deepEqual(search('ignored',{tag}),catalog.filter(w=>tags(w).includes(tag)))
  }
  for(const q of ['Science Fiction','Sciencefiction','Ｓｃｉｅｎｃｅ　Ｆｉｃｔｉｏｎ','science-fiction']){
    assert.equal(exactTag(q),'科幻')
    assert.deepEqual(search(q),search('Sci-fi'))
  }
  assert.equal(exactTag('!!!'),'')
  assert.deepEqual(search('Netflix science fiction'),search('Netflix Sci-fi'))
  const items=catalog.filter(w=>tags(w).includes('科幻')&&w.media.includes('動畫')&&refsFor(w).some(p=>p.key==='nf'))
  assert.deepEqual(search('',{tag:'科幻',source:'nf',kind:'動畫',exclude:items[0]}),items.slice(1))
  assert.deepEqual(search('',{tag:'__unknown__'}),[])
})

test('prefilter preserves two-sided, focus and semantic eligibility',()=>{
  const [a,b]=catalog
  const focus=a.genre[0]
  const all=catalog.filter(w=>w!==a)
  const check=(options,eligible)=>{
    const actual=discover(a,options).map(r=>r.work.id).sort()
    assert.deepEqual(actual,all.filter(eligible).map(w=>w.id).sort())
  }
  const common=w=>compare(a,w).shared
  check({},w=>common(w).length>=2)
  check({focus},w=>common(w).includes(focus))
  check({second:b},w=>w!==b&&common(w).length&&compare(b,w).shared.length)
  check({second:b,focus},w=>w!==b&&common(w).includes(focus)&&compare(b,w).shared.length)
  check({lens:'semantic'},w=>common(w).length>=2||evidence(a,w,'semantic').meaning>=.30)
})

test('sparse training matches full-graph reference, including distant nodes',()=>{
  // Fixed predictions from the original full training on an 8-node chain.
  const nodes=Array.from({length:8},(_,i)=>({id:String(i),vec:[i/8,1-i/8],
    neighbors:[[i-1,.25],[i+1,.25]].filter(([j])=>j>=0&&j<8)}))
  const votes={0:1,1:1,2:-1,3:-1}
  assert.equal(learn(nodes,votes,false),null)
  assert.equal(learn(nodes,{...votes,3:0},true),null)
  const ref=[.978763351081926,.8572880909684996,.18787669464160922,.011794168487886246,
    .00211891953302326,.0005011530201981333,.00010310639294446589,.00006533545779797991]
  const result=learn(nodes,votes,true)
  assert.equal(result.length,nodes.length)
  ref.forEach((x,i)=>assert.ok(Math.abs(x-result[i])<1e-12))
})
