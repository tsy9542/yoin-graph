import {scoreLabel} from './engine.js?v=69'
// A pair can match the mood of either start. The candidate's mood tags
// intersected with the actual evidence cover both without inventing a match.
export function summaryTags(match,lens,focus){
  const {work,shared}=match
  const first=focus&&shared.includes(focus)?[focus]:[]
  if(lens==='mood')first.push(...shared.filter(tag=>work.mood.includes(tag)))
  return first.length?[...new Set([...first,...shared])].slice(0,3):shared.slice(0,3)
}
// Layout uses pixels for hit testing and percentages for drawing the paths.
export function positions(width,height,scale,touch=false){
  if(scale>=1){
    if(width<575)return [[50,49],[25,22],[75,22],[25,76],[75,76],[50,4],[50,95]]
    if(width<805||height<545)return [[50,50],[24,19],[76,19],[19,51],[81,51],[25,81],[75,81],[50,6],[50,94]]
    return [[50,49],[30,24],[69,23],[26,63],[72,65],[50,6],[12,41],[88,42],[50,92],[84,84],[15,84]]
  }
  // A small tablet may have a short viewport. Keep circles apart even there.
  const w=Math.max(240,width*.96), h=Math.max(218,height-220)
  const small=width<575, outer=scale<.75
  const capacities=small?(outer?[9,13,18]:[8,12]):(outer?[16,28,40]:[14,22])
  // On wide touch layouts, approximate equal arc spacing on each ellipse.
  // Two corrections spread the crowded ends without dropping neighbors.
  const skew=touch&&!small?(w-h)/(2*(w+h)):0
  const points=[[50,50]]
  const gap=small||touch?3050:2700
  function overlaps(x,y){
    for(const point of points){
      const dx=(point[0]-x)*w,dy=(point[1]-y)*h
      if(dx*dx+dy*dy<gap*gap)return true
    }
    return false
  }
  capacities.forEach((count,i)=>{
    const radius=(small?.25:.22)+(.455-(small?.25:.22))*i/(capacities.length-1)
    for(let j=0;j<count;j++){
      const base=(j+i*.48)*2*Math.PI/count-Math.PI/2
      let angle=base
      if(skew)for(let step=0;step<2;step++)angle=base+skew*Math.sin(2*angle)
      const x=50+Math.cos(angle)*100*radius,y=50+Math.sin(angle)*100*radius
      if(Math.abs((x-50)*w/100)<(small?64:87)&&Math.abs((y-50)*h/100)<40)continue
      if(overlaps(x,y))continue
      points.push([x,y])
    }
  })
  return points
}
// Relative widths are only comparable within the visible set.
export function thickness(scores,compact){
  // Use the displayed precision and span at least 10 points.
  const points=scores.map(scoreLabel)
  const lo=Math.min(...points), hi=Math.max(...points)
  return score=>{
    const u=hi===lo?.55:.5+(scoreLabel(score)-(hi+lo)/2)/Math.max(10,hi-lo)
    return {width:(compact?.65+2.35*u:1.1+5.6*u).toFixed(2),opacity:(.37+.6*u).toFixed(2)}
  }
}
export function edgesFor(current,near,coords,info,compact){
  const strokes=thickness(near.map(m=>m.score),compact)
  const edges=near.map((m,i)=>[0,i+1,m.score])
  const visible=new Map(current.map((w,i)=>[info(w).i,i]))
  current.forEach((w,i)=>{
    if(!i)return
    for(const [k,weight] of info(w).neighbors){
      const j=visible.get(k)
      if(j>i&&Math.hypot(coords[i][0]-coords[j][0],coords[i][1]-coords[j][1])<=54)edges.push([i,j,weight])
    }
  })
  return edges.map(([a,b,score])=>{
    const [x,y]=coords[a],[u,v]=coords[b]
    const bend=((a+b)%2===0?1:-1)*(compact?.024:.06)
    const cx=(x+u)/2+(v-y)*bend,cy=(y+v)/2-(u-x)*bend
    const paint=a?{width:compact?1:1.5,opacity:.65}:strokes(score)
    return `<path class="${a?'secondary':'primary'}" data-a="${a}" data-b="${b}" d="M${x} ${y}Q${cx} ${cy} ${u} ${v}" vector-effect="non-scaling-stroke" stroke-width="${paint.width}" opacity="${paint.opacity}"/>`
  }).join('')
}
