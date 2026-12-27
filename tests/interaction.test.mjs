import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog,exactTags,search,graph} from '../docs/discover.js'
import {makeIndex,tags} from '../docs/engine.js'
import {trainingInput} from '../docs/feedback.js'
import {learn} from '../docs/preference.js'
import {refsFor} from '../docs/references.js'

test('intersect translated tags without guessing unknown terms or splitting phrases',()=>{
  for(const q of ['料理 家人','料理 ＋ 家族','Cooking Family','Cooking+家人','料理 + 料理 + 家人']){
    const selected=exactTags(q)
    assert.deepEqual(selected,['料理','家人'])
    const expected=catalog.filter(w=>w.story.includes('料理')&&w.story.includes('家人'))
    assert.ok(expected.length>1)
    assert.deepEqual(search('',{tag:selected}),expected)
    const exclude=expected[0]
    assert.deepEqual(search('',{tag:selected,kind:'漫畫',exclude}),expected.filter(w=>w!==exclude&&w.media.includes('漫畫')))
  }
  assert.deepEqual(exactTags('Family life'),['家庭'])
  assert.deepEqual(exactTags('Science Fiction + Youth'),['科幻','青春'])
  assert.deepEqual(exactTags('Ｓｃｉｅｎｃｅ　Ｆｉｃｔｉｏｎ'),['科幻'])
  for(const q of ['Art+','料理++家人','未知 料理','Netflix 科幻','+家人','!!!',''])assert.deepEqual(exactTags(q),[])
  assert.deepEqual(search('',{tag:['友情','__proto__']}),[])
  assert.deepEqual(search('',{tag:[]}),[])
  const keys=exactTags('Art + Music')
  assert.deepEqual(search('',{tag:keys,source:'bgm'}),catalog.filter(w=>keys.every(t=>tags(w).includes(t))&&refsFor(w).some(p=>p.key==='bgm')))
})

test('shared spellings cannot count twice or reorder equal-rank results',()=>{
  const rows=['a','b','c','d','e','f'].map((id,i)=>({id,title:['xxab','abz','ab','z','y','x'][i],
    original:'原作',genre:['劇情'],story:['友情'],mood:['溫暖'],
    aliases:[[],[],[],['ab','ab','AB'],['a','b'],['a','a','Ａ']][i]}))
  const {find}=makeIndex(rows)
  assert.deepEqual(find('a b').map(w=>w.id),['c','d','b','a','e'])
  assert.deepEqual(find('a a').map(w=>w.id),['a','b','c','d','e','f'])
  assert.deepEqual(find('a b 不存在'),[])
  assert.deepEqual(find('a b a').map(w=>w.id),['a','b','c','d','e'])
  assert.deepEqual(find('友情'),rows)
})

test('transfer the training buffer without detaching live nodes or changing predictions',async()=>{
  const votes={frieren:1,violet:1,slam:-1,haikyu:-1}
  const expected=learn(graph.nodes,votes,true)
  assert.ok(expected)
  const original=globalThis.self
  try{
    let result
    globalThis.self={postMessage:(data,transfer)=>{result=structuredClone(data,{transfer})}}
    await import('../docs/train.js')
    self.onmessage({data:{consent:false}})
    assert.equal(result,null)
    const input=trainingInput(graph,votes)
    const data=structuredClone({input,consent:true},{transfer:[input.buffer]})
    assert.equal(input.byteLength,0)
    self.onmessage({data})
    assert.deepEqual(result,expected)
    assert.deepEqual(learn(graph.nodes,votes,true),expected)
  }finally{
    if(original===undefined)delete globalThis.self
    else globalThis.self=original
  }
})

test('reviewed manga and animated series have searchable evidence',()=>{
  for(const [id,a,b] of [['goodbye','創作','回憶'],['bgm-79369','醫療','初戀'],
    ['bgm-4315','家人','追查'],['bgm-118067','懸疑','解謎'],['bgm-303431','家人','守護']]){
    assert.ok(search('',{tag:[a,b]}).some(w=>w.id===id),id)
  }
  assert.ok(!search('',{tag:'戰爭'}).some(w=>w.id==='bgm-260467'))
})

test('translations and repeated aliases share rows without double counting',()=>{
  const subset=catalog.slice(0,67)
  const index=makeIndex(subset,()=>['channel','channel'],k=>[k,k,'translated-'+k])
  const expected=subset.filter(w=>w.genre.includes('冒險'))
  assert.ok(expected.length)
  assert.deepEqual(index.find('translated-冒險 channel'),expected)
  assert.deepEqual(index.find('channel'),subset)
  assert.deepEqual(index.find('channel channel'),subset)
})

test('bit 31 and a larger custom catalog cannot silently lose a match',async()=>{
  const {compare}=await import('../docs/engine.js')
  const make=n=>({id:'seed',title:'seed',original:'seed',aliases:[],
    genre:['g'],story:Array.from({length:n-2},(_,i)=>'s'+i),mood:['m']})
  const seed=make(32), other={...seed,id:'other',story:['s29','s0']}
  const idx=makeIndex([seed,other])
  assert.deepEqual(idx.overlaps(seed).match(1),compare(seed,other))
  assert.equal(idx.overlaps(make(33)),null)
  assert.deepEqual(idx.candidates(make(33)),[seed,other])
})

test('paired masks keep each seed’s evidence, even on the sign bit and shared labels',async()=>{
  const {compare}=await import('../docs/engine.js')
  const make=(id,n)=>({id,title:id,original:id,aliases:[],genre:['g'],mood:['m'],
    story:Array.from({length:n-2},(_,i)=>id+i)})
  const left=make('left',16),right=make('right',16)
  const hit={...make('hit',3),story:['right13','left7','left0','right1']}
  const idx=makeIndex([left,right,hit])
  const pair=idx.overlaps(left,right)
  assert.ok(pair.bits[2]&pair.mask)
  assert.ok(pair.bits[2]&pair.second.mask)
  assert.deepEqual(pair.match(2),compare(left,hit))
  assert.deepEqual(pair.second.match(2),compare(right,hit))
  assert.equal(idx.overlaps(left,make('wide',17)),null)
})

test('reviewed series are retrievable by evidence and updated synopses',()=>{
  for(const [id,a,b] of [[212146,'料理','日常'],[593565,'警察','超能力'],
    [203010,'校園','競技'],[340678,'冒險','友情'],[126452,'時間旅行','科技'],
    [309668,'異世界','職場'],[226816,'喜劇','邂逅'],[528088,'工作','任務']]){
    assert.ok(search('',{tag:[a,b]}).some(w=>w.id==='bgm-'+id),id)
  }
  assert.match(catalog.find(w=>w.id==='bgm-340678').note,/無人機/)
  assert.match(catalog.find(w=>w.id==='bgm-226816').note,/咖啡廳/)
  assert.ok(!search('',{tag:'轉生'}).some(w=>w.id==='bgm-309668'))
})

test('shared label counts stay local to one query, candidate scores stay independent',async()=>{
  const {compare}=await import('../docs/engine.js')
  const make=(id,genre)=>({id,title:id,original:id,aliases:[],genre,story:['s'],mood:['m']})
  const seed=make('a',['g']),short=make('b',['g']),long=make('c',['g','other'])
  const idx=makeIndex([seed,short,long]), hit=idx.overlaps(seed)
  const b=hit.match(1),c=hit.match(2)
  assert.deepEqual(b,compare(seed,short))
  assert.deepEqual(c,compare(seed,long))
  assert.notEqual(b.score,c.score)
  assert.equal(b.shared,c.shared)
  assert.ok(Object.isFrozen(c.shared))
  assert.notEqual(idx.overlaps(seed).match(1).shared,c.shared)
})
