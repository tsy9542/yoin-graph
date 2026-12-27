// Two-layer GCN on explicit local votes. S = D^(-1/2) (A + I) D^(-1/2).
export function normalized(nodes){
  const deg=nodes.map(n=>1+n.neighbors.reduce((sum,[,w])=>sum+w,0))
  return nodes.map((n,i)=>[...n.neighbors,[i,1]].map(([j,w])=>[j,w/Math.sqrt(deg[i]*deg[j])]))
}
export const propagate=(S,x)=>Float64Array.from(S,edges=>edges.reduce((s,[j,w])=>s+w*x[j],0))

export function learn(nodes,votes,consent){
  if(!consent)return null
  const all=nodes.map((_,i)=>i)
  const labels=nodes.map(n=>votes[n.id])
  const voted=all.filter(i=>labels[i]===1||labels[i]===-1)
  const pos=voted.filter(i=>labels[i]===1).length, neg=voted.length-pos
  if(Math.min(pos,neg)<2)return null

  // Only voted outputs have a loss. Their neighbors suffice for the hidden
  // layer on this undirected graph. Keep catalog order for identical sums.
  const S=normalized(nodes), n=nodes.length, d=nodes[0].vec.length
  const mark=new Uint8Array(n)
  for(const i of voted)for(const [u] of S[i])mark[u]=1
  const needed=all.filter(i=>mark[i])
  const X=new Float64Array(n*d)
  for(const i of all)for(const [u,g] of S[i]){
    const x=nodes[u].vec
    for(let k=0;k<d;k++)X[i*d+k]+=g*x[k]
  }
  const W=Array.from({length:8},(_,j)=>Float64Array.from({length:d},(_,k)=>Math.sin((k+2)*(j+1)*1.41)*.35))
  const V=Float64Array.from(W,(_,j)=>Math.cos(j*5)*.4)
  const Z=W.map(()=>new Float64Array(n)), H=W.map(()=>new Float64Array(n))
  const error=new Float64Array(n), up=new Float64Array(n), out=new Float64Array(n), grad=new Float64Array(d)

  // Reuse buffers for 80 updates, then score every node once.
  for(let epoch=0;epoch<=80;epoch++){
    const support=epoch===80?all:needed, target=epoch===80?all:voted
    for(let j=0;j<W.length;j++){
      const z=Z[j], h=H[j], row=W[j]
      for(const i of support){
        let sum=0
        for(let k=0;k<d;k++)sum+=X[i*d+k]*row[k]
        z[i]=sum
      }
      for(const i of target){
        let sum=0
        for(const [u,g] of S[i])sum+=g*Math.max(.05*z[u],z[u])
        h[i]=sum
      }
    }
    for(const i of target){
      let sum=0
      for(let j=0;j<W.length;j++)sum+=V[j]*H[j][i]
      out[i]=1/(1+Math.exp(-sum))
    }
    if(epoch===80)break
    for(const i of voted){
      const y=labels[i]===1?1:0
      error[i]=(out[i]-y)/(2*(y?pos:neg))
    }
    for(const i of needed){
      let sum=0
      for(const [u,g] of S[i])sum+=g*error[u]
      up[i]=sum
    }
    for(let j=0;j<W.length;j++){
      grad.fill(0)
      for(const i of needed){
        const delta=up[i]*V[j]*(Z[j][i]>=0?1:.05)
        for(let k=0;k<d;k++)grad[k]+=delta*X[i*d+k]
      }
      for(let k=0;k<d;k++)W[j][k]-=.9*(grad[k]+.001*W[j][k])
      let g=0
      for(const i of voted)g+=error[i]*H[j][i]
      V[j]-=.9*(g+.001*V[j])
    }
  }
  return out
}
