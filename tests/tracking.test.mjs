import {test} from 'node:test'
import assert from 'node:assert/strict'
import {watchlist} from '../docs/tracking.js'
const catalog=new Set(['a','b','c'])
const show={key:'ex',ids:['a','b'],date:'2027-01-01',end:'2027-01-30',type:'exhibit',region:'TW',zh:'展覽',verified:'2026-12-19'}
const film={...show,key:'film',ids:['a'],type:'cinema',end:''}
const after=(state,...events)=>watchlist(catalog,events,state.serialize())

test('no retroactive alerts, check-only edits ignored, storage round trips',()=>{
  const s=watchlist(catalog,[show])
  s.follow('a',true)
  assert.equal(s.changes().size,0)
  const t=after(s,{...show,verified:'2026-12-20'},film)
  assert.deepEqual([...t.ids],['a'])
  assert.deepEqual([...t.changes().keys()],['film'])
  assert.equal(t.changes().get('film').label,'new')
  t.mark(['film'])
  assert.equal(after(t,show,film).changes().size,0)
})
test('one shared update survives adding or unfollowing another work and filtered read',()=>{
  let s=watchlist(catalog,[])
  s.follow('a',true)
  s=after(s,show,film)
  s.follow('b',true)
  assert.equal(s.changes().size,2)
  s.mark(['film'])
  s.follow('a',false)
  assert.deepEqual([...s.changes().keys()],['ex'])
  s.follow('b',false)
  assert.deepEqual(JSON.parse(s.serialize()),{ids:[],read:[]})
  s.follow('a',true)
  assert.equal(s.changes().size,0)
})
test('changes retain original dates until read, including same-day edits and cancellation',()=>{
  const s=watchlist(catalog,[show])
  s.follow('a',true)
  const moved={...show,end:'2027-02-02'}
  const u=after(s,moved)
  assert.deepEqual(u.changes().get('ex'),{label:'moved',previous:'2027-01-01 – 2027-01-30'})
  u.mark(['ex'])
  assert.equal(after(u,{...moved,zh:'展覽更名'}).changes().get('ex').label,'updated')
  assert.equal(after(u,{...moved,type:'cancelled'}).changes().get('ex').label,'cancelled')
})
test('unknown titles, corrupt or forged content cannot create arbitrary links or labels',()=>{
  assert.equal(watchlist(catalog,[show],'{').ids.size,0)
  const s=watchlist(catalog,[show],JSON.stringify({ids:['a','a','unknown'],read:[['ex','<img>'],['bogus','x']]}))
  s.follow('unknown',true)
  assert.deepEqual([...s.ids],['a'])
  assert.deepEqual(s.changes().get('ex'),{label:'updated',previous:''})
  assert.equal(JSON.parse(s.serialize()).read.length,1)
})
