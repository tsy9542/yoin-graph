// Keep one baseline per event, including for events shared by several works.
// Neither a translation switch nor a check-date-only edit makes news unread.
const version=n=>JSON.stringify([n.type,n.region,n.date,n.end,n.zh,n.ja,n.en,n.source,n.url])
export function watchlist(catalog,events,raw=null){
  const ids=new Set(),read=new Map(),items=new Map(events.map(n=>[n.key,n]))
  const relevant=n=>n.ids.some(id=>ids.has(id))
  try{
    const state=JSON.parse(raw)
    if(Array.isArray(state?.ids))for(const id of state.ids)if(catalog.has(id))ids.add(id)
    if(Array.isArray(state?.read))for(const pair of state.read){
      if(!Array.isArray(pair))continue
      const [key,v]=pair,n=items.get(key)
      if(n&&relevant(n)&&typeof v==='string'&&v.length<=4096)read.set(key,v)
    }
  }catch{/* Malformed local data is discarded. */}
  function follow(id,on){
    if(!catalog.has(id)||ids.has(id)===on)return
    if(on){
      for(const n of events)if(n.ids.includes(id)&&!relevant(n))read.set(n.key,version(n))
      ids.add(id)
    }else{
      ids.delete(id)
      for(const key of read.keys())if(!relevant(items.get(key)))read.delete(key)
    }
  }
  function changes(){
    const out=new Map()
    for(const n of events){
      if(!relevant(n))continue
      const prior=read.get(n.key)
      if(prior===version(n))continue
      let label=n.type==='cancelled'?'cancelled':prior?'updated':'new'
      let previous=''
      if(prior&&label==='updated'){
        try{
          const [,region,date,end]=JSON.parse(prior)
          if(region===n.region&&(date!==n.date||end!==n.end)&&
             /^\d{4}(-\d{2}){0,2}$/.test(date)&&(!end||/^\d{4}-\d{2}-\d{2}$/.test(end))){
            label='moved';previous=date+(end?' – '+end:'')
          }
        }catch{/* An invalid old date never enters markup. */}
      }
      out.set(n.key,{label,previous})
    }
    return out
  }
  function mark(keys){
    for(const key of keys){
      const n=items.get(key)
      if(n&&relevant(n))read.set(key,version(n))
    }
  }
  return {ids,follow,changes,mark,serialize:()=>JSON.stringify({ids:[...ids],read:[...read]})}
}

// Keep the v2 format. Apply an explicit intent to the latest list inside the
// lock, never a stale snapshot from another tab. A denied write stays local.
export const libraryKey='yoin.v2'
export function library(byId,data,refresh,onError,locks){
  const fields=['saved','seen','history']
  let pending=0,local=false
  function read(){
    const raw=localStorage.getItem(libraryKey)??localStorage.getItem('yoin.v1')
    let parsed
    try{parsed=JSON.parse(raw)}catch{return null}
    const lists={}
    for(const k of fields){
      const ids=Array.isArray(parsed?.[k])?parsed[k]:[]
      lists[k]=[...new Set(ids.filter(id=>byId.has(id)))].slice(0,k==='history'?24:byId.size)
    }
    return lists
  }
  function fail(){local=true;onError()}
  function sync(){
    if(local||pending)return
    let lists
    try{lists=read()}catch{return fail()}
    if(!lists)return fail()
    const changed=fields.filter(k=>lists[k].join()!==data[k].join())
    Object.assign(data,lists)
    if(changed.length)refresh(changed)
  }
  function change(field,id,on=true){
    if(!fields.includes(field)||!(byId.has(id)||field==='history'&&id==null))return
    function apply(lists){
      if(id==null){lists.history=[];return}
      const rest=lists[field].filter(v=>v!==id)
      lists[field]=on?[id,...rest]:rest
      if(field==='history')lists.history.length=Math.min(24,lists.history.length)
    }
    apply(data)
    if(local)return
    pending++
    function write(){
      try{
        if(local)return
        const lists=read()
        if(!lists)return fail()
        apply(lists)
        const raw=JSON.stringify(lists)
        if(localStorage.getItem(libraryKey)!==raw)localStorage.setItem(libraryKey,raw)
        localStorage.removeItem('yoin.v1')
      }catch{fail()}
    }
    function done(){pending--;sync()}
    try{if(locks)return locks.request(libraryKey,write).catch(write).then(done)}catch{/* No lock access. */}
    write();done()
  }
  try{
    const lists=read()
    if(lists)Object.assign(data,lists)
    else fail()
  }catch{fail()}
  return {sync,change}
}
