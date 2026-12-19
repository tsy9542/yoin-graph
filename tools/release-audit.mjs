// Report the initial local module tree, excluding the optional worker and guide.
import {readdirSync,readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {catalog} from '../docs/catalog.js'
import {translated} from '../docs/intro.js'
import {news} from '../docs/news.js'
import {positions} from '../docs/map.js'
import {graph} from '../docs/network.js'
const root=new URL('../docs/',import.meta.url)
const seen=new Set()
let bytes=0,gzip=0
function measure(file){
  if(seen.has(file))return
  seen.add(file)
  const data=readFileSync(new URL(file,root))
  bytes+=data.length
  gzip+=gzipSync(data).length
  if(file.endsWith('.js'))for(const [,child] of data.toString().matchAll(/^import .*?from ['"]\.\/([a-z]+\.js)(?:\?v=\d+)?['"]/gm))measure(child)
}
for(const file of ['index.html','style.css','app.js'])measure(file)
const display=[[320,516],[390,560],[420,640],[950,728]].map(([w,h])=>({
  width:w,height:h,includingStart:[1,.75,.5].map(level=>positions(w,h,level).length)
}))
console.log(JSON.stringify({series:catalog.length,edges:graph.edges,communities:graph.communities.length,
  distinctChineseNotes:new Set(catalog.map(w=>w.note)).size,translatedNotes:Object.keys(translated).length,
  news:news.length,newsSeries:new Set(news.flatMap(item=>item.ids)).size,
  fontBytes:readdirSync(new URL('fonts/',root)).filter(x=>x.endsWith('.woff2'))
    .reduce((sum,f)=>sum+readFileSync(new URL('fonts/'+f,root)).length,0),
  initialModules:[...seen],bytes,gzip,display},null,2))
