import {fields} from './engine.js?v=68'
// The dot product with a centroid equals mean cosine similarity to that class.
// Each vote contributes once, independent of the number of positive votes.
export function affinity(works,votes,consent){
  if(!consent)return null
  const plus=new Map(),minus=new Map(),count=[0,0]
  const weights=[.28,.38,.34]
  for(const w of works){
    const v=votes[w.id]
    if(v!==1&&v!==-1)continue
    const map=v>0?plus:minus
    count[v>0?0:1]++
    for(const key of fields){
      for(const tag of w[key])map.set(tag,(map.get(tag)||0)+1/Math.sqrt(w[key].length))
    }
  }
  if(!count[0]&&!count[1])return null
  return Float64Array.from(works,w=>{
    let delta=0
    fields.forEach((key,i)=>{
      const norm=weights[i]/Math.sqrt(w[key].length)
      for(const tag of w[key])delta+=norm*((plus.get(tag)||0)/(count[0]||1)-(minus.get(tag)||0)/(count[1]||1))
    })
    return Math.max(-1,Math.min(1,delta))
  })
}
export function adjustScore(score,signal,prediction){
  const direction=prediction==null?signal:.7*signal+.3*(2*prediction-1)
  return score+.15*direction*(direction>0?1-score:score)
}

// Build only after consent. Transfer one disposable buffer, never the active
// graph. Each row is a vote, vector, neighbor count, then (index, weight) pairs.
export function trainingInput({nodes,edges},votes){
  const width=nodes[0].vec.length
  const input=new Float64Array(2+nodes.length*(width+2)+4*edges)
  input[0]=nodes.length
  input[1]=width
  let offset=2
  for(const node of nodes){
    input[offset++]=votes[node.id]||0
    input.set(node.vec,offset)
    offset+=width
    input[offset++]=node.neighbors.length
    for(const pair of node.neighbors){
      input[offset++]=pair[0]
      input[offset++]=pair[1]
    }
  }
  if(offset!==input.length)throw new Error('Training graph size mismatch')
  return input
}
