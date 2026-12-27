import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {tags} from '../docs/engine.js'
import {index,search,discover} from '../docs/discover.js'

const work=id=>index.byId.get(id)
const extended=uid=>work('bgm-'+uid)

test('reviewed themes survive template expansion and search',()=>{
  for(const [uid,topic,wanted,rejected] of [
    [509216,'c','喜劇 日常 夥伴 追查','冒險 遊戲 生存 熱血'],
    [170242,'t','歷史 喜劇 幽默','沉重'],
    [344874,'f','奇幻 舞台 職人','音樂'],
    [145946,'u','魔法 生存 緊張 黑暗','夢幻'],
    [219658,'b','競技 修練','冒險'],
    [309792,'p','恐怖 靈異 夥伴 推理','']
  ]){
    const w=extended(uid)
    assert.equal(w.topic,topic,w.id)
    for(const t of wanted.split(' '))assert.ok(tags(w).includes(t),w.id+' '+t)
    if(rejected)for(const t of rejected.split(' '))assert.ok(!tags(w).includes(t),w.id+' '+t)
  }
  for(const [id,q] of Object.entries({conan:'推理',gintama:'科幻',blueperiod:'創作',
    kon:'樂團',bocchi:'樂團',spy:'家人 祕密 任務',haikyu:'運動 校園 競技'})){
    assert.ok(search(q).includes(work(id)),id)
    for(const t of q.split(' '))assert.ok(tags(work(id)).includes(t),id+' '+t)
  }
})

test('cooking discovery uses explicit tags even when the title also matches',()=>{
  const meals=discover(work('dungeon'),{focus:'料理'}).map(m=>m.work)
  for(const uid of [198025,303068,531945,615835,3287,10407,1934]){
    const w=extended(uid)
    assert.ok(w.story.includes('料理')&&meals.includes(w),w.id)
  }
})

test('indexed editions stay distinct from announcements as of 2026-12-27',()=>{
  for(const w of [work('liargame'),extended(509216),extended(145946),extended(219658)]){
    for(const kind of ['動畫','漫畫'])assert.ok(search(w.title,{kind}).includes(w),w.id+' '+kind)
  }
  for(const id of ['bachi','plain'])assert.deepEqual(work(id).media,['漫畫'],id)
})

test('all generated synopses match their stable editorial IDs',()=>{
  const source=JSON.parse(readFileSync(new URL('../data/notes.json',import.meta.url),'utf8'))
  const extended=index.byId.values()
  let count=0
  for(const work of extended)if(work.uid){
    assert.equal(work.note,source[work.uid],work.id)
    count++
  }
  assert.equal(count,Object.keys(source).length)
})

test('shared templates no longer hide distinct subjects',()=>{
  for(const [id,required,omit] of [
    [218708,'冒險 青春 夢想','奇幻 夢幻'],
    [66262,'奇幻 守護 交鋒','校園 輕快'],
    [195860,'料理 家人',''],
    [277506,'料理 龍',''],
    [115338,'醫療 喜劇',''],
    [240346,'祕密 校園',''],
    [47889,'奇幻 邂逅','']
  ]){
    const w=extended(id)
    for(const tag of required.split(' '))assert.ok(search('',{tag}).includes(w),w.id+' '+tag)
    for(const tag of omit.split(' ').filter(Boolean))assert.ok(!search('',{tag}).includes(w),w.id+' '+tag)
  }
})

test('every compact correction has its original ID, fields and label order',async()=>{
  const {corrections}=await import('../docs/notes.js')
  const [header,...rows]=readFileSync(new URL('../data/topics.tsv',import.meta.url),'utf8').trimEnd().split(/\r?\n/)
  assert.equal(header,'uid\tgenre\tstory\tmood')
  const ids=new Set()
  for(const line of rows){
    const [uid,...fields]=line.split('\t')
    const w=extended(uid)
    assert.ok(w&&!ids.has(uid))
    ids.add(uid)
    assert.deepEqual(fields.map(s=>s.split(' ')),[w.genre,w.story,w.mood])
    assert.deepEqual(corrections[uid],[w.genre,w.story,w.mood])
  }
  assert.equal(ids.size,Object.keys(corrections).length)
})
test('reviewed corrections distinguish music, police and science fiction',()=>{
  for(const [uid,tag] of [[993,'音樂'],[88750,'警察'],[41705,'科幻'],[19703,'科技'],[469437,'陰謀']])
    assert.ok(search('',{tag}).includes(extended(uid)),String(uid))
  assert.ok(!tags(extended(993)).includes('魔法'))
  assert.ok(!tags(extended(19703)).includes('競技'))
})
