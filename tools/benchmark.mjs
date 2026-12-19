import {catalog} from '../docs/catalog.js'
import {discover} from '../docs/discover.js'
const samples=[]
for(let i=0;i<110;i++) {
  for(const seed of catalog) {
    const start=performance.now()
    discover(seed)
    if(i>=10)samples.push(performance.now()-start)
  }
}
samples.sort((a,b)=>a-b)
console.log({node:process.version,series:catalog.length,queries:samples.length,
  medianMs:samples[Math.floor(samples.length*.5)],p95Ms:samples[Math.floor(samples.length*.95)]})
