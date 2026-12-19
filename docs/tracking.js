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
