import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {notes} from '../docs/notes.js'
import {tags} from '../docs/engine.js'
import {translated,intro,hasIntro} from '../docs/intro.js'
import {languages,selectLanguage,translations,methodLink,title} from '../docs/locale.js'
import {catalog,index,search,discover,info} from '../docs/discover.js'
import {positions,thickness,edgesFor,summaryTags} from '../docs/map.js'
import {news,status,inRegion,newsCard} from '../docs/news.js'
import {affinity,adjustScore} from '../docs/feedback.js'
const work=id=>index.byId.get(id)
const firefly=work('bgm-621108')
const read=file=>readFileSync(new URL('../docs/'+file,import.meta.url),'utf8')
test('every synopsis has one owner, no leftover templates or unlinked translations',()=>{
  assert.equal(new Set(catalog.map(w=>w.note.trim())).size,catalog.length)
  const added=catalog.filter(w=>w.year)
  assert.equal(Object.keys(notes).length,added.length)
  for(const w of added){
    assert.equal(notes[w.uid],w.note)
    assert.ok(w.note.length>=10,w.id)
    assert.doesNotMatch(w.note,/延伸目錄|氛圍標籤推薦|TODO|[<>]/)
  }
  for(const [id,pair] of Object.entries(translated)){
    assert.ok(work(id)&&pair.length===2&&pair.every(v=>v.trim()),id)
  }
  assert.match(firefly.note,/紗都子.*進平/)
  assert.ok(firefly.story.includes('婚約')&&!firefly.story.includes('旅途'))
  assert.ok(discover(firefly).slice(0,6).some(m=>m.shared.includes('婚約')))
})
test('all tags are available in three languages and share one stable index',()=>{
  const all=new Set(catalog.flatMap(w=>[...tags(w),...w.media,w.format]).filter(Boolean))
  for(const tag of all)assert.equal(translations(tag).length,3,tag)
  for(const q of ['螢火蟲之婚','ホタルの嫁入り','Firefly Wedding','Netflix 懸疑','婚約','Engagement','Assassins'])
    assert.ok(search(q).includes(firefly),q)
  try{
    for(const lang of languages){
      selectLanguage(lang)
      assert.match(methodLink(),/target="_blank"/)
      assert.ok(methodLink().includes('lang='+lang))
      assert.ok(hasIntro(firefly))
      assert.ok(title(firefly))
      assert.match(intro(firefly),{zh:/進平/,ja:/進平/,en:/Shinpei/}[lang])
      for(const w of catalog)assert.ok(intro(w).length,w.id)
      for(const item of news){
        assert.ok(item[lang]?.trim(),item.key)
        for(const id of item.ids)assert.ok(intro(work(id)),id)
      }
    }
  }finally{selectLanguage('zh')}
})
test('one vote changes scores in the expected direction and no vote restores the baseline',()=>{
  const other=discover(firefly)[0].work,i=info(other).i,baseline=.55
  assert.equal(affinity(catalog,{[firefly.id]:1},false),null)
  assert.equal(affinity(catalog,{},true),null)
  const up=affinity(catalog,{[firefly.id]:1},true)
  const down=affinity(catalog,{[firefly.id]:-1},true)
  assert.ok(adjustScore(baseline,up[i])>baseline)
  assert.ok(adjustScore(baseline,down[i])<baseline)
  assert.equal(adjustScore(baseline,0),baseline)
  for(const d of [-1,0,1])for(const p of [0,.5,1])for(const score of [0,.2,.9,1]){
    const v=adjustScore(score,d,p)
    assert.ok(v>=0&&v<=1&&Math.abs(v-score)<.150001)
  }
  assert.doesNotMatch(read('app.js'),/還需.*喜歡|還需.*不感興趣/)
  assert.equal(read('app.js').match(/class="voteBar"/g).length,1)
})
test('dense views add real neighbors and edges, with separated targets and relative stroke widths',()=>{
  const seed=work('frieren'),matches=discover(seed)
  for(const [width,height] of [[320,516],[390,560],[420,640],[950,728],[1240,850]]){
    let previous=0,lastEdges=0
    for(const level of [1,.75,.5]){
      const coords=positions(width,height,level)
      assert.ok(coords.length>previous)
      previous=coords.length
      const near=matches.slice(0,coords.length-1)
      const paths=edgesFor([seed,...near.map(m=>m.work)],near,coords,info,level<1)
      const size=(paths.match(/<path /g)||[]).length
      assert.ok(size>lastEdges)
      lastEdges=size
      if(level===1)continue
      for(let i=1;i<coords.length;i++)for(let j=1;j<i;j++){
        const [x,y]=coords[i], [u,v]=coords[j]
        const pixels=Math.hypot((x-u)*width*.96,(y-v)*(height-220))/100
        assert.ok(pixels>=(width<575?30:26))
      }
    }
  }
  const style=thickness([.43,.44],false)
  const gap=+style(.44).width-style(.43).width
  assert.ok(gap>0&&gap<.6)
  const wide=thickness([.1,.8],false)
  assert.ok(+wide(.8).width>+wide(.1).width+4)
  for(const compact of [true,false]){
    const equal=thickness([.686,.694,.82],compact)
    assert.deepEqual(equal(.686),equal(.694))
  }
  assert.ok(Number.isFinite(+thickness([.33],true)(.33).width))
})
test('event windows follow the venue timezone and stay inclusive on the final day',()=>{
  const event={region:'JP',date:'2026-12-19',end:'2026-12-20'}
  const time=new Date('2026-12-18T15:01:00Z')
  assert.equal(status(event,time),'active')
  assert.equal(status({...event,region:'TW'},time),'upcoming')
  assert.equal(status(event,new Date('2026-12-20T14:59Z')),'active')
  assert.equal(status(event,new Date('2026-12-20T15:00Z')),'ended')
  assert.equal(status({...event,date:'2027',end:''},time),'upcoming')
  assert.equal(status({...event,date:'2026-10-09',end:''},time),'archive')
})
test('only verified hosts, known title IDs and complete localizations can be published',()=>{
  const hosts=new Set(JSON.parse(read('../data/hosts.json')))
  for(const region of ['JP','TW','KR'])assert.ok(inRegion(region).length)
  for(const n of news){
    const u=new URL(n.url)
    assert.ok(hosts.has(u.hostname)&&!u.username&&!u.password&&!u.port&&u.protocol==='https:',n.url)
    assert.ok(n.ids.every(id=>work(id))&&n.zh&&n.en&&n.ja&&n.source)
    assert.match(n.date,/^\d{4}(-\d{2}){0,2}$/)
    assert.ok(!n.end||n.end>=n.date)
    assert.match(newsCard(n,index.byId),/rel="noopener noreferrer"/)
  }
})

test('summaries use actual shared evidence from either side and retain a chosen tag',()=>{
  const pair=discover(work('frieren'),{lens:'mood',second:work('haikyu')})
  assert.ok(pair.some(m=>!m.first.mood&&m.other.mood))
  for(const m of pair){
    const sample=summaryTags(m,'mood',m.shared.at(-1))
    assert.equal(sample[0],m.shared.at(-1))
    assert.ok(sample.some(tag=>m.work.mood.includes(tag)))
    assert.ok(sample.length<=3&&sample.every(tag=>m.shared.includes(tag)))
  }
})
