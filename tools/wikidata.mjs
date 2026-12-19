// Opt-in editorial intake. Only structured labels from Wikidata are retained.
// One request per invocation, no retries, no writes to the production catalog.
import {pathToFileURL} from 'node:url'
import {mkdir,writeFile} from 'node:fs/promises'
const languages=['zh-tw','zh-hant','zh','ja','en']
const cap=512*1024

export function plan(ids,contact) {
  if(!/^(https:\/\/[^\s()]+|[^\s@()]+@[^\s@()]+\.[^\s@()]+)$/.test(contact||'') ||
    /[^\x21-\x7e]/.test(contact)||contact.length>180)throw Error('Set WIKIMEDIA_CONTACT to a contact URL or address.')
  const unique=[...new Set(ids)]
  if(!unique.length||unique.length>20||unique.some(id=>!/^Q[1-9][0-9]{0,11}$/.test(id)))throw Error('Expected 1–20 Wikidata QIDs.')
  const url=new URL('https://www.wikidata.org/w/api.php')
  url.search=new URLSearchParams({action:'wbgetentities',format:'json',props:'labels|info',
    ids:unique.join('|'),languages:languages.join('|'),maxlag:'5'})
  return {ids:unique,url,headers:{'User-Agent':'YoinReviewBot/0.1 ('+contact+') Node.js/'+process.versions.node,
    Accept:'application/json'}}
}

export async function intake(ids,contact,transport=fetch){
  const planData=plan(ids,contact)
  const response=await transport(planData.url,{headers:planData.headers,redirect:'error',signal:AbortSignal.timeout(12000)})
  const retry=response.headers.get('retry-after')
  if(!response.ok) throw Error('Wikidata HTTP '+response.status+(retry?', Retry-After '+retry:''))
  if(!/^application\/json\b/i.test(response.headers.get('content-type')||'')||!response.body)throw Error('Expected JSON.')
  const chunks=[]
  let size=0
  for await (const chunk of response.body) {
    size+=chunk.length
    if(size>cap)throw Error('Response too large.')
    chunks.push(chunk)
  }
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if(data.error||!data.entities)throw Error('Upstream error or maxlag. Wait before retrying.'+(retry?' Retry-After '+retry:''))
  return planData.ids.map(id=>{
    const entity=data.entities[id]
    if(!entity||entity.id!==id||entity.type!=='item'||'missing' in entity||
       !Number.isSafeInteger(entity.lastrevid)||entity.lastrevid<1)throw Error('Check Wikidata item '+id)
    const labels={}
    for(const lang of languages) {
      const entry=entity.labels?.[lang]
      if(!entry)continue
      if(entry.language!==lang||typeof entry.value!=='string'||!entry.value.trim()||
         entry.value.length>256||/[\p{Cc}\p{Cf}<>|`]/u.test(entry.value))throw Error('Review label for '+id)
      labels[lang]=entry.value.trim()
    }
    if(!Object.keys(labels).length)throw Error('Missing labels for '+id)
    return {id,labels,revision:entity.lastrevid,source:'https://www.wikidata.org/wiki/'+id,
      license:'CC0-1.0',review:'pending',retrievedAt:new Date().toISOString()}
  })
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const items=await intake(process.argv.slice(2),process.env.WIKIMEDIA_CONTACT)
    const path='.cache/review-'+Date.now()+'.json'
    await mkdir('.cache',{recursive:true})
    await writeFile(path,JSON.stringify(items,null,2)+'\n',{flag:'wx'})
    console.log('待人工比對',path)
  }catch(e){console.error(e.message);process.exitCode=1}
}
