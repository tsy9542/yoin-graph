import {learn} from './preference.js?v=68'

// Decode the dedicated buffer produced by trainingInput. Keep vectors as
// views into that buffer and votes aligned to the original catalog order.
self.onmessage=({data})=>{
  if(!data.consent)return self.postMessage(null)
  const {input}=data, size=input[0], width=input[1], nodes=[], votes=[]
  let offset=2
  for(let id=0;id<size;id++){
    votes.push(input[offset++])
    const vec=input.subarray(offset,offset+width)
    offset+=width
    const count=input[offset++], neighbors=[]
    for(let j=0;j<count;j++)neighbors.push([input[offset++],input[offset++]])
    nodes.push({id,vec,neighbors})
  }
  if(offset!==input.length)throw new Error('Incomplete training graph')
  const scores=learn(nodes,votes,true)
  self.postMessage(scores,scores?[scores.buffer]:[])
}
