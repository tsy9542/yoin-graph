// A two-layer graph convolutional network trained ONLY on explicit local votes.
// S = D^(-1/2) (A + I) D^(-1/2). Column vectors use the same S in backprop.
export function normalized(nodes){
  const deg=nodes.map(n=>1+n.neighbors.reduce((sum,[,w])=>sum+w,0))
  return nodes.map((n,i)=>[...n.neighbors,[i,1]].map(([j,w])=>[j,w/Math.sqrt(deg[i]*deg[j])]))
}
export const propagate=(S,x)=>Float64Array.from(S,edges=>edges.reduce((s,[j,w])=>s+w*x[j],0))
const dot=(a,b)=>a.reduce((s,v,k)=>s+v*b[k],0)
const sigmoid=z=>1/(1+Math.exp(-z))
const activation=x=>Math.max(.05*x,x)
const slope=x=>x>=0?1:.05

export function learn(nodes,votes,consent){
  if(!consent)return null
  const pos=[],neg=[]
  nodes.forEach(({id},i)=>{
    if(votes[id]===1)pos.push(i)
    if(votes[id]===-1)neg.push(i)
  })
  if(Math.min(pos.length,neg.length)<2)return null
  const S=normalized(nodes), n=nodes.length, d=nodes[0].vec.length
  const X=Array.from({length:d},(_,k)=>propagate(S,nodes.map(r=>r.vec[k])))
  const features=nodes.map((_,i)=>Float64Array.from(X,x=>x[i]))
  const width=8
  const W=Array.from({length:width},(_,j)=>Float64Array.from({length:d},
    (_,k)=>Math.sin((k+2)*(j+1)*1.41)*.35))
  const V=Float64Array.from(W,(_,j)=>Math.cos(j*5)*.4)
  const Y=[...pos,...neg].map(i=>[i,votes[nodes[i].id]===1?1:0])
  const rates=.9, decay=.001
  let out
  for(let epoch=0;epoch<=80;epoch++){
    const Z=W.map(row=>Float64Array.from(features,x=>dot(x,row)))
    const H=Z.map(z=>propagate(S,z.map(activation)))
    out=Float64Array.from(nodes,(_,i)=>sigmoid(V.reduce((s,v,j)=>s+v*H[j][i],0)))
    if(epoch===80)break
    const error=new Float64Array(n)
    for(const [i,y] of Y)error[i]=(out[i]-y)/(2*(y?pos.length:neg.length))
    const upstream=propagate(S,error)
    for(let j=0;j<width;j++){
      const delta=upstream.map((x,i)=>x*V[j]*slope(Z[j][i]))
      for(let k=0;k<d;k++) W[j][k]-=rates*(dot(delta,X[k])+decay*W[j][k])
      V[j]-=rates*(dot(error,H[j])+decay*V[j])
    }
  }
  return out
}
