import {test} from 'node:test'
import assert from 'node:assert/strict'
import {intake,plan} from '../tools/wikidata.mjs'
const contact='https://example.org/contact'
const fake=()=>({id:'Q1',type:'item',lastrevid:123,labels:{ja:{language:'ja',value:'架空の作品'}},
  descriptions:{ja:'excluded'},claims:{P18:'excluded'}})
const run=item=>intake(['Q1'],contact,async()=>Response.json({entities:{Q1:item}}))
test('outbound destination is fixed and batch is bounded',()=>{
  const {url,headers}=plan(['Q1','Q1','Q2'],contact)
  assert.equal(url.origin,'https://www.wikidata.org')
  assert.equal(url.searchParams.get('ids'),'Q1|Q2')
  assert.ok(headers['User-Agent'].includes(contact))
  for(const ids of [[],['../Q2'],['https://example.org'],Array.from({length:21},(_,i)=>'Q'+(i+1))]){
    assert.throws(()=>plan(ids,contact))
  }
  assert.throws(()=>plan(['Q1'],''))
})
test('only structured label fields and provenance reach the review queue',async()=>{
  const [record]=await run(fake())
  assert.equal(record.review,'pending')
  assert.equal(record.revision,123)
  assert.equal(record.labels.ja,'架空の作品')
  assert.doesNotMatch(JSON.stringify(record),/excluded/)
})
test('bad identifiers, names, and missing fields abort the entire batch',async()=>{
  for(const change of [{id:'Q2'},{type:'property'},{missing:''},{lastrevid:null},{labels:{}},
    {labels:{ja:{language:'ja',value:'<img>'}}}])await assert.rejects(run({...fake(),...change}))
})
test('stop on rate limits, maxlag, wrong content types and oversized replies',async()=>{
  let n=0
  for(const reply of [new Response(null,{status:429,headers:{'Retry-After':'60'}}),
    Response.json({error:{code:'maxlag'}}),new Response('<html>'),Response.json('a'.repeat(530000))]){
    await assert.rejects(intake(['Q1'],contact,async()=>{n++;return reply}))
  }
  assert.equal(n,4)
})
