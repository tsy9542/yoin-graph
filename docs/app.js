import {official,validOfficial} from './sources.js'
import {catalog} from './catalog.js'
import {compare,tags,scoreLabel} from './engine.js'
import {providers,refsFor,reviewed} from './references.js'
import {discover,info,route,index,bridges,groupName,search} from './discover.js'
import {graph} from './network.js'
import {icon} from './icons.js'

const $=q=>document.querySelector(q)
const surface=$('#surface'), detail=$('#detail'), modal=$('#modal'), pop=$('#choices')
const {byId,find}=index
const mobile=matchMedia('(max-width: 800px)')
const touchLayout=matchMedia('(max-width: 800px), (pointer: coarse)')
let editing=false, start=null
function adjust(on){
  editing=on&&touchLayout.matches
  start=null
  $('#workspace').classList.toggle('editing',editing)
  $('.adjust').setAttribute('aria-expanded',String(editing))
  $('.adjust span').textContent=editing?'完成':'調整視野'
  if(!editing)resetView()
}
touchLayout.addEventListener('change',()=>adjust(false))
const html=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const lenses={balanced:'綜合',mood:'氛圍',semantic:'語意',bridge:'跨社群'}
const key='yoin.v2', prefKey='yoin.preference.v1'
let seed,second,active,mode='graph',media='',focus='',lens='balanced',omit=false
let results=[],scale=1,dx=0,dy=0,messageTimer,libraryTab='saved',volatile=false
let worker=null,personal=null,learning=false,failed=false
const data={saved:[],seen:[],history:[],consent:false,votes:{}}
// Project pages under the same origin share browser storage. Treat every field
// as untrusted. Never accept code, free text, URLs or model weights from it.
try{
  const saved=JSON.parse(localStorage.getItem(key)||localStorage.getItem('yoin.v1')||'{}')
  for(const k of ['saved','seen','history'])if(Array.isArray(saved[k]))
    data[k]=[...new Set(saved[k].filter(id=>byId.has(id)))].slice(0,k==='history'?24:catalog.length)
  readPreferences(localStorage.getItem(prefKey))
}catch{volatile=true}
function readPreferences(raw){
  data.consent=false;data.votes={}
  try{
    const saved=JSON.parse(raw||'{}')
    if(saved?.consent!==true)return
    data.consent=true
    for(const {id} of catalog)if([1,-1].includes(saved.votes?.[id]))data.votes[id]=saved.votes[id]
  }catch{volatile=true}
}
function persist(){
  try{
    const {saved,seen,history}=data
    localStorage.setItem(key,JSON.stringify({saved,seen,history}))
    localStorage.removeItem('yoin.v1')
  }catch{volatile=true}
}
// A bookmark in another tab must never write back revoked preferences.
function persistPreferences(){
  try{
    if(!data.consent)localStorage.removeItem(prefKey)
    else localStorage.setItem(prefKey,JSON.stringify({consent:true,votes:data.votes}))
  }catch{
    volatile=true
    toast(data.consent?'偏好只用於這次瀏覽':'已停止學習。無法確認刪除，請清除此網站的儲存空間。')
  }
}
function syncPreferences(){
  let raw
  try{raw=localStorage.getItem(prefKey)}catch{return}
  readPreferences(raw)
  train();render()
  if(modal.open&&modal.classList.contains('settingsDialog'))preferences()
}
window.addEventListener('storage',e=>{if(e.key===prefKey||e.key===null)syncPreferences()})
window.addEventListener('pageshow',e=>{if(e.persisted)syncPreferences()})
function remember(){
  data.history=[seed.id,...data.history.filter(id=>id!==seed.id)].slice(0,24)
  persist()
}
function tally(){
  const v=Object.values(data.votes)
  return [v.filter(x=>x===1).length,v.filter(x=>x===-1).length]
}
function train(){
  worker?.terminate();worker=null;personal=null;learning=false;failed=false
  if(!data.consent||Math.min(...tally())<2)return
  const finish=(scores,problem)=>{
    personal=scores;learning=false;failed=problem
    worker?.terminate();worker=null
    const top=detail.scrollTop
    render();detail.scrollTop=top
    if(modal.open&&modal.classList.contains('settingsDialog'))preferences()
  }
  try{
    learning=true
    const task=new Worker(new URL('./train.js',import.meta.url),{type:'module'})
    worker=task
    task.onmessage=e=>{if(worker===task)finish(e.data,false)}
    task.onerror=()=>{if(worker===task)finish(null,true)}
    task.postMessage({votes:data.votes,consent:data.consent})
  }catch{finish(null,true)}
}
function prefsState(){
  const [yes,no]=tally()
  if(!data.consent)return '個人化已關閉'
  if(failed)return '模型未能啟動，使用原始排序'
  if(learning)return '正在本機學習偏好'
  return personal?'已套用個人化排序':'還需 '+Math.max(0,2-yes)+' 個喜歡、'+Math.max(0,2-no)+' 個不感興趣'
}
function toast(text){
  $('#toast').textContent=text
  $('#toast').classList.add('show')
  clearTimeout(messageTimer)
  messageTimer=setTimeout(()=>$('#toast').classList.remove('show'),2400)
}
function symbol(action,name,label){
  return `<button data-act="${action}" class="symbol" title="${label}" aria-label="${label}">${icon(name)}</button>`
}
function flag(w,key){
  const on=data[key].includes(w.id)
  const label=key==='saved'?(on?'取消收藏':'加入收藏'):(on?'取消看過':'標為看過')
  return `<button class="flag" data-id="${w.id}" data-act="${key}" title="${label}" aria-pressed="${on}" aria-label="${label} ${html(w.title)}">${icon(key==='saved'?'bookmark':'eye')}</button>`
}
const dot=w=>`<span class="dot g${info(w).group}" aria-hidden="true"></span>`
function row(w,match=null,action='go',withMark=false,description=''){
  const label=description||(match?(match.shared.length?match.shared.slice(0,3).join(' · '):'標籤與短評的語意相近'):w.media.join('・')+'　'+w.genre.join(' · '))
  return `<div class="row">
    <button class="entry" data-act="${action}" data-id="${w.id}">${dot(w)}
      <span class="entryText"><b>${html(w.title)}</b><small>${html(label)}</small></span>
      ${match?`<span class="score" title="排序分數，滿分 100">${scoreLabel(match.score)}<small> 分</small></span>`:''}
    </button>${withMark?flag(w,libraryTab):''}</div>`
}
function resetView(){scale=1;dx=dy=0;moveView()}
function moveView(){
  surface.classList.toggle('magnified',scale>1)
  const plane=$('#plane')
  if(!plane)return
  const slack=touchLayout.matches?1:.55
  const maxX=surface.clientWidth*Math.max(0,scale-slack)/2,maxY=(touchLayout.matches?plane.clientHeight+38:surface.clientHeight)*Math.max(0,scale-slack)/2
  dx=Math.max(-maxX,Math.min(maxX,dx));dy=Math.max(-maxY,Math.min(maxY,dy))
  plane.style.transform=`translate(${dx}px,${dy}px) scale(${scale})`
  $('[data-act="minus"]').disabled=scale<=.75
  $('[data-act="plus"]').disabled=scale>=2
}
function layout(){
  const w=surface.clientWidth,h=surface.clientHeight
  if(w<575)return [[50,49],[25,22],[75,22],[25,76],[75,76],[50,4],[50,95]]
  if(w<805||h<545)return [[50,50],[24,19],[76,19],[19,51],[81,51],[25,81],[75,81],[50,6],[50,94]]
  return [[50,49],[30,24],[69,23],[26,63],[72,65],[50,6],[12,41],[88,42],[50,92],[84,84],[15,84]]
}
function node(w,i,m){
  const label=i?'排序分數 '+scoreLabel(m.score):'探索起點'
  const text=`<span>${html(w.title)}</span>`
  const pair=i===0&&second
  return `<button class="node g${info(w).group} ${i?'':'seed'}" data-act="inspect" data-id="${w.id}" data-n="${i}" aria-label="${html(w.title)}${pair?' 與 '+html(second.title):''}，${label}" title="${html(w.title)}｜${label}">
    ${i?dot(w):''}<span class="nodeLabel">${text}${pair?`<span>＋ ${html(second.title)}</span>`:''}</span>
  </button>`
}
function drawGraph(){
  const coords=layout(),near=results.slice(0,coords.length-1)
  if(!near.length){surface.innerHTML=empty();$('#graphFoot').hidden=true;return}
  const current=[seed,...near.map(m=>m.work)]
  const edges=near.map((m,i)=>[0,i+1,m.score])
  for(let i=1;i<current.length;i++)for(let j=i+1;j<current.length;j++){
    const [x,y]=coords[i],[u,v]=coords[j]
    if(Math.hypot(x-u,y-v)>54)continue
    const link=info(current[i]).neighbors.find(([k])=>k===info(current[j]).i)
    if(link)edges.push([i,j,link[1]])
  }
  const lines=edges.map(([a,b,score])=>{
    const [x,y]=coords[a],[u,v]=coords[b]
    const bend=(a+b)%2===0?.06:-.06
    const cx=(x+u)/2+(v-y)*bend, cy=(y+v)/2-(u-x)*bend
    return `<path class="${a===0?'primary':'secondary'}" data-a="${a}" data-b="${b}" d="M${x} ${y}Q${cx} ${cy} ${u} ${v}" vector-effect="non-scaling-stroke" stroke-width="${a===0?.55+score*3:.8+score}"/>`
  })
  surface.innerHTML=`<div id="plane"><svg class="links" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">${lines.join('')}</svg>
    ${current.map((w,i)=>node(w,i,near[i-1])).join('')}</div>`
  surface.querySelectorAll('.node').forEach((el,i)=>{
    el.style.left=coords[i][0]+'%';el.style.top=coords[i][1]+'%'
  })
  markSelection();moveView()
}
function markSelection(){
  const preview=mobile.matches&&mode==='graph'&&seed!==active
  $('.peek').hidden=!preview
  $('.peek span').textContent=preview?'查看 '+active.title:''
  $('.legend').hidden=preview
  surface.querySelectorAll('[data-act="inspect"]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.id===active.id)))
}
function emphasize(i){
  surface.querySelectorAll('.links path').forEach(p=>{
    const hit=p.dataset.a===i||p.dataset.b===i
    p.classList.toggle('faint',!!i&&!hit);p.classList.toggle('strong',!!i&&hit)
  })
}
function empty(){
  return '<div class="empty"><b>沒有符合的作品</b><p>試試其他角度，或放寬篩選條件。</p><button class="primaryBtn" data-act="reset">清除篩選與角度</button></div>'
}
const seedLabel=()=>[seed,second].filter(Boolean).map(w=>'《'+html(w.title)+'》').join('與')
function drawList(){
  surface.innerHTML=results.length?`<div class="listing"><h2>${seedLabel()}的推薦</h2><p class="muted">共 ${results.length} 部，依${lenses[lens]}分數排序</p>
    <div class="listGrid"></div></div>`:empty()
  if(results.length)paged($('.listGrid'),results,m=>row(m.work,m,'inspect'),'')
  markSelection()
}
function chips(){
  return tags(seed).map(t=>`<button data-act="focus" data-id="${html(t)}" aria-pressed="${t===focus}">${html(t)}</button>`).join('')
}
function renderFilters(){
  const count=Number(!!media)+Number(omit)+Number(!!focus)
  $('#filterLabel').textContent=count?'篩選 ('+count+')':'篩選'
  $('.filters').classList.toggle('applied',count>0)
  $('#lenses').innerHTML=Object.entries(lenses).map(([id,label])=>`<button data-act="lens" data-id="${id}" aria-pressed="${lens===id}">${label}</button>`).join('')
  pop.innerHTML=`<div class="between"><b>作品篩選</b><button data-act="reset" class="textBtn">清除</button></div>
    <p>媒體類型</p><div class="media">${['','動畫','漫畫'].map(k=>`<button data-act="media" data-id="${k}" aria-pressed="${k===media}">${k||'全部'}</button>`).join('')}</div>
    <p>保留第一部的一個元素</p><div class="tags">${chips()}</div>
    <label><input type="checkbox" id="omit" ${omit?'checked':''}> 隱藏看過的作品</label>
    <button class="primaryBtn" data-act="filter">查看 ${results.length} 部作品</button>`
}
function voteBar(w){
  return `<div class="voteBar">${[1,-1].map(v=>`<button class="vote" data-act="${v===1?'like':'skip'}" data-id="${w.id}" aria-label="${v===1?'喜歡':'不感興趣'} ${html(w.title)}" aria-pressed="${data.votes[w.id]===v}">${v===1?'喜歡':'不感興趣'}</button>`).join('')}</div>`
}
function analysis(w){
  const n=info(w)
  return `<div class="metaLine"><button class="groupName" data-act="group" data-id="${n.group}">${dot(w)}${html(groupName(n.group))}</button>
    <button class="textBtn" data-act="stats" data-id="${w.id}">橋接排名 #${bridges.indexOf(w)+1}</button></div>`
}
function compareText(m,w){
  const evidence=(a,e)=>`<section class="evidence"><b>與《${html(a.title)}》</b>
    <p>${e.shared.length?'共同元素為'+html(e.shared.join('、'))+'。':'沒有相同標籤，短評與標籤的語意向量接近。'}</p>
    <small>標籤 ${scoreLabel(e.score)}　氛圍 ${scoreLabel(e.mood)}　語意 ${scoreLabel(e.meaning)}</small></section>`
  const extras=tags(w).filter(t=>!m.shared.includes(t))
  return `<div class="compare">${evidence(seed,m.first)}${second?evidence(second,m.other):''}
    ${extras.length?`<p>這部還有${html(extras.slice(0,3).join('、'))}的元素。</p>`:''}
    ${lens==='bridge'?`<p>跨社群分數包含介數中心性，全站排名第 ${bridges.indexOf(w)+1}。</p>`:''}
    </div><button class="primaryBtn" data-act="go" data-id="${w.id}">${icon('graph')}從這部繼續探索</button>
    <button class="outlineBtn" data-act="add" data-id="${w.id}">${second?'換成第二部':'和起點一起找'}</button>`
}
function officialLink(w){
  const url=official.get(w.id)
  return validOfficial(url)?`<a href="${html(url)}" target="_blank" rel="noopener noreferrer">作品資料 ↗</a>`:''
}
function sourceLinks(w){
  const sources=refsFor(w)
  if(!sources.length)return ''
  return `<nav class="sourceLinks" aria-label="系列相關來源"><span>來源</span>${sources.map(p=>
    `<a href="${html(p.links[w.id])}" target="_blank" rel="noopener noreferrer" title="${html(p.role)} · 可能僅涵蓋部分版本或季別">${html(p.label)} ↗</a>`
  ).join('')}</nav>`
}
function renderDetail(){
  const w=active,isRoot=w===seed,m=results.find(m=>m.work===w)
  const wtitle=html(w.title)
  detail.innerHTML=`<div class="between detailHead"><strong>${icon(isRoot?'pin':'graph')}${isRoot?(second?'雙作品交集':'探索起點'):'關聯作品'}</strong>
    <div class="actions"><button class="textBtn backMap" data-act="backMap">回到${mode==="graph"?"圖上":"清單"}</button>
    ${isRoot?symbol('history','history','探索紀錄'):'<button class="textBtn" data-act="root">回到起點</button>'}
    ${symbol('share','link','複製作品連結')}</div></div>
    <div class="between titleRow"><h1>${wtitle}</h1><div class="flags">${flag(w,'seen')}${flag(w,'saved')}</div></div>
    ${w.original!==w.title?`<div class="original" lang="ja">${html(w.original)}</div>`:''}
    <div class="formats">${w.media.map(t=>`<span>${t}</span>`).join('')}${m?`<strong>排序 ${scoreLabel(m.score)} 分</strong>`:''}
    ${officialLink(w)}</div>
    ${sourceLinks(w)}
    ${analysis(w)}
    ${isRoot&&second?`<div class="second"><div class="between"><button data-act="swap" title="交換起點">＋ ${html(second.title)}</button>${symbol('unpair','close','移除第二部')}</div>
    <div class="between"><button class="textBtn" data-act="pair">更換第二部</button><button class="textBtn" data-act="path">查看最短路徑</button></div></div>`:`<p class="note">${html(w.note)}</p>`}
    ${isRoot?`${second?'':'<button class="outlineBtn" data-act="pair">'+icon('plus')+'加入第二部，找共同推薦</button>'}
      <p class="choose">想延續${second?'第一部的':''}哪個元素？</p><div class="tags rootTags">${chips()}</div>`:compareText(m,w)}
    <div class="prefs">${data.consent?voteBar(w):''}<button class="textBtn" data-act="preferences">${data.consent?prefsState():'設定個人偏好'}</button></div>
    <section class="more">
      <div class="between"><h2>${icon('spark')}${second?'共同推薦':lens==='bridge'?'跨社群推薦':'相似作品'}</h2><button class="textBtn" data-act="view" data-id="list">查看全部 (${results.length})</button></div>
      ${results.filter(m=>m.work!==w).slice(0,6).map(m=>row(m.work,m,'inspect')).join('')||'<p>沒有其他作品，試著調整篩選。</p>'}
    </section>
    <button class="credits" data-act="about">排序方法、資料與授權</button>`
  detail.scrollTop=0
}
function render(){
  results=discover(seed,{second,lens,focus,media,personal,omit:new Set(omit?data.seen:[])})
  if(!results.some(m=>m.work===active))active=seed
  document.title=seed.title+(second?' × '+second.title:'')+' · 餘韻 Yoin'
  document.querySelectorAll('.switch button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.id===mode)))
  $('#workspace').classList.toggle('list',mode==='list')
  $('#graphFoot').hidden=mode!=='graph'
  renderFilters()
  if(mode==='graph')drawGraph()
  else drawList()
  renderDetail()
}
function fragment(a,b){return '#'+a.id+(b?'+'+b.id:'')}
function navigate(a,b=null,push=true){
  if(!a)return
  if(modal.open)modal.close()
  seed=active=a;second=b&&a!==b?b:null
  mode='graph';focus=''
  if(push&&location.hash!==fragment(seed,second))history.pushState(null,'',fragment(seed,second))
  remember();adjust(false);render()
  if(mobile.matches)window.scrollTo({top:0,behavior:'instant'})
}
function restore(){
  const [a,b]=location.hash.slice(1,80).split('+')
  const w=byId.get(a)||catalog[0],v=byId.has(a)&&b!==a?byId.get(b)||null:null
  if(w!==seed||v!==second)navigate(w,v,false)
}
function inspect(w){
  if(!w)return
  active=w;markSelection();renderDetail()
  if(mobile.matches&&mode==='list')actions.details()
}
function toggleFilters(show){
  pop.hidden=!show
  $('.filters').setAttribute('aria-expanded',String(show))
}
function changeFilters(){
  active=seed;adjust(false);render();surface.scrollTop=0
}
function toggleMark(key,w){
  const before=data[key].includes(w.id)
  data[key]=before?data[key].filter(id=>id!==w.id):[w.id,...data[key]]
  persist()
  if(omit&&key==='seen')render()
  else detail.querySelectorAll(`[data-act="${key}"][data-id="${w.id}"]`).forEach(el=>el.outerHTML=flag(w,key))
  if(modal.open)openLibrary(key)
  toast((key==='saved'?(before?'已取消收藏':'已加入收藏'):(before?'已取消看過':'已標為看過'))+(volatile?'（僅限本次瀏覽）':''))
}
function openDialog(title,body,cls=''){
  modal.className=cls
  modal.innerHTML=`<div class="between modalTitle"><h2 id="modalTitle">${html(title)}</h2>${symbol('close','close','關閉')}</div>${body}`
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
// Keep a bounded number of rows in the initial dialog. Appending keeps the
// existing scroll position. Move focus to the first new action for keyboards.
function paged(list,items,template,empty,initial=36){
  list.replaceChildren()
  if(!items.length){list.textContent=empty;return}
  let shown=0
  function append(count,focus=false){
    const end=Math.min(shown+count,items.length)
    const start=list.children.length
    list.insertAdjacentHTML('beforeend',items.slice(shown,end).map(template).join(''))
    shown=end
    if(shown<items.length){
      const more=document.createElement('button')
      more.className='outlineBtn loadMore'
      more.textContent='顯示更多（還有 '+(items.length-shown)+' 部）'
      more.addEventListener('click',()=>{more.remove();append(36,true)})
      list.append(more)
    }
    if(focus)list.children[start]?.querySelector('button')?.focus({preventScroll:true})
  }
  append(initial)
  list.scrollTop=0
}
function openSearch(pair=false){
  const roles=[...new Set(providers.map(p=>p.role))]
  openDialog(pair?'和《'+seed.title+'》一起找':'從哪部作品出發？',`
    <label class="searchField">${icon('search')}<input type="search" id="query" maxlength="80" placeholder="試試「愚者之夜」或「Netflix 科幻」" aria-label="搜尋作品"></label>
    <div class="sourceFilters">
      <select id="sourceChoice" aria-label="篩選來源"><option value="">所有來源</option>${roles.map(role=>
        `<optgroup label="${html(role)}">${providers.filter(p=>p.role===role).map(p=>
          `<option value="${p.key}">${html(p.label)}（${Object.keys(p.links).length}）</option>`).join('')}</optgroup>`).join('')}</select>
      <select id="kindChoice" aria-label="篩選作品類型"><option value="">動畫與漫畫</option><option>動畫</option><option>漫畫</option></select>
    </div>
    <p id="hits" class="muted" aria-live="polite"></p><div id="matches"></div>`,'searchDialog')
  const input=$('#query'),source=$('#sourceChoice'),kind=$('#kindChoice')
  const update=()=>{
    const found=search(input.value,{source:source.value,kind:kind.value,exclude:pair?seed:null})
    const hint=kind.value==='漫畫'&&providers.find(p=>p.key===source.value)?.role==='串流平台'
      ?'同系列有漫畫，平台連結僅供查核動畫':'來源依系列整理，供應以各平台為準'
    $('#hits').textContent=found.length+' 個系列 · '+hint
    paged($('#matches'),found,w=>{
      const labels=refsFor(w).map(p=>p.label)
      const description=[w.year,w.media.join('・'),w.genre.join(' · '),labels.join(' · ')].filter(Boolean).join('　')
      return row(w,null,pair?'add':'go',false,description)
    },'找不到作品，試試較短的片名、原名，或改選所有來源。')
  }
  source.addEventListener('change',update)
  kind.addEventListener('change',update)
  input.addEventListener('input',update)
  input.addEventListener('keydown',e=>{
    if(e.isComposing)return
    if(e.key==='Enter'){e.preventDefault();$('#matches button')?.click()}
    if(e.key==='ArrowDown'){e.preventDefault();$('#matches button')?.focus()}
  })
  update();input.focus({preventScroll:true})
}
function openLibrary(tab='saved'){
  libraryTab=tab
  const tabs={saved:'我的收藏',seen:'看過的作品',history:'探索紀錄'}
  const list=data[tab]
  openDialog('我的片單',`<div class="libraryTabs">${Object.entries(tabs).map(([k,v])=>`<button data-act="tab" data-id="${k}" aria-pressed="${k===tab}">${v}</button>`).join('')}</div>
    <p class="muted">${volatile?'目前只保留在這個分頁。':'只保存在這個瀏覽器。'}${tab==='history'?'顯示最近 24 部作為起點的作品。':''}</p>
    <div class="libraryList"></div>
    <div class="between"><button data-act="preferences" class="textBtn">個人偏好</button>
    ${tab==='history'&&list.length?'<button data-act="clearHistory" class="textBtn">清除探索紀錄</button>':''}</div>`)
  paged($('.libraryList'),list,id=>row(byId.get(id),null,'go',tab!=='history'),'還沒有作品。用書籤收藏，或點眼睛標記看過。')
}
function groups(){
  openDialog('作品社群',`<p class="muted">${catalog.length} 個系列，${graph.edges} 條連線。點選社群，從最常一起出現的故事元素找到下一部作品。</p>
    <div class="groupGrid">${graph.communities.map((g,i)=>`<button class="groupCard g${i}" data-act="group" data-id="${i}"><b><span class="dot"></span>${html(groupName(i))}</b><small>${g.size} 部 · ${html(g.labels.slice(2).join('、'))}</small></button>`).join('')}</div>
    <h3>串起不同作品的橋梁</h3><p class="muted">依全圖介數中心性排名。點選可查看連到哪些作品。</p>
    ${bridges.slice(0,5).map((w,i)=>row(w,null,'stats',false,'第 '+(i+1)+' 名 · '+groupName(info(w).group))).join('')}`)
}
function group(i){
  const subset=bridges.filter(w=>info(w).group===Number(i))
  openDialog(groupName(i),`<button class="textBtn" data-act="groups">所有社群</button>
    <p class="muted">${subset.length} 部 · 依橋接排名排列。選擇作品作為新起點。</p>${subset.map(w=>row(w)).join('')}`)
}
function stats(id){
  const w=byId.get(id), n=info(w), neighbors=n.neighbors.map(([j])=>catalog[j])
  const cross=neighbors.filter(b=>info(b).group!==n.group)
  openDialog(w.title+'的網絡位置',`<button class="textBtn" data-act="groups">所有社群</button>
    <p class="note">介數中心性（betweenness centrality）為 ${n.central.toFixed(4)}，全站排名第 ${bridges.indexOf(w)+1}。計算方式是看其他作品兩兩相連的最短路徑，有多大比例經過這一部。</p>
    <p class="muted">共 ${neighbors.length} 個直接鄰居，其中 ${cross.length} 個來自其他社群。排名會隨選集與連線規則改變。</p>
    <button class="primaryBtn" data-act="go" data-id="${id}">從這部出發</button>
    ${[...cross,...neighbors.filter(b=>!cross.includes(b))].map(b=>row(b,null,'go',false,groupName(info(b).group))).join('')}`)
}
function path(){
  const series=route(seed,second)
  openDialog('兩部作品之間的路徑',series.length?`<p class="muted">全站關聯網絡中相隔 ${series.length-1} 步。若有多條等長路徑，這裡顯示其中一條。</p>
    ${series.map((w,i)=>(i?`<p class="via">共同元素 · ${html(compare(series[i-1],w).shared.join('、'))}</p>`:'')+row(w)).join('')}`:'兩部作品所在的群組沒有連通路徑。')
}
function preferences(){
  const top=$('.ratingList')?.scrollTop||0
  const previous=$('.ratingList')?.querySelectorAll('.rating').length||36
  const q=$('#voteQuery')?.value||''
  openDialog('個人偏好',`<p class="muted">只用你明確選的「喜歡」和「不感興趣」訓練本機圖神經網路。各兩部後，偏好占排序 15%。關閉會清除偏好，收藏和看過不受影響。</p>
    <p class="muted">不傳送偏好。此網域的其他網頁也可能讀取同源儲存，請勿在共用裝置保存私密資訊。</p>
    <button class="outlineBtn" data-act="consent">${data.consent?'關閉並清除偏好':'同意在本機學習我的偏好'}</button>
    ${data.consent?`<p class="muted" role="status">${prefsState()}${volatile?' · 僅限這次瀏覽':''}</p>
    <label class="searchField">${icon('search')}<input type="search" id="voteQuery" maxlength="70" placeholder="搜尋想評價的作品" aria-label="搜尋想評價的作品"></label><div class="ratingList"></div>`:''}`,'settingsDialog')
  if(!data.consent)return
  const field=$('#voteQuery'), list=$('.ratingList')
  const update=()=>paged(list,find(field.value),w=>`<div class="rating"><b>${html(w.title)}</b>${voteBar(w)}</div>`,'沒有符合的作品',field.value===q?previous:36)
  field.value=q;field.addEventListener('input',update);update();list.scrollTop=top
}
function vote(id,value){
  if(!data.consent||!byId.has(id))return
  if(data.votes[id]===value)delete data.votes[id]
  else data.votes[id]=value
  persistPreferences();train();render()
  if(modal.open)preferences()
}
function about(){
  openDialog('關於餘韻 Yoin',`<article>
    <h3>喜歡一部作品的哪一點？</h3>
    <p>搜尋片名、原名、主題或來源。延伸目錄還能搜尋放送年與形式，例如「2018 電視動畫」。可用空格組合條件，例如「Netflix 科幻」，也能篩選串流平台、出版社、動畫公司或發行單位。點文字節點比較作品。按「加入第二部」找同時符合兩部的推薦。點起點標籤可保留一個元素。按 / 搜尋，Esc 關閉視窗。</p>
    <p>手機上下滑動可以捲頁。選節點後，按圖下方的「查看」閱讀詳情。需要放大時按「調整視野」，按「完成」回到原本比例。</p>
    <h3>怎麼解讀這張圖？</h3>
    <p>藍線連到這次的推薦，線越粗，排序分數越高。灰色虛線是推薦之間的部分全站鄰接關係。為避免標題重疊，位置採固定排列。色點代表全站社群，可按下方圖例查看。</p>
    <p>綜合分數採用 75% 標籤相似度與 25% 潛在語意分析（LSA）。氛圍模式另加重情緒標籤，語意模式提高短評與標籤向量的比重。延伸目錄的標籤較少，比對分數會打折。兩部都有放送年份時，同分優先顯示年份相近的作品。雙作品使用調和平均數，跨社群模式加入介數中心性。分數反映編目規則，不能當作觀眾評分或喜歡機率。</p>
    <h3>資料與隱私</h3>
    <p>本站選錄 ${catalog.length} 個系列，版本合併，分類與短評含主觀判斷。片名只用於識別，權利歸各自權利人。本站未提供內頁、圖像或影音，與出版社和製作單位無隸屬關係。</p>
    <p>延伸目錄選用 <a href="https://github.com/bangumi-data/bangumi-data/tree/111b53de5a5848552bb87ee8cd3f5229317e5fd4" target="_blank" rel="noopener noreferrer">bangumi-data 貢獻者的放送資料</a>（<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>），經篩選、轉繁體及合併。部分譯名與台灣版不同。漫畫標記與題材為本站整理，巴哈姆特作品庫收錄不代表動畫瘋已上架。</p>
    <p>來源索引整理於 ${reviewed}。部分連結對應單集、特定版本、書籍或公司目錄，僅表示該系列有相關紀錄。動畫和漫畫共用一個節點，平台連結可能只對應動畫。各地上架時間、可觀看季別與獨家權利請向平台確認。</p>
    <p>搜尋、收藏、看過、最近起點與選用的偏好訓練都在瀏覽器內。本站程式不傳送這些紀錄。同一網域下的其他專案可能存取同源儲存。造訪網站或另開外部連結仍會向各主機發出請求。分享連結只帶作品代號。</p>
    <p><a href="https://github.com/tsy9542/yoin-graph" target="_blank" rel="noopener noreferrer">技術與授權說明</a>　<a href="https://github.com/tsy9542/yoin-graph/issues" target="_blank" rel="noopener noreferrer">勘誤與權利聯繫</a></p>
  </article>`)
}
async function share(){
  const url=new URL(location.href)
  url.hash=active===seed?fragment(seed,second):fragment(active)
  url.search=''
  try{await navigator.clipboard.writeText(url.href);toast('已複製探索連結')}
  catch{openDialog('複製作品連結','<input id="permalink" aria-label="作品連結" readonly>');$('#permalink').value=url.href;$('#permalink').select()}
}
const actions={
  home:()=>{media='';omit=false;lens='balanced';navigate(catalog[0])},
  go:id=>navigate(byId.get(id)),inspect:id=>inspect(byId.get(id)),root:()=>inspect(seed),
  backMap:()=>window.scrollTo({top:0,behavior:'instant'}),
  shuffle:()=>navigate(catalog.filter(w=>w!==seed)[Math.floor(Math.random()*(catalog.length-1))]),
  view:id=>{
    if(mode!==id){adjust(false);mode=id;render()}
    surface.scrollTop=0
    if(mobile.matches)window.scrollTo({top:0,behavior:'instant'})
  },
  filter:()=>toggleFilters(pop.hidden),
  focus:id=>{focus=focus===id?'':id;changeFilters();if(mobile.matches&&pop.hidden)actions.backMap()},
  media:id=>{media=id;changeFilters()},
  lens:id=>{lens=id;changeFilters()},
  reset:()=>{focus=media='';omit=false;lens='balanced';changeFilters();toggleFilters(false)},
  details:()=>detail.scrollIntoView({block:'start',behavior:'instant'}),
  adjust:()=>adjust(!editing),
  plus:()=>{if(touchLayout.matches&&!editing)return;scale=Math.min(2,scale+.25);moveView()},
  minus:()=>{if(touchLayout.matches&&!editing)return;scale=Math.max(.75,scale-.25);moveView()},
  fit:resetView,about,share,groups,group,stats,path,preferences,
  pair:()=>openSearch(true),add:id=>navigate(seed,byId.get(id)),
  unpair:()=>navigate(seed),swap:()=>navigate(second,seed),
  like:id=>vote(id,1),skip:id=>vote(id,-1),
  consent:()=>{data.consent=!data.consent;data.votes={};persistPreferences();train();render();preferences()},
  search:()=>openSearch(),history:()=>openLibrary('history'),library:()=>openLibrary(),tab:openLibrary,
  seen:id=>toggleMark('seen',byId.get(id)),saved:id=>toggleMark('saved',byId.get(id)),
  clearHistory:()=>{data.history=[];persist();openLibrary('history')},
  close:()=>modal.close()
}
document.addEventListener('click',e=>{
  if(!e.target.closest('.settings'))toggleFilters(false)
  const button=e.target.closest('button[data-act]')
  if(button){
    if(editing&&!['plus','minus','fit','adjust'].includes(button.dataset.act))adjust(false)
    actions[button.dataset.act]?.(button.dataset.id)
  }
  if(e.target===modal){
    const box=modal.getBoundingClientRect()
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)modal.close()
  }
})
pop.addEventListener('change',e=>{if(e.target.id==='omit'){omit=e.target.checked;changeFilters()}})
document.addEventListener('keydown',e=>{
  if(modal.open||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
  if(e.key==='/'){e.preventDefault();toggleFilters(false);openSearch()}
  if(e.key==='Escape'&&editing){adjust(false);return}
  if(e.key==='Escape'){if(!pop.hidden)toggleFilters(false);else inspect(seed)}
  if(e.key==='+' || e.key==='=')actions.plus()
  if(e.key==='-')actions.minus()
})
surface.addEventListener('pointerover',e=>emphasize(e.target.closest('.node')?.dataset.n))
surface.addEventListener('pointerleave',()=>emphasize(null))
// Normal touch gestures belong to the browser. Only explicit adjustment
// at a magnified scale may pan the graph on a phone.
surface.addEventListener('pointerdown',e=>{
  if(!e.isPrimary){start=null;return}
  if(mode!=='graph'||e.target.closest('button')||e.button!==0)return
  if((touchLayout.matches||e.pointerType==='touch')&&(!editing||scale<=1))return
  start={id:e.pointerId,x:e.clientX,y:e.clientY,dx,dy}
  surface.setPointerCapture(e.pointerId)
})
surface.addEventListener('pointermove',e=>{
  if(start?.id!==e.pointerId)return
  const x=e.clientX-start.x,y=e.clientY-start.y
  if(Math.hypot(x,y)<6)return
  dx=start.dx+x;dy=start.dy+y;moveView()
})
for(const event of ['lostpointercapture','pointercancel','pointerup']){
  surface.addEventListener(event,e=>{if(e.pointerId===start?.id)start=null})
}
window.addEventListener('popstate',restore)
window.addEventListener('hashchange',restore)
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon))
restore();train();render()
let previousWidth=surface.clientWidth,previousLayout=layout().length
new ResizeObserver(()=>{
  const width=surface.clientWidth,count=layout().length
  if(width===previousWidth&&count===previousLayout)return
  previousWidth=width;previousLayout=count
  if(mode==='graph'){adjust(false);drawGraph()}
}).observe(surface)
