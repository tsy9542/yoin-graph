import {test} from 'node:test'
import assert from 'node:assert/strict'
import {catalog} from '../docs/catalog.js'
import {makeIndex, compare, tags, fields} from '../docs/engine.js'
const {find,byId,related} = makeIndex(catalog)
test('unique valid series with text only',()=>{
  assert.equal(byId.size,catalog.length)
  for (const w of catalog) {
    assert.match(w.id,/^(?:[a-z-]+|bgm-[1-9][0-9]{0,6})$/)
    assert.ok(w.title && w.note && w.original && w.media.length)
    assert.ok(!('art' in w || 'image' in w))
    assert.ok(fields.every(f=>w[f].length))
    assert.equal(new Set(tags(w)).size,tags(w).length)
  }
})
test('search normalizes multiple languages, punctuation and width',()=>{
  for(const q of ['FRIEREN','芙莉蓮','葬送のフリーレン','芙莉莲']) assert.equal(find(q)[0].id,'frieren')
  assert.equal(find('ＳＰＹ × family')[0].id,'spy')
  assert.equal(find('???').length,0)
  assert.equal(find('<script>alert(1)</script>').length,0)
})
test('all similarities symmetric, bounded and explicable',()=>{
  const sets=new Map(catalog.map(w=>[w,new Set(tags(w))]))
  for(const a of catalog) for(const b of catalog) {
    const {score,shared}=compare(a,b)
    assert.ok(score>=0 && score<=1)
    assert.equal(score,compare(b,a).score)
    if(a===b)assert.ok(score>.999)
    assert.deepEqual(shared,[...sets.get(a)].filter(t=>sets.get(b).has(t)))
  }
})
test('indexed retrieval matches exhaustive truth on every seed',()=>{
  for(const w of catalog){
    const results=related(w)
    const ids=results.map(m=>m.work.id)
    const reference=catalog.filter(b=>w!==b && compare(w,b).shared.length>=2)
    assert.deepEqual(ids.sort(),reference.map(b=>b.id).sort())
    assert.ok(results.length>0)
    assert.ok(results.every((v,i)=>!i || results[i-1].score>=v.score))
  }
})
test('reader intent changes the graph and exclusions hold',()=>{
  const s=byId.get('frieren')
  assert.equal(related(s)[0].work.id,'violet')
  assert.ok(related(s,{focus:'冒險'}).some(m=>m.work.id==='dungeon'))
  assert.ok(!related(s,{focus:'告別'}).some(m=>m.work.id==='dungeon'))
  for (const media of ['動畫','漫畫']) for (const a of catalog) {
    const exclude=new Set([related(a)[0].work.id])
    for (const focus of tags(a)) {
      const results=related(a,{media,focus,exclude})
      assert.ok(results.every(m=>m.work.media.includes(media)&&m.work.id!==a.id&&
        !exclude.has(m.work.id)&&m.shared.includes(focus)))
    }
  }
})
test('official links refer to existing works and use secure public URLs',async()=>{
  const {official,validOfficial}=await import('../docs/sources.js')
  for(const [id,url] of official) {
    assert.ok(byId.has(id))
    assert.equal(new URL(url).protocol,'https:')
    assert.ok(validOfficial(url),url)
  }
})
