import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalog} from '../docs/catalog.js'
import {providers,refsFor,validLink} from '../docs/references.js'
import {index,search,discover} from '../docs/discover.js'
import {official,validOfficial} from '../docs/sources.js'
import {graph} from '../docs/network.js'
import {normalize} from '../docs/engine.js'

test('each series is retrievable by display name, original and every alias',()=>{
  const originals=new Set()
  for(const w of catalog){
    assert.equal(search(w.title)[0],w,w.title)
    assert.ok(search(w.original).includes(w),w.original)
    for(const alias of w.aliases)assert.ok(search(alias).includes(w),alias)
    assert.ok(validOfficial(official.get(w.id))||refsFor(w).length,w.id)
    const name=normalize(w.original)
    assert.ok(!originals.has(name),name)
    originals.add(name)
  }
})
test('Fool Night is a single anime and manga node with distinct references',()=>{
  const w=index.byId.get('fool-night')
  for(const q of ['愚者之夜','フールナイト','ふーるないと','ＦＯＯＬ　ＮＩＧＨＴ','Fool-Night','安田佳澄',
    'Netflix 愚者之夜','小學館 Fool Night','Netflix 科幻','愚者之夜 漫畫']){
    assert.ok(search(q).includes(w),q)
  }
  assert.deepEqual(w.media,['動畫','漫畫'])
  const links=Object.fromEntries(refsFor(w).map(p=>[p.key,p.links[w.id]]))
  assert.equal(links.nf,'https://www.netflix.com/tw/title/81991076')
  assert.equal(links.sg,'https://www.shogakukan.co.jp/books/09864175')
  assert.equal(search('愚者之夜',{exclude:w}).length,0)
  assert.equal(search('愚者之夜',{source:'dp'}).length,0)
  assert.ok(discover(w).slice(0,10).some(m=>m.work.id==='shinsekai'))
})
test('source, text, format and second-seed exclusions intersect at series level',()=>{
  assert.equal(new Set(providers.map(p=>p.key)).size,providers.length)
  for(const p of providers){
    const matches=search('',{source:p.key})
    assert.equal(matches.length,Object.keys(p.links).length)
    assert.ok(matches.length)
    for(const w of matches){
      assert.ok(refsFor(w).includes(p))
      assert.ok(search(p.label).includes(w))
      if(p.role!=='出版社索引')assert.ok(w.media.includes('動畫'),w.id)
    }
    const manga=matches.filter(w=>w.media.includes('漫畫')&&w!==matches[0])
    assert.deepEqual(search('',{kind:'漫畫',source:p.key,exclude:matches[0]}),manga)
  }
  assert.deepEqual(search('',{source:'constructor'}),[])
  assert.deepEqual(search('!!!'),[])
})
test('reference links use approved destinations and a small query grammar',()=>{
  const domains=['bgm.tv','netflix.com','disneyplus.com','gamer.com.tw','shueisha.co.jp','shonenjump.com',
    'shogakukan.co.jp','kodansha.co.jp','kadokawa.co.jp','mappa.co.jp','ghibli.jp',
    'kyotoanimation.co.jp','bones.co.jp','witstudio.co.jp','square-enix.com','futabasha.co.jp',
    'studiochizu.jp','sunrise-inc.co.jp','sunrise-world.net','cwfilms.jp','toei-anim.co.jp',
    'anime-precure.com','aniplex.co.jp']
  for(const p of providers)for(const [id,href] of Object.entries(p.links)){
    assert.ok(index.byId.has(id),id)
    assert.ok(validLink(p,href),href)
    const {hostname}=new URL(href)
    assert.ok(domains.some(d=>hostname===d||hostname.endsWith('.'+d)),hostname)
  }
  for(const url of ['javascript:alert(1)','//www.netflix.com','https://www.netflix.com.evil.example/tw',
    'https://www.netflix.com@untrusted.example/','https://www.netflix.com/tw?next=https://example.com','http://www.netflix.com/'])
    assert.equal(validLink(providers[0],url),false)
})
test('each network community has a visible dot color',()=>{
  const css=readFileSync(new URL('../docs/style.css',import.meta.url),'utf8')
  graph.communities.forEach((_,i)=>assert.ok(css.includes('.g'+i+'{--group:')))
})
test('extended records have safe source identifiers and consistent fields',()=>{
  const fields=new Map()
  for(const w of catalog){
    for(const field of ['genre','story','mood'])for(const tag of w[field]){
      if(fields.has(tag))assert.equal(fields.get(tag),field,tag)
      fields.set(tag,field)
    }
    if(!w.year)continue
    assert.ok(Number.isSafeInteger(w.uid)&&w.uid>0&&w.id==='bgm-'+w.uid)
    assert.ok(Number.isSafeInteger(w.acg)&&w.acg>=0)
    assert.ok(Number.isSafeInteger(w.nf)&&(!w.nf||/^[1-9]\d{7}$/.test(w.nf)))
    assert.ok(w.format&&Number.isSafeInteger(w.year)&&w.year>=1980)
    assert.ok(refsFor(w).some(p=>p.key==='bgm'))
    for(const name of [w.title,w.original,...w.aliases])assert.doesNotMatch(name,/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/u)
  }
  for(const [q,id] of [['Netflix GTO','bgm-2045'],['碧藍之海 2018 電視動畫','bgm-235130'],['灌籃少年','bgm-21231']]){
    assert.ok(search(q).some(w=>w.id===id),q)
  }
  assert.ok(!search('碧藍之海',{source:'acg'}).some(w=>!w.acg))
})
