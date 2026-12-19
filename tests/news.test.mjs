import {test} from 'node:test'
import assert from 'node:assert/strict'
import {calendar,inRegion,news,status,newsCard} from '../docs/news.js'
import {translated} from '../docs/intro.js'

test('saved and time filters intersect the chosen region without leaking bookmarks',()=>{
  const now=new Date('2026-12-19T12:00:00Z')
  assert.deepEqual(inRegion('TW',{saved:[],now}),[])
  const picks=inRegion('TW',{saved:['frieren'],when:'live',now})
  assert.ok(picks.some(n=>n.key==='muse-dream'))
  assert.ok(picks.every(n=>n.region==='TW'&&n.ids.includes('frieren')))
  assert.ok(inRegion('',{when:'past',now}).some(n=>n.key==='apothecary-film'))
  assert.ok(inRegion('',{when:'live',now}).every(n=>!['ended','archive'].includes(status(n,now))))
  for(const n of news.filter(n=>n.verified==='2026-12-19'))
    for(const id of n.ids)assert.ok(translated[id],id)
})
test('calendar uses an exclusive end, folded text, stable UID and precise dates only',()=>{
  const n={...news.find(n=>n.key==='deathnote-huashan'),date:'2028-02-29',end:'',
    zh:'測試，行事曆'.repeat(9)+',;\\'}
  const ics=calendar(n)
  for(const line of ics.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75)
  const unfolded=ics.replace(/\r\n /g,'')
  assert.ok(unfolded.includes('UID:deathnote-huashan@tsy9542.github.io'))
  assert.ok(unfolded.includes('DTEND;VALUE=DATE:20280301'))
  assert.ok(unfolded.includes('SUMMARY:'+'測試，行事曆'.repeat(9)+'\\,\\;\\\\'))
  assert.ok(unfolded.includes('URL:'+n.url))
  assert.match(calendar({...n,end:'2028-12-31'}),/DTEND;VALUE=DATE:20290101/)
  for(const item of [{...n,date:'2028-09'},{...n,type:'cancelled'},{...n,type:'notice'}]){
    assert.equal(calendar(item),'')
    assert.doesNotMatch(newsCard(item),/data-act="calendar"/)
  }
})
