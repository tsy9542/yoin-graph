import {tr,t,lang,title,titleLang,labels,methodLink,languageSelect,languageChange} from './locale.js'
import {watchlist,library,libraryKey} from './tracking.js?v=69'
import {news,newsCard,forWork,areas,inRegion,checked,downloadEvent} from './news.js?v=69'
import {intro,hasIntro} from './intro.js?v=69'
import {positions,edgesFor,summaryTags} from './map.js?v=69'
import {affinity,trainingInput} from './feedback.js?v=69'
import {official,validOfficial} from './sources.js'
import {catalog} from './catalog.js?v=69'
import {compare,tags,scoreLabel} from './engine.js?v=69'
import {providers,refsFor} from './references.js?v=69'
import {discover,rank,previewSize,distinctTags,info,route,index,bridges,search,exactTags,differentThemes,viewLink,parseView} from './discover.js?v=69'
import {graph} from './network.js?v=69'
import {icon} from './icons.js'

const $=q=>document.querySelector(q)
const surface=$('#surface'), detail=$('#detail'), modal=$('#modal'), pop=$('#choices')
const {byId}=index
const mobile=matchMedia('(max-width: 800px)')
const touchLayout=matchMedia('(max-width: 800px), (pointer: coarse)')
let editing=false, start=null
function adjust(on){
  editing=on&&touchLayout.matches
  start=null
  $('#workspace').classList.toggle('editing',editing)
  $('.adjust').setAttribute('aria-expanded',String(editing))
  $('.adjust span').textContent=tr(editing?'完成':'調整視野')
  if(!editing)resetView()
}
touchLayout.addEventListener('change',()=>adjust(false))
const html=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const lenses={balanced:'綜合',mood:'氛圍',semantic:'語意',bridge:'跨社群'}
const prefKey='yoin.preference.v1'
let seed,second,active,mode='graph',media='',focus='',lens='balanced',omit=false,distinct=false,prefixOnly=false
let results=[],scale=1,dx=0,dy=0,messageTimer,libraryTab='saved',volatile=false
let worker=null,personal=null,signal=null
const data={saved:[],seen:[],history:[],consent:false,votes:{}}
// Project pages under the same origin share browser storage. Treat every field
// as untrusted. Never accept code, free text, URLs or model weights from it.
let locks
try{locks=navigator.locks}catch{/* Storage may be restricted. */}
const lists=library(byId,data,refreshLibrary,()=>{volatile=true},locks)
try{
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
function refreshLibrary(changed){
  if(!seed)return
  if(omit&&changed.includes('seen'))refreshRanking()
  else for(const field of changed){
    if(field!=='history')updateFlag(active,field)
  }
  if(modal.open&&$('.libraryList')&&changed.includes(libraryTab))openLibrary(libraryTab)
  if(modal.open&&$('#onlySaved')?.checked&&changed.includes('saved'))newsResults()
}
// A bookmark in another tab must never write back revoked preferences.
function persistPreferences(){
  try{
    if(!data.consent)localStorage.removeItem(prefKey)
    else localStorage.setItem(prefKey,JSON.stringify({consent:true,votes:data.votes}))
  }catch{
    volatile=true
    toast(t('無法儲存變更，請檢查瀏覽器的儲存空間。','保存できません。ブラウザの設定をご確認ください。','Could not save changes. Check browser storage.'))
  }
}
function syncPreferences(){
  let raw
  try{raw=localStorage.getItem(prefKey)}catch{return}
  readPreferences(raw)
  train();refreshRanking()
  if(modal.open&&modal.classList.contains('settingsDialog'))preferences()
}
window.addEventListener('storage',e=>{
  if(e.key===libraryKey||e.key===null)lists.sync()
  if(e.key===prefKey||e.key===null)syncPreferences()
})
window.addEventListener('pageshow',e=>{if(e.persisted){lists.sync();syncPreferences()}})
function tally(){
  const v=Object.values(data.votes)
  return [v.filter(x=>x===1).length,v.filter(x=>x===-1).length]
}
function train(){
  worker?.terminate();worker=null;personal=null;signal=affinity(catalog,data.votes,data.consent)
  if(!data.consent||Math.min(...tally())<2)return
  const finish=(scores,problem)=>{
    personal=scores
    worker?.terminate();worker=null
    refreshRanking()
  }
  try{
    const task=new Worker(new URL('./train.js?v=69',import.meta.url),{type:'module'})
    worker=task
    task.onmessage=e=>{if(worker===task)finish(e.data,false)}
    task.onerror=()=>{if(worker===task)finish(null,true)}
    const input=trainingInput(graph,data.votes)
    task.postMessage({input,consent:data.consent},[input.buffer])
  }catch{finish(null,true)}
}
function toast(text){
  $('#toast').textContent=text
  $('#toast').classList.add('show')
  clearTimeout(messageTimer)
  messageTimer=setTimeout(()=>$('#toast').classList.remove('show'),2400)
}
function symbol(action,name,label){
  label=tr(label)
  return `<button data-act="${action}" class="symbol" title="${label}" aria-label="${label}">${icon(name)}</button>`
}
function flag(w,key){
  const on=data[key].includes(w.id)
  const label=key==='saved'?(on?'取消收藏':'加入收藏'):(on?'取消看過':'標為看過')
  return `<button class="flag" data-id="${w.id}" data-act="${key}" title="${tr(label)}" aria-pressed="${on}" aria-label="${tr(label)} ${html(title(w))}">${icon(key==='saved'?'bookmark':'eye')}</button>`
}
const dot=w=>`<span class="dot g${info(w).group}" aria-hidden="true"></span>`
function row(w,match=null,action='go',withMark=false,description='',extra=''){
  const label=description||(match?(match.shared.length?labels(summaryTags(match,lens,focus)):t('語意相近','意味が近い','Similar themes')):labels(w.media)+' · '+labels(w.genre))
  return `<div class="row">
    <button class="entry" data-act="${action}" data-id="${w.id}">${dot(w)}
      <span class="entryText"><b lang="${titleLang(w)}">${html(title(w))}</b><small>${html(label)}</small></span>
      ${match?`<span class="score" title="${t('排序分數，滿分 100','100点満点','Score out of 100')}">${scoreLabel(match.score)}<small>/100</small></span>`:''}
    </button>${withMark?flag(w,libraryTab):''}${extra}</div>`
}
function resetView(){
  const compact=scale<1
  scale=1;dx=dy=0
  if(compact&&seed&&mode==='graph')drawGraph()
  else moveView()
}
function moveView(){
  surface.classList.toggle('magnified',scale>1)
  const plane=$('#plane')
  if(!plane)return
  const slack=touchLayout.matches?1:.55
  const maxX=surface.clientWidth*Math.max(0,scale-slack)/2,maxY=(touchLayout.matches?plane.clientHeight+38:surface.clientHeight)*Math.max(0,scale-slack)/2
  dx=Math.max(-maxX,Math.min(maxX,dx));dy=Math.max(-maxY,Math.min(maxY,dy))
  plane.style.transform=`translate(${dx}px,${dy}px) scale(${Math.max(1,scale)})`
  $('[data-act="minus"]').disabled=scale<=.5
  $('[data-act="plus"]').disabled=scale>=2
}
function zoom(change){
  if(mode!=='graph')return
  const before=scale
  scale=Math.max(.5,Math.min(2,scale+change))
  if(before===scale)return
  dx=dy=0
  if(Math.min(scale,before)<1)drawGraph()
  else moveView()
}
function layout(at=scale){return positions(surface.clientWidth,surface.clientHeight,at,touchLayout.matches)}
function nextOverview(current=layout().length){
  const shown=Math.min(current,results.length+1)
  for(const level of [.75,.5]){
    if(level>=scale||shown===results.length+1)continue
    const size=Math.min(layout(level).length,results.length+1)
    if(size>shown)return {level,size}
  }
  return {level:1,size:Math.min(layout(1).length,results.length+1)}
}
function node(w,i,m){
  const label=i?t('排序分數 ','スコア ','Score ')+scoreLabel(m.score):t('探索起點','起点','Starting point')
  const text=html(title(w)), pair=i===0&&second
  const caption=text+(pair?' ＋ '+html(title(second)):'')
  const point=i&&scale<1
  return `<button class="node g${info(w).group} ${point?'point':i?'':'seed'}" data-act="inspect" data-id="${w.id}" data-n="${i}" aria-label="${caption} · ${label}" data-tip="${caption} · ${label}" lang="${titleLang(w)}">
    ${point?'<span aria-hidden="true"></span>':`${i?dot(w):''}<span class="nodeLabel"><span>${text}</span>${pair?`<span>＋ ${html(title(second))}</span>`:''}</span>`}
  </button>`
}
function ordered(count=Infinity){
  if(prefixOnly&&count>previewSize){rank(results);prefixOnly=false}
  return results
}
function drawGraph(){
  const coords=layout(),near=ordered(coords.length-1).slice(0,coords.length-1)
  if(!near.length){surface.innerHTML=empty();$('#mapStatus').textContent=t('沒有符合的作品','該当する作品がありません','No matches');$('#graphFoot').hidden=true;return}
  $('#graphFoot').hidden=false
  const current=[seed,...near.map(m=>m.work)]
  const lines=edgesFor(current,near,coords,info,scale<1)
  surface.innerHTML=`<div id="plane" class="${scale<1?'overview':''}"><svg class="links" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>
    ${current.map((w,i)=>node(w,i,near[i-1])).join('')}</div><div id="mapTip" hidden></div>`
  surface.querySelectorAll('.node').forEach((el,i)=>{
    el.style.left=coords[i][0]+'%';el.style.top=coords[i][1]+'%'
  })
  const next=nextOverview(coords.length),size=next.size
  $('.expandMap').textContent=next.level===1?t('返回片名','作品名に戻る','Show titles'):
    t('展開至 '+size+' 部',size+'作品に拡大','Show '+size+' titles')
  $('.expandMap').title=t('目前顯示 '+current.length+' 部','表示中 '+current.length+'作品',current.length+' titles shown')
  $('#mapStatus').textContent=$('.expandMap').title
  $('.expandMap').hidden=scale>=1&&results.length<=near.length
  markSelection();moveView()
}
function markSelection(){
  const preview=mobile.matches&&mode==='graph'&&seed!==active
  $('.peek').hidden=!preview
  $('.peek span').textContent=preview?t('查看 ','見る ','View ')+title(active):''
  $('.legend').hidden=preview
  surface.querySelectorAll('[data-act="inspect"]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.id===active.id)))
  const selected=$('.point[aria-pressed=true]')
  if(selected)emphasize(selected)
}
function emphasize(el){
  const i=el?.dataset.n
  surface.querySelectorAll('.links path').forEach(p=>{
    const hit=p.dataset.a===i||p.dataset.b===i
    p.classList.toggle('faint',!!i&&!hit);p.classList.toggle('strong',!!i&&hit)
  })
  const tip=$('#mapTip')
  if(!tip)return
  tip.hidden=!el
  if(!el)return
  tip.textContent=el.dataset.tip
  const b=el.getBoundingClientRect(),s=surface.getBoundingClientRect()
  tip.style.left=Math.min(s.width-tip.offsetWidth-6,Math.max(6,b.left-s.left+(b.width-tip.offsetWidth)/2))+'px'
  const y=b.top-s.top-tip.offsetHeight-4
  tip.style.top=(y<116?b.bottom-s.top+4:y)+'px'
}
function empty(){
  return `<div class="empty"><b>${t('沒有符合的作品','該当する作品がありません','No matches')}</b><p>${t('試試其他角度，或放寬篩選條件。','条件を変更してみてください。','Try another lens or a broader filter.')}</p><button class="primaryBtn" data-act="reset">${t('清除篩選與角度','条件をリセット','Reset filters')}</button></div>`
}
function drawList(){
  ordered()
  const status=shown=>{
    $('#mapStatus').textContent=tr(lenses[lens])+' · '+shown+' / '+results.length+t(' 部作品',' 作品',' titles')
  }
  const name=[seed,second].filter(Boolean).map(w=>html(title(w))).join(' × ')
  surface.innerHTML=results.length?`<div class="listing"><h2>${name}</h2><p class="muted">${results.length} ${t('部作品','作品','titles')} · ${tr(lenses[lens])}</p>
    <div class="listGrid"></div></div>`:empty()
  if(results.length)paged($('.listGrid'),results,m=>row(m.work,m,'inspect'),'',36,status)
  else status(0)
  markSelection()
}
function chips(){
  return tags(seed).map(k=>`<button data-act="focus" data-id="${html(k)}" aria-pressed="${k===focus}">${tr(k)}</button>`).join('')
}
function renderFilters(){
  const count=Number(!!media)+Number(omit)+Number(!!focus)+Number(distinct)
  $('#filterLabel').textContent=tr('篩選')+(count?' ('+count+')':'')
  $('.filters').classList.toggle('applied',count>0)
  const bar=$('#lenses')
  if(!bar.children.length)bar.innerHTML=Object.keys(lenses).map(id=>`<button data-act="lens" data-id="${id}"></button>`).join('')
  for(const button of bar.children){
    const id=button.dataset.id
    button.setAttribute('aria-pressed',String(id===lens))
    button.textContent=tr(lenses[id])
  }
  pop.innerHTML=`<div class="between"><b>${tr('篩選')}</b><button data-act="reset" class="textBtn">${t('清除','リセット','Reset')}</button></div>
    <p>${t('媒體類型','種類','Format')}</p><div class="media">${['','動畫','漫畫'].map(k=>`<button data-act="media" data-id="${k}" aria-pressed="${k===media}">${k?tr(k):t('全部','すべて','All')}</button>`).join('')}</div>
    <p>${t('保留第一部的一個元素','起点の要素を一つ選ぶ','Keep one theme from the first title')}</p><div class="tags">${chips()}</div>
    <label><input type="checkbox" id="omit" ${omit?'checked':''}> ${t('隱藏看過的作品','視聴済みを隠す','Hide titles I’ve seen')}</label>
    <label><input type="checkbox" id="distinct" ${distinct?'checked':''}> ${t('相同標籤組合只顯示第一名','同じタグ構成なら最上位だけ表示','Keep the top title per tag set')}</label>
    <button class="primaryBtn" data-act="filter">${t('查看結果','結果を見る','View matches')} · ${results.length}</button>
    <button class="outlineBtn" data-act="shareView">${icon('link')}${t('複製探索連結','探索リンクをコピー','Copy exploration link')}</button>
    <small>${t('只分享起點、語言、角度與指定元素。','起点・言語・視点・選択した要素のみ共有。','Only start, language, lens and chosen theme are shared.')}</small>`
}
function feedbackPanel(w){
  const v=data.votes[w.id]
  const explanation=v?(v===1?
    t('已提高這類作品的推薦權重。再按一次取消。','似た作品を優先します。もう一度押すと解除。','Similar titles get a boost. Tap again to undo.'):
    t('已降低這類作品的推薦權重。再按一次取消。','似た作品を減らします。もう一度押すと解除。','Similar titles rank lower. Tap again to undo.')):
    t('多推薦會提高相似作品的分數，少推薦會降低。','似た作品の点数を上げたり、下げたりできます。','More raises the scores of similar titles. Less lowers them.')
  return `<section class="taste" aria-label="${t('個人偏好','好み','Preferences')}">
    <div class="between"><b>${t('想看更多這類作品嗎？','似た作品をもっと見る？','Want more like this?')}</b>
    <button class="textBtn" data-act="preferences">${t('管理偏好','好みの設定','Manage')}</button></div>
    <div class="voteBar">${[1,-1].map(k=>`<button class="vote" data-act="${k===1?'like':'skip'}" data-id="${w.id}" aria-pressed="${v===k}">
     ${icon(v===k?'check':k===1?'heart':'less')}${k===1?t('多推薦這類','もっと見る','More like this'):t('少推薦這類','少なくする','Less like this')}</button>`).join('')}</div>
    <p role="status">${explanation}${volatile?t(' 僅限本次瀏覽。',' 今回のみ有効です。',' This session only.'):''}</p>
  </section>`
}
const groupTitle=i=>labels(graph.communities[i].labels.slice(0,2),lang==='en'?' · ':'・')
function compareText(m,w){
  const evidence=(a,e)=>`<section class="evidence"><b>${t('對照','比較','Compared with')} · ${html(title(a))}</b>
    <p>${e.shared.length?t('共同元素','共通点','Shared')+' · '+html(labels(e.shared)):t('語意向量相近','意味が近い作品','Related by semantic similarity')}</p>
    <small>${t('標籤','タグ','Tags')} ${scoreLabel(e.score)}　${tr('氛圍')} ${scoreLabel(e.mood)}　${tr('語意')} ${scoreLabel(e.meaning)}</small></section>`
  const extras=tags(w).filter(k=>!m.shared.includes(k))
  return `<div class="compare">${evidence(seed,m.first)}${second?evidence(second,m.other):''}
    ${extras.length?`<p>${t('其他特色','その他の要素','Also features')} · ${html(labels(extras.slice(0,3)))}</p>`:''}
    ${lens==='bridge'?`<p>${t('橋接排名','橋渡し順位','Bridge rank')} #${bridges.indexOf(w)+1}</p>`:''}
    </div><button class="primaryBtn" data-act="go" data-id="${w.id}">${icon('graph')}${t('從這部繼續探索','ここから探す','Explore from here')}</button>
    <button class="outlineBtn" data-act="add" data-id="${w.id}">${second?t('換成第二部','2作品目を変更','Replace second title'):t('和起點一起找','起点と一緒に探す','Pair with starting title')}</button>`
}
function sourceLinks(w){
  const sources=refsFor(w), url=official.get(w.id)
  return `<nav class="sourceLinks" aria-label="${t('系列相關來源','参考情報','Series sources')}"><span>${t('來源','出典','Sources')}</span>
    ${validOfficial(url)?`<a href="${html(url)}" target="_blank" rel="noopener noreferrer">${tr('作品資訊')} ↗</a>`:''}
    ${sources.map(p=>`<a href="${html(p.links[w.id])}" target="_blank" rel="noopener noreferrer" title="${html(tr(p.role))}">${html(tr(p.label))} ↗</a>`).join('')}</nav>`
}
const differentLabel=()=>t('看不同元素','別の要素を探す','Explore other themes')
function explore(){
  const picks=differentThemes(ordered(),seed,second)
  const hint=t('從第 7 名起，找出起點和前六部都沒有的情節。與第六名相差不超過 15 分。','起点と上位6作品にない要素を、7位以下で6位との差が15点以内の作品から探します。','New story themes beyond your starting titles and top six, within 15 points of #6.')
  const rows=picks.map(({match,extra,rank})=>{
    const shared=focus||match.shared[0]
    const text='#'+rank+' · '+t('共同','共通','Shared')+' '+tr(shared)+'　＋ '+tr(extra)
    return row(match.work,match,'preview',false,text)
  }).join('')
  openDialog(differentLabel(),`<p class="muted">${hint}</p>${rows||`<p>${t('目前沒有其他情節元素，試試放寬篩選。','別の要素はありません。条件を広げてください。','No new themes. Try broader filters.')}</p>`}`,'alternatives')
}
function renderDetail(){
  const w=active,isRoot=w===seed,m=results.find(m=>m.work===w), related=forWork(w.id)
  const wtitle=html(title(w)),sub=title(w)===w.original?w.title:w.original
  const n=info(w)
  const demo=(!isRoot?w:second||results[0]?.work)
  const method=$('#footer a')
  method.href='./methods.html?lang='+lang+'#'+fragment(seed,demo).slice(1)
  detail.innerHTML=`<div class="between detailHead"><strong>${icon(isRoot?'pin':'graph')}${isRoot?(second?t('雙作品交集','2作品の共通点','Pair'):t('探索起點','起点','Start')):t('關聯作品','関連作品','Match')}</strong>
    <div class="actions"><button class="textBtn backMap" data-act="backMap">↑ ${tr(mode==='graph'?'關聯圖':'清單')}</button>
    ${isRoot?symbol('history','history','探索紀錄'):`<button class="textBtn" data-act="root">${t('回到起點','起点へ','Back')}</button>`}
    ${symbol('share','link','複製作品連結')}</div></div>
    <div class="between titleRow"><h1 lang="${titleLang(w)}">${wtitle}</h1><div class="flags">${flag(w,'seen')}${flag(w,'saved')}</div></div>
    ${sub!==title(w)?`<div class="original" lang="${sub===w.original?'ja':'zh-Hant'}">${html(sub)}</div>`:''}
    <div class="formats">${w.media.map(k=>`<span>${tr(k)}</span>`).join('')}${w.year?`<small>${w.year} · ${tr(w.format)}</small>`:''}
    ${m?`<strong>${t('排序','スコア','Score')} ${scoreLabel(m.score)}</strong>`:''}</div>
    <div class="followBar">${followBar(w)}</div>
    <p class="note">${html(intro(w))}</p>
    ${hasIntro(w)?'':`<details class="readSource"><summary>${t('','繁体字中国語のあらすじ','Read synopsis in Chinese')}</summary><p lang="zh-Hant">${html(w.note)}</p></details>`}
    <details class="workNews references"><summary>${t('作品來源與網絡數據','出典とネットワーク情報','Sources and graph data')}</summary>
    ${sourceLinks(w)}
    <div class="metaLine"><button class="groupName" data-act="group" data-id="${n.group}">${dot(w)}${html(groupTitle(n.group))}</button>
    <button class="textBtn" data-act="stats" data-id="${w.id}">${t('橋接排名','橋渡し順位','Bridge rank')} #${bridges.indexOf(w)+1}</button></div></details>
    ${related.length?`<details class="workNews"><summary>${icon('calendar')}${tr('近期消息')} · ${related.length}<small>${areas()[related[0].region]}　${related[0].date}</small></summary>${related.map(n=>newsCard(n)).join('')}<button class="textBtn" data-act="news">${t('各地活動與新作','イベント・新作一覧','All news')} →</button></details>`:''}
    ${isRoot&&second?`<div class="second"><div class="between"><button data-act="swap" title="${t('交換起點','起点を交換','Swap')}">＋ ${html(title(second))}</button>${symbol('unpair','close','移除第二部')}</div>
    <div class="between"><button class="textBtn" data-act="pair">${t('更換第二部','2作品目を変更','Replace')}</button><button class="textBtn" data-act="path">${t('查看最短路徑','最短経路を見る','Shortest path')}</button></div></div>`:''}
    ${isRoot?`${second?'':`<button class="outlineBtn" data-act="pair">${icon('plus')}${t('加入第二部，找共同推薦','2作品目を加えて探す','Add a title to find shared matches')}</button>`}
      <div class="between choose"><b>${t('想延續哪個元素？','どの要素を残したい？','Which theme should stay?')}</b>${focus?`<button class="textBtn" data-act="focus" data-id="${html(focus)}">${t('清除','解除','Clear')}</button>`:''}</div>
      <div class="tags rootTags">${chips()}</div>`:compareText(m,w)}
    ${feedbackPanel(w)}
    <section class="more">
      <div class="between"><h2>${icon('spark')}${second?t('共同推薦','共通のおすすめ','Shared picks'):lens==='bridge'?tr('跨社群'):t('相似作品','似た作品','Similar titles')}</h2><button class="textBtn" data-act="view" data-id="list">${t('全部','すべて','All')} (${results.length})</button></div>
      ${results.slice(0,7).filter(m=>m.work!==w).slice(0,6).map(m=>row(m.work,m,'inspect')).join('')||`<p>${t('請調整篩選條件。','条件を変更してください。','Try broader filters.')}</p>`}
      ${isRoot&&results.length>6?`<button class="outlineBtn" data-act="explore">${differentLabel()} →</button>`:''}
    </section>
    <button class="credits" data-act="about">${t('操作、資料與授權','使い方・データと権利','Help, data and licensing')}</button>`
  detail.scrollTop=0
}
function renderChrome(){
  // Keep original interface keys so switching does not translate translated text.
  for(const el of document.querySelectorAll('header *,#workspace,.toolbar *,#lenses,#graphFoot *,#detail,header')){
    for(const attr of ['title','aria-label']){
      const key=el.dataset[attr==='title'?'hint':'aria']
      if(key)el.setAttribute(attr,tr(key))
    }
  }
  for(const [text,key] of chromeLabels)text.nodeValue=tr(key)
  $('.searchBar').dataset.short=t('搜尋','検索','Search')
  $('.adjust span').textContent=tr(editing?'完成':'調整視野')
  badge()
  $('#language').innerHTML=languageSelect()
  languageChange($('.language'),()=>{toggleFilters(false);renderChrome();render(false);$('.language').focus({preventScroll:true})})
  $('#footer').innerHTML=`<button data-act="about">${t('操作與授權','ヘルプ','Help')}</button>${methodLink()}<button data-act="news">${tr('近期消息')}</button><button class="mobileGroups" data-act="shuffle">${tr('隨機探索')}</button><button class="mobileGroups" data-act="groups">${tr('作品社群')}</button><a href="https://github.com/tsy9542/yoin-graph" target="_blank" rel="noopener noreferrer">GitHub ↗</a><a href="https://sponsor.madebyseren.com/support?project=yoin${lang==='en'?'&amp;lang=en':''}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${t('支持餘韻','応援する','Support Yoin')} ↗</a>`
}

function render(recalculate=true){
  const target=document.activeElement
  const parent=pop.contains(target)?pop:target?.dataset.act==='focus'&&detail.contains(target)?detail:null
  if(recalculate){
    prefixOnly=mode==='graph'&&scale>=1&&!distinct
    results=discover(seed,{second,lens,focus,media,personal,signal,preview:prefixOnly,omit:new Set(omit?data.seen:[])})
    if(distinct)results=distinctTags(results)
  }
  if(!results.some(m=>m.work===active))active=seed
  document.title=!location.hash ? document.querySelector('meta[property="og:title"]').content : title(seed)+(second?' × '+title(second):'')+' · 餘韻 yoin'
  document.querySelectorAll('.switch button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.id===mode)))
  $('#workspace').classList.toggle('list',mode==='list')
  $('#graphFoot').hidden=mode!=='graph'
  renderFilters()
  if(mode==='graph')drawGraph()
  else drawList()
  renderDetail()
  if(parent){
    const next=target.id==='omit'||target.id==='distinct'?$('#'+target.id):[...parent.querySelectorAll('button[aria-pressed]')].find(el=>
      el.dataset.act===target.dataset.act&&el.dataset.id===target.dataset.id)
    next?.focus({preventScroll:true})
  }
}
function fragment(a,b){return '#'+a.id+(b?'+'+b.id:'')}
function navigate(a,b=null,push=true,theme=''){
  if(!a)return
  if(modal.open)modal.close()
  seed=active=a;second=b&&a!==b?b:null
  mode='graph';focus=theme
  if(push&&location.hash!==fragment(seed,second))history.pushState(null,'',fragment(seed,second))
  lists.change('history',seed.id);adjust(false);render()
  if(mobile.matches)window.scrollTo({top:0,behavior:'instant'})
}
function restore(){
  const view=parseView(location.hash,lenses)
  const changed=view.lens&&(view.lens!==lens||view.focus!==focus)
  if(view.lens)lens=view.lens
  if(view.first!==seed||view.second!==second||changed)navigate(view.first,view.second,false,view.focus)
  else render(false)
}
function adjustPreservingOverview(){
  editing=false;start=null
  $('#workspace').classList.remove('editing')
  $('.adjust').setAttribute('aria-expanded','false')
  $('.adjust span').textContent=tr('調整視野')
}
function inspect(w){
  if(!w)return
  active=w;markSelection();renderDetail()
  if(mobile.matches&&mode==='list')actions.details()
}
function toggleFilters(show){
  $('.filters').setAttribute('aria-expanded',String(show))
  if(!show&&pop.contains(document.activeElement))$('.filters').focus({preventScroll:true})
  pop.hidden=!show
}
function changeFilters(){
  active=seed;adjust(false);render();surface.scrollTop=0
}
function updateFlag(w,key){
  const el=detail.querySelector(`[data-act="${key}"][data-id="${w.id}"]`)
  if(!el)return
  const focused=el===document.activeElement
  el.outerHTML=flag(w,key)
  if(focused)detail.querySelector(`[data-act="${key}"]`)?.focus({preventScroll:true})
}
function toggleMark(key,w){
  const before=data[key].includes(w.id)
  lists.change(key,w.id,!before)
  if(omit&&key==='seen')render()
  else updateFlag(w,key)
  if(modal.open)openLibrary(key)
  toast(before?t('已移除標記','解除しました','Mark removed'):key==='saved'?t('已加入收藏','保存しました','Saved'):t('已標為看過','視聴済みにしました','Marked as seen'))
}
function openDialog(title,body,cls=''){
  modal.className=cls
  modal.innerHTML=`<div class="between modalTitle"><h2 id="modalTitle">${html(title)}</h2>${symbol('close','close','關閉')}</div>${body}`
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
// Keep a bounded number of rows in the initial dialog. Appending keeps the
// existing scroll position. Move focus to the first new action for keyboards.
function paged(list,items,template,empty,initial=36,status){
  list.replaceChildren()
  if(!items.length){list.textContent=empty;return}
  let shown=0
  function append(count,focus=false){
    const end=Math.min(shown+count,items.length)
    const start=list.children.length
    list.insertAdjacentHTML('beforeend',items.slice(shown,end).map(template).join(''))
    shown=end
    status?.(shown)
    if(shown<items.length){
      const more=document.createElement('button')
      more.className='outlineBtn loadMore'
      more.textContent=t('顯示更多','もっと表示','Show more')+' · '+(items.length-shown)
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
  openDialog(pair?t('選第二部作品','2作品目を選ぶ','Pick a second title'):t('從哪部作品出發？','どの作品から探す？','Where shall we start?'),`
    <label class="searchField">${icon('search')}<input type="search" id="query" maxlength="160" placeholder="${t('片名、平台或標籤，如「料理 家人」','作品名、配信元、タグ（料理 家族）','Title, service, or tags like Art + Music')}" aria-label="${t('搜尋作品','作品を検索','Search')}"></label>
    <div class="sourceFilters">
      <select id="sourceChoice" aria-label="${t('篩選來源','出典','Sources')}"><option value="">${t('所有來源','すべての出典','All sources')}</option>${roles.map(role=>
        `<optgroup label="${tr(role)}">${providers.filter(p=>p.role===role).map(p=>
          `<option value="${p.key}">${html(tr(p.label))} (${Object.keys(p.links).length})</option>`).join('')}</optgroup>`).join('')}</select>
      <select id="kindChoice" aria-label="${t('媒體類型','種類','Format')}"><option value="">${t('動畫與漫畫','すべて','All formats')}</option>${['動畫','漫畫'].map(k=>`<option value="${k}">${tr(k)}</option>`).join('')}</select>
    </div>
    <div class="tagFilters">
      <button id="exact" type="button" aria-pressed="false" aria-controls="matches" hidden></button>
      <select id="refine" aria-label="${t('調整標籤','タグを編集','Edit tags')}" aria-controls="matches" hidden></select>
    </div>
    <p id="hits" class="muted" aria-live="polite"></p><div id="matches"></div>`,'searchDialog')
  const input=$('#query'),source=$('#sourceChoice'),kind=$('#kindChoice')
  const exact=$('#exact'), refine=$('#refine'), limit=Number(input.getAttribute('maxlength'))
  // Count only the current matches, after format/source and pair exclusions.
  // No full-catalog search per option. Offer only tags that narrow the list.
  function choices(selected,rows){
    const counts=new Map()
    if(rows.length>1)for(const w of rows){
      for(const key of tags(w))counts.set(key,(counts.get(key)||0)+1)
    }
    const more=[...counts].filter(([key,n])=>n<rows.length&&labels([...selected,key],' + ').length<=limit)
      .sort((a,b)=>b[1]-a[1])
    const remove=selected.length>1?selected:[]
    refine.hidden=!more.length&&!remove.length
    if(refine.hidden)return
    const label=more.length?t('＋ 標籤','＋ タグ','＋ Tag'):t('移除標籤','タグを外す','Remove tag')
    refine.innerHTML=`<option value="">${label}</option>`+
      remove.map(key=>`<option value="-${html(key)}">− ${html(tr(key))}</option>`).join('')+
      more.map(([key,n])=>`<option value="+${html(key)}">＋ ${html(tr(key))} (${n})</option>`).join('')
    refine.value=''
  }
  let precise=false,previous=''
  const update=()=>{
    const selected=exactTags(input.value)
    if(previous!==input.value){
      previous=input.value
      precise=selected.length>0&&/[+＋]/.test(previous)
    }
    const tag=selected.length?selected:null
    const filters={source:source.value,kind:kind.value,exclude:pair?seed:null}
    const tagged=tag?search('',{...filters,tag}):[]
    exact.hidden=!tag
    if(tag)choices(selected,tagged)
    else refine.hidden=true
    exact.setAttribute('aria-pressed',String(precise))
    if(tag)exact.textContent=t('只看標籤','タグに限定','Exact tag')+' · '+labels(selected,' ＋ ')+' ('+tagged.length+')'
    const found=precise?tagged:search(tag?input.value.replace(/[+＋]/g,' '):input.value,filters)
    $('#hits').textContent=found.length+t(' 個系列',' 作品',' series')+(source.value?
      t(' · 來源與媒體按系列比對，供應以平台為準',' · 出典と種類はシリーズ単位。配信状況は各サービスでご確認ください',' · Sources and formats match by series. Check availability with the provider.'):
      t(' · 供應以各平台為準',' · 配信状況は各サービスでご確認ください',' · Availability varies by region'))
    paged($('#matches'),found,w=>{
      const description=[w.year,labels(w.media),labels(w.genre),labels(refsFor(w).map(p=>p.label))].filter(Boolean).join('　')
      return row(w,null,pair?'add':'go',false,description)
    },t('試試較短的片名或其他譯名。','別の作品名をお試しください。','Try a shorter name or a different spelling.'))
  }
  refine.addEventListener('change',()=>{
    if(!refine.value)return
    const selected=exactTags(input.value), key=refine.value.slice(1)
    const next=refine.value[0]==='-'?selected.filter(t=>t!==key):[...selected,key]
    // A translated list can be longer than a pasted multilingual query.
    // Preserve the original spellings on removal if expanding them would overflow.
    const display=labels(next,' + ')
    const tokens=input.value.trim().split(/[+＋]/.test(input.value)?/[+＋]/:/\s+/)
    previous=input.value=display.length<=limit?display:tokens.filter(token=>exactTags(token)[0]!==key).join('+')
    precise=true
    update()
    if(refine.hidden)exact.focus({preventScroll:true})
  })
  source.addEventListener('change',update)
  kind.addEventListener('change',update)
  exact.addEventListener('click',()=>{precise=!precise;update()})
  input.addEventListener('input',e=>{if(!e.isComposing&&input.value!==previous)update()})
  input.addEventListener('compositionend',()=>{if(input.value!==previous)update()})
  input.addEventListener('keydown',e=>{
    if(e.isComposing)return
    if(e.key==='Enter'){e.preventDefault();$('#matches button')?.click()}
    if(e.key==='ArrowDown'){e.preventDefault();$('#matches button')?.focus()}
  })
  update();input.focus({preventScroll:true})
}
function openLibrary(tab='saved'){
  libraryTab=tab
  const tabs={saved:t('收藏','保存','Saved'),following:t('追蹤','フォロー','Following'),seen:t('看過','視聴済み','Seen'),history:t('紀錄','履歴','History')}
  const list=tab==='following'?[...tracks.ids].reverse():data[tab]
  openDialog(tr('我的片單'),`<div class="libraryTabs">${Object.entries(tabs).map(([k,v])=>`<button data-act="tab" data-id="${k}" aria-pressed="${k===tab}">${v}</button>`).join('')}</div>
    ${tab==='following'?`<div class="between"><button class="textBtn" data-act="following">${followingLabel()} →</button></div>`:''}
    ${['saved','following'].includes(tab)?`<p class="muted trackNotice">${trackNotice()}</p>`:`<p class="muted">${volatile?t('僅保留於這個分頁','このタブのみ','Session only'):t('只保存在這個瀏覽器','このブラウザだけに保存','Saved in this browser only')}${tab==='history'?t(' · 最近 24 個起點',' · 最近の24作品',' · Last 24 starts'):''}</p>`}
    <div class="libraryList"></div><div class="between"><button data-act="preferences" class="textBtn">${t('管理偏好','好みの設定','Preferences')}</button>
    ${tab==='history'&&list.length?`<button data-act="clearHistory" class="textBtn">${t('清除探索紀錄','履歴を消去','Clear history')}</button>`:''}</div>`)
  const tracking=tab==='following',recent=tracking?recentIds():null
  paged($('.libraryList'),list,id=>{
    const w=byId.get(id)
    return row(w,null,'go',!tracking&&tab!=='history',tracking?coverage(id,recent)+' · '+labels(w.media)+' · '+labels(w.genre):'',tracking||tab==='saved'?trackButton(w,true):'')
  },tracking?t('尚未追蹤作品。到「收藏」或作品介紹按下追蹤。','保存リストや作品ページからフォローできます。','Follow a title from Saved or its page.'):t('還沒有作品。','まだ作品がありません。','No titles yet.'))
}
function groups(){
  openDialog(tr('作品社群'),`<p class="muted">${catalog.length} ${t('個系列','作品','series')} · ${graph.edges} ${t('條連線。點選社群探索作品。','本の線。グループを選んでください。','links. Pick a group to explore.')}</p>
    <div class="groupGrid">${graph.communities.map((g,i)=>`<button class="groupCard g${i}" data-act="group" data-id="${i}"><b><span class="dot"></span>${html(groupTitle(i))}</b><small>${g.size} · ${html(labels(g.labels.slice(2)))}</small></button>`).join('')}</div>
    <h3>${t('串起不同作品的橋梁','グループをつなぐ作品','Bridges between groups')}</h3>
    ${bridges.slice(0,5).map((w,i)=>row(w,null,'stats',false,'#'+(i+1)+' · '+groupTitle(info(w).group))).join('')}`)
}
function group(i){
  const subset=bridges.filter(w=>info(w).group===Number(i))
  openDialog(groupTitle(i),`<button class="textBtn" data-act="groups">← ${tr('作品社群')}</button>
    <p class="muted">${subset.length} · ${t('依橋接排名排列，點作品設為起點。','橋渡し順位順。作品を選んで出発。','Sorted by bridge rank. Pick a starting title.')}</p><div id="members"></div>`)
  paged($('#members'),subset,w=>row(w),'')
}
function stats(id){
  const w=byId.get(id), n=info(w), neighbors=n.neighbors.map(([j])=>catalog[j])
  const cross=neighbors.filter(b=>info(b).group!==n.group)
  openDialog(title(w),`<button class="textBtn" data-act="groups">← ${tr('作品社群')}</button>
    <div class="followBar">${followBar(w)}</div>
    <p class="note">${t('介數中心性','媒介中心性','Betweenness centrality')} ${n.central.toFixed(5)} · #${bridges.indexOf(w)+1}</p>
    <p>${t('衡量其他作品間的最短路徑，有多少比例經過這部作品。','他の作品間の最短経路がこの作品を通る割合です。','How often this title lies on shortest paths between other titles.')}</p>
    <p class="muted">${neighbors.length} ${t('個直接鄰居','隣接作品','neighbors')} · ${cross.length} ${t('個來自其他社群','別グループ','from other groups')}</p>
    ${methodLink()}<button class="primaryBtn" data-act="go" data-id="${id}">${t('從這部出發','ここから探す','Start here')}</button>
    <div id="neighbors"></div>`)
  paged($('#neighbors'),[...cross,...neighbors.filter(b=>!cross.includes(b))],b=>row(b,null,'go',false,groupTitle(info(b).group)),'')
}
function path(){
  const series=route(seed,second)
  openDialog(t('兩部作品之間的路徑','2作品をつなぐ経路','Shortest path'),series.length?`<p class="muted">${series.length-1} ${t('步 · 等長路徑僅顯示其中一條','ステップ · 最短経路の一例','steps · one shortest path')}</p>
    ${series.map((w,i)=>(i?`<p class="via">↓ ${html(labels(compare(series[i-1],w).shared))}</p>`:'')+row(w)).join('')}`:t('無路徑','経路なし','No path'))
}
const trackingKey='yoin.following.v1'
let tracks=watchlist(byId,news),temporary=false,feed='all',visibleChanges=[]
function loadTracks(){
  try{tracks=watchlist(byId,news,localStorage.getItem(trackingKey))}
  catch{temporary=true}
}
loadTracks()
const followingLabel=()=>t('追蹤動態','フォロー中','Following')
function badge(){
  const count=tracks.changes().size,btn=$('header [data-act="news"]')
  const label=tr('近期消息')+(count?' · '+count+t(' 則未讀',' 件の未読',' unread'):'')
  btn.setAttribute('aria-label',label);btn.title=label
  if(count)btn.dataset.count=count>99?'99+':String(count)
  else delete btn.dataset.count
}
function trackButton(w,short=false){
  const on=tracks.ids.has(w.id)
  const label=on?(short?t('取消追蹤','解除','Unfollow'):t('已追蹤','フォロー中','Following')):
    short?t('追蹤','フォロー','Follow'):t('追蹤這部作品','この作品をフォロー','Follow this title')
  const hint=on?t('取消追蹤','フォロー解除','Unfollow'):label
  return `<button class="track" data-act="follow" data-id="${w.id}" aria-pressed="${on}" aria-label="${hint} ${html(title(w))}" title="${hint}">${short?'':icon(on?'check':'plus')}${label}</button>`
}
function coverage(id,recent){
  if(recent.has(id))return t('近期有消息','直近の情報あり','Recent news')
  if(news.some(n=>n.ids.includes(id)))return t('僅有歷史消息','過去の情報のみ','Past news only')
  return t('尚無收錄消息','情報未掲載','No news listed')
}
const recentIds=(saved=null)=>new Set(inRegion('',{when:'recent',saved}).flatMap(n=>n.ids))
function followBar(w){
  const status=coverage(w.id,recentIds([w.id]))
  const on=tracks.ids.has(w.id)
  return trackButton(w)+`<div><small>${status}</small>${on?
    `<button class="textBtn" data-act="following">${followingLabel()} →</button>`:
    `<small> · ${t('追蹤後有新消息時會在站內提醒','フォローで新着をサイト内に表示','Follow for updates here')}</small>`}</div>`
}
// Apply the same explicit action to the latest watchlist at write time.
let pendingTracks=0
function changeTracks(apply){
  apply(tracks)
  badge()
  if(temporary){toast(trackNotice());return}
  pendingTracks++
  function write(){
    if(temporary)return
    try{
      const latest=watchlist(byId,news,localStorage.getItem(trackingKey))
      apply(latest)
      if(latest.ids.size)localStorage.setItem(trackingKey,latest.serialize())
      else localStorage.removeItem(trackingKey)
    }catch{
      temporary=true
      if(modal.open&&$('.trackNotice'))$('.trackNotice').textContent=trackNotice()
      toast(trackNotice())
    }
  }
  function done(){pendingTracks--;syncTracks()}
  try{if(locks)return locks.request(trackingKey,write).catch(write).then(done)}catch{/* No lock access. */}
  write();done()
}
function refreshBars(){
  for(const bar of document.querySelectorAll('.followBar')){
    const id=bar.querySelector('.track')?.dataset.id
    if(!byId.has(id))continue
    const focused=bar.contains(document.activeElement)
    bar.innerHTML=followBar(byId.get(id))
    if(focused)bar.querySelector('button').focus({preventScroll:true})
  }
}
function follow(id){
  if(!byId.has(id))return
  const on=!tracks.ids.has(id)
  changeTracks(state=>state.follow(id,on))
  refreshBars()
  if(modal.open&&$('.libraryList')){
    const list=$('.libraryList'),pos=list.scrollTop
    if(libraryTab==='following'){
      const target=list.querySelector(`[data-act="follow"][data-id="${id}"]`)?.closest('.row')
      target?.remove()
      if(!list.querySelector('.row'))openLibrary('following')
    }else{
      const target=list.querySelector(`[data-act="follow"][data-id="${id}"]`)
      if(target)target.outerHTML=trackButton(byId.get(id),true)
    }
    $('.trackNotice').textContent=trackNotice()
    $('.libraryList').scrollTop=pos
  }else toast(temporary?trackNotice():on?t('已追蹤，之後可在「近期消息」查看更新','フォローしました。新着はお知らせで確認できます','Following. Check News for updates.'):t('已取消追蹤','フォローを解除しました','Unfollowed'))
}
function trackNotice(){
  return temporary?t('無法儲存，追蹤只保留在此分頁。','保存できません。このタブのみ有効です。','Storage unavailable. This tab only.'):
    t('追蹤只存在這個瀏覽器。下次開啟網站時會顯示新消息。','このブラウザにのみ保存。次の訪問時に新着を表示します。','Saved in this browser only. Updates appear when you return.')
}
function syncTracks(){
  if(temporary||pendingTracks)return
  const previous=tracks.serialize()
  loadTracks()
  if(!temporary&&previous===tracks.serialize())return
  badge();refreshBars()
  if(modal.open&&modal.classList.contains('newsDialog'))newsResults()
  else if(modal.open&&$('.libraryList'))openLibrary(libraryTab)
}
window.addEventListener('storage',e=>{if(e.key===trackingKey||e.key===null)syncTracks()})
window.addEventListener('pageshow',e=>{if(e.persisted)syncTracks()})
function showNews(tab=tracks.changes().size?'following':'all'){
  feed=tab
  const choices={'':t('全部','すべて','All'),...areas()}
  openDialog(tr('近期消息'),`<div class="libraryTabs feeds">
    <button data-act="feed" data-id="all">${t('全部消息','すべて','All news')}</button>
    <button data-act="feed" data-id="following">${followingLabel()}</button></div>
    <div class="regions">${Object.entries(choices).map(([key,v])=>`<button data-act="region" data-id="${key}" aria-pressed="${!key}">${v}</button>`).join('')}</div>
    <div class="newsOptions">
      <label><input type="checkbox" id="onlySaved">${t('只看我的收藏','保存済みのみ','Saved only')}</label>
      <label><input type="checkbox" id="archive">${t('顯示歷史消息','過去も表示','Include past')}</label>
    </div>
    <p class="muted" id="editionNote">${t('最近收錄','最終更新','Latest edition')} ${checked} · ${t('日期以當地為準，休館日與異動請見官方公告。','現地の日付です。休館・変更は公式情報をご確認ください。','Local dates. Check the source for closures or changes.')}</p>
    <div id="trackTools"></div><div id="newsCount" class="sr" role="status"></div><div id="bulletins"></div>`,'newsDialog')
  for(const input of modal.querySelectorAll('input'))input.onchange=()=>newsResults()
  newsResults('')
}
function newsResults(region=$('.regions [aria-pressed=true]').dataset.id){
  const watching=feed==='following',changes=tracks.changes()
  const tabs=modal.querySelectorAll('.feeds button')
  tabs[1].textContent=followingLabel()+(changes.size?' · '+changes.size:'')
  for(const btn of tabs)btn.setAttribute('aria-pressed',String(feed===btn.dataset.id))
  for(const btn of modal.querySelectorAll('.regions button'))btn.setAttribute('aria-pressed',String(region===btn.dataset.id))
  $('#onlySaved').parentElement.hidden=watching
  $('#editionNote').hidden=watching
  const saved=watching?[...tracks.ids]:$('#onlySaved').checked?data.saved:null
  const items=inRegion(region,{saved,when:$('#archive').checked?'all':'recent'})
  if(watching){
    // Keep even expired changes visible until acknowledged, regardless of archive filter.
    for(const n of news)if(changes.has(n.key)&&(!region||n.region===region)&&!items.includes(n))items.push(n)
    items.sort((a,b)=>Number(changes.has(b.key))-Number(changes.has(a.key))||
      (changes.has(a.key)?b.verified.localeCompare(a.verified):0))
  }
  visibleChanges=watching?items.filter(n=>changes.has(n.key)).map(n=>n.key):[]
  $('#trackTools').innerHTML=watching?`<div class="between">
    <button class="textBtn" data-act="tab" data-id="following">${t('管理追蹤','管理','Manage')} (${tracks.ids.size}) →</button>
    ${visibleChanges.length?`<button class="textBtn" data-act="markAll">${t('全部標為已讀','すべて既読','Mark all read')} (${visibleChanges.length})</button>`:''}</div>
    <p class="muted">${trackNotice()}</p>`:''
  $('#newsCount').textContent=items.length+t(' 筆消息',' 件',' updates')
  const empty=saved&&!saved.length?(watching?t('到作品介紹按「追蹤這部作品」，就能在這裡查看新作、展覽和改期消息。','作品ページでフォローすると、新作やイベントの情報が届きます。','Follow a title on its page to see releases, exhibitions and schedule changes here.'):
    t('在作品標題旁點書籤，這裡就會顯示該作品的消息。','作品名の横のしおりで保存すると、ここにお知らせが表示されます。','Bookmark a title to see its updates here.')):
    t('目前沒有符合的消息。試試其他地區或顯示歷史消息。','該当するお知らせはありません。地域や期間を変更してください。','No matching news. Try another region or include past items.')
  const labels={new:t('新消息','新着','New'),updated:t('內容更新','更新','Updated'),moved:t('日期異動','日程変更','Date changed'),cancelled:t('取消通知','中止のお知らせ','Cancellation')}
  paged($('#bulletins'),items,n=>{
    const change=watching&&changes.get(n.key)
    if(!change)return newsCard(n,byId)
    return `<div class="unread"><div class="between"><strong>${labels[change.label]}</strong>
      <button class="textBtn" data-act="markRead" data-id="${n.key}">${t('標為已讀','既読にする','Mark read')}</button></div>
      ${change.previous?`<small>${t('原訂','変更前','Previously')} ${html(change.previous)}</small>`:''}${newsCard(n,byId)}</div>`
  },empty,12)
  if(watching&&!saved.length)$('#bulletins').insertAdjacentHTML('beforeend',`<button class="outlineBtn" data-act="tab" data-id="saved">${t('從收藏選擇作品','保存済みから選ぶ','Choose from saved titles')}</button>`)
}
function acknowledge(keys){
  changeTracks(state=>state.mark(keys));newsResults()
}
function preferences(){
  const list=Object.keys(data.votes).filter(id=>byId.has(id))
  openDialog(t('管理偏好','好みの設定','Preferences'),`
    <p>${t('第一筆偏好就會調整相似作品的排序。收藏和看過只用來整理片單。','1件目から似た作品の順位に反映します。保存や視聴済みはリスト用です。','Your first choice adjusts the ranking of similar titles. Saving and marking as seen only organize your library.')}</p>
    <p class="muted">${t('偏好只保存在這個瀏覽器，不會傳給我們。同一網域的其他網站可能讀取。','好みはブラウザにのみ保存し、送信しません。同一オリジンのページから読める場合があります。','Preferences stay in your browser. Other pages on the same origin may read them.')}</p>
    ${methodLink()}
    ${list.length?`<h3>${t('我的選擇','設定した作品','Your choices')} · ${list.length}</h3><div class="ratingList"></div>`:`<p class="muted">${t('還沒有偏好。到作品頁選「多推薦這類」或「少推薦這類」。','作品ページから好みを設定できます。','No choices yet. Choose More or Less on a title.')}</p>`}
    <button class="outlineBtn" data-act="${data.consent?'clearPrefs':'consent'}">${data.consent?t('關閉並清除所有偏好','オフにして好みを消去','Turn off and clear choices'):t('開啟本機個人化','この端末で有効にする','Enable on this device')}</button>`,'settingsDialog')
  if(list.length)paged($('.ratingList'),list.reverse(),id=>`<div class="rating"><div><b>${html(title(byId.get(id)))}</b><small>${data.votes[id]>0?t('多推薦','もっと見る','More'):t('少推薦','少なくする','Less')}</small></div><button class="textBtn" data-act="unvote" data-id="${id}">${t('移除','削除','Remove')}</button></div>`,'')
}
function vote(id,value,accepted=false){
  if(!byId.has(id))return
  if(!data.consent&&!accepted){
    openDialog(t('開啟個人化推薦？','好みを反映しますか？','Personalize recommendations?'),`
      <p>${html(title(byId.get(id)))} · ${value>0?t('多推薦這類','もっと見る','More like this'):t('少推薦這類','少なくする','Less like this')}</p>
      <p>${t('同意後立即調整相似作品的排序。選擇只存在這個瀏覽器，不會上傳。可隨時取消或到「管理偏好」清除。','好みをすぐに反映します。保存先はこのブラウザのみです。いつでも設定で取り消せます。','This changes the order of similar titles right away. Choices stay in this browser. Undo anytime or clear them in Preferences.')}</p>
      <button class="primaryBtn" data-id="${id}" data-act="${value>0?'acceptMore':'acceptLess'}">${t('同意並套用','同意して反映','Enable and apply')}</button>
      <button class="outlineBtn" data-act="close">${t('先不要','今はしない','Not now')}</button>`)
    return
  }
  if(accepted){modal.close();data.consent=true}
  const previous=data.votes[id]
  if(previous===value||!value)delete data.votes[id]
  else data.votes[id]=value
  persistPreferences();train();refreshRanking()
  if(modal.open)preferences()
  else{
    const button=detail.querySelector('[data-act="'+(value===1?'like':'skip')+'"]')
    button?.focus({preventScroll:true})
    toast(!data.votes[id]?t('已取消這筆偏好','取り消しました','Choice removed'):t('已依偏好重新排序','好みを反映しました','Ranking updated'))
  }
}
function refreshRanking(){
  const y=detail.scrollTop,scroll=surface.scrollTop
  const target=detail.contains(document.activeElement)?document.activeElement.dataset.act:null
  const opened=$('.workNews')?.open,original=$('.readSource')?.open
  render()
  if(original&&$('.readSource'))$('.readSource').open=true
  if(opened&&$('.workNews'))$('.workNews').open=true
  detail.scrollTop=y;surface.scrollTop=scroll
  if(target==='like'||target==='skip')detail.querySelector('[data-act="'+target+'"]')?.focus({preventScroll:true})
}
function about(){
  openDialog(t('關於餘韻','余韻について','About Yoin'),`<article>
    <h3>${t('怎麼開始？','使い方','Getting started')}</h3>
    <p>${t('搜尋一部作品，用標籤挑選想延續的元素。加入第二部可找交集。按 / 搜尋、Esc 關閉。手機先點節點，再按「查看」。','作品を検索して、残したい要素を選びます。2作品を組み合わせることもできます。検索は /、閉じるには Esc。スマホでは点を選び「見る」を押します。','Search for a title, keep a theme, or pair two titles. Use / for search and Esc to close. On mobile, tap a node, then View.')}</p>
    <p>${t('實線越粗，這次排序越靠前。虛線是作品間的固定關聯。縮小可看到更多圓點，移入、聚焦或輕點可讀片名。','太い実線ほど今回の順位が高く、破線は作品間の固定リンクです。縮小すると作品が増えます。点にカーソルを当てるか、フォーカスまたはタップで作品名を表示します。','Thicker solid lines mean higher scores in this view. Dashed lines link neighbors on the fixed graph. Zoom out for more. Hover, focus or tap a dot to read its title.')}</p>
    ${methodLink()}
    <h3>${t('資料與隱私','データとプライバシー','Data and privacy')}</h3>
    <p>${catalog.length} ${t('個系列。分類、漫畫標記與短評為本站編輯判斷。譯名依地區而異。來源連結不代表當地供應或獨家權。','作品。分類やマンガの有無は編集上の判断です。翻訳名・配信状況は地域により異なります。','series. Categories and manga flags are editorial. Titles and availability vary by region. Links do not imply exclusivity.')}</p>
    <p>${t('延伸目錄取自','追加データの出典','Extended catalog by')} <a href="https://github.com/bangumi-data/bangumi-data/tree/111b53de5a5848552bb87ee8cd3f5229317e5fd4" target="_blank" rel="noopener noreferrer">bangumi-data contributors</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> · ${t('經選錄、合併及繁體轉換。','選定・統合・繁体字変換。','Selected, grouped and converted to Traditional Chinese.')}</p>
    <p>${t('搜尋與偏好在瀏覽器處理。同一網域的其他頁面可能讀取本機片單與偏好。分享只帶作品代號。','検索と好みの処理はブラウザ内です。同一オリジンのページは保存情報を読める場合があります。共有するのは作品IDだけです。','Search and personalization run locally. Other pages on the same origin may read stored choices. Shared links carry title IDs only.')}</p>
    <p>${t('字體授權','フォントライセンス','Fonts')} · <a href="./fonts/GenSen-OFL.txt" target="_blank" rel="noopener noreferrer">源泉圓體 GenSen Rounded TW</a> / <a href="./fonts/Noto-OFL.txt" target="_blank" rel="noopener noreferrer">Noto CJK</a> / <a href="./fonts/Outfit-OFL.txt" target="_blank" rel="noopener noreferrer">Outfit</a> / <a href="./fonts/BebasNeue-OFL.txt" target="_blank" rel="noopener noreferrer">Bebas Neue</a> · SIL OFL 1.1</p>
    <a href="https://github.com/tsy9542/yoin-graph/issues" target="_blank" rel="noopener noreferrer">${t('勘誤與權利聯繫','訂正・権利のご連絡','Corrections and rights')} ↗</a>
  </article>`)
}
function share(){
  const url=new URL(location.href)
  url.search=''
  url.hash=active===seed?fragment(seed,second):fragment(active)
  return copyLink(url.href)
}
async function copyLink(href){
  try{await navigator.clipboard.writeText(href);toast(t('已複製探索連結','コピーしました','Link copied'))}
  catch{openDialog(tr('複製作品連結'),'<input id="permalink" aria-label="URL" readonly>');$('#permalink').value=href;$('#permalink').select()}
}
const actions={
  explore,preview:id=>{
    modal.close()
    if(!results.some(m=>m.work.id===id))return
    inspect(byId.get(id))
    detail.focus({preventScroll:true})
    if(mobile.matches)actions.details()
  },
  shareView:()=>{toggleFilters(false);copyLink(viewLink(location,seed,second,lang,lens,focus))},
  home:()=>{media='';omit=distinct=false;lens='balanced';navigate(catalog[0])},
  go:id=>navigate(byId.get(id)),inspect:id=>inspect(byId.get(id)),root:()=>inspect(seed),
  backMap:()=>window.scrollTo({top:0,behavior:'instant'}),
  shuffle:()=>navigate(catalog.filter(w=>w!==seed)[Math.floor(Math.random()*(catalog.length-1))]),
  view:id=>{
    if(mode!==id){mode=id;adjust(false);render(false)}
    surface.scrollTop=0
    if(mobile.matches)window.scrollTo({top:0,behavior:'instant'})
  },
  filter:()=>toggleFilters(pop.hidden),
  focus:id=>{focus=focus===id?'':id;changeFilters();if(mobile.matches&&pop.hidden)actions.backMap()},
  media:id=>{media=id;changeFilters()},
  lens:id=>{lens=id;changeFilters()},
  reset:()=>{focus=media='';omit=distinct=false;lens='balanced';toggleFilters(false);changeFilters()},
  details:()=>detail.scrollIntoView({block:'start',behavior:'instant'}),
  adjust:()=>editing&&scale<1?adjustPreservingOverview():adjust(!editing),
  plus:()=>{if(touchLayout.matches&&!editing)return;zoom(.25)},
  minus:()=>{if(touchLayout.matches&&!editing)return;zoom(-.25)},
  expandMap:()=>{scale=nextOverview().level;dx=dy=0;drawGraph()},
  news:()=>showNews(),region:newsResults,calendar:downloadEvent,follow,
  following:()=>showNews('following'),feed:id=>{feed=id;newsResults()},
  markRead:key=>acknowledge([key]),markAll:()=>acknowledge(visibleChanges),
  fit:resetView,about,share,groups,group,stats,path,preferences,
  pair:()=>openSearch(true),add:id=>navigate(seed,byId.get(id)),
  unpair:()=>navigate(seed),swap:()=>navigate(second,seed),
  like:id=>vote(id,1),skip:id=>vote(id,-1),
  unvote:id=>vote(id,0),acceptMore:id=>vote(id,1,true),acceptLess:id=>vote(id,-1,true),
  consent:()=>{data.consent=true;persistPreferences();modal.close();refreshRanking();toast(t('已開啟本機個人化','有効にしました','Personalization enabled'))},
  clearPrefs:()=>openDialog(t('清除所有偏好？','好みを消去しますか？','Clear all preferences?'),`<p>${t('片單會保留，推薦將恢復原始排序。','リストを残して順位を元に戻します。','Your library will stay intact. Ranking will reset.')}</p><button class="primaryBtn" data-act="erase">${t('確認清除','消去する','Clear choices')}</button><button class="outlineBtn" data-act="preferences">${t('取消','キャンセル','Cancel')}</button>`),
  erase:()=>{data.consent=false;data.votes={};persistPreferences();train();modal.close();refreshRanking()},
  search:()=>openSearch(),history:()=>openLibrary('history'),library:()=>openLibrary(),tab:openLibrary,
  seen:id=>toggleMark('seen',byId.get(id)),saved:id=>toggleMark('saved',byId.get(id)),
  clearHistory:()=>{lists.change('history');openLibrary('history')},
  close:()=>modal.close()
}
document.addEventListener('click',e=>{
  if(!e.target.closest('.settings'))toggleFilters(false)
  const button=e.target.closest('button[data-act]')
  if(button){
    if(editing&&!['plus','minus','fit','adjust','inspect'].includes(button.dataset.act))adjust(false)
    if(editing&&button.dataset.act==='inspect'){
      if(scale<1)adjustPreservingOverview()
      else adjust(false)
    }
    actions[button.dataset.act]?.(button.dataset.id)
  }
  if(e.target===modal){
    const box=modal.getBoundingClientRect()
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)modal.close()
  }
})
pop.addEventListener('change',e=>{
  if(e.target.id==='omit')omit=e.target.checked
  else if(e.target.id==='distinct')distinct=e.target.checked
  else return
  changeFilters()
})
document.addEventListener('keydown',e=>{
  if(modal.open||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
  if(e.key==='/'){e.preventDefault();toggleFilters(false);openSearch()}
  if(e.key==='Escape'&&editing){adjust(false);return}
  if(e.key==='Escape'){if(!pop.hidden)toggleFilters(false);else inspect(seed)}
  if(e.key==='+' || e.key==='=')actions.plus()
  if(e.key==='-')actions.minus()
})
surface.addEventListener('pointerover',e=>emphasize(e.target.closest('.node')))
surface.addEventListener('pointerleave',()=>emphasize($('.point[aria-pressed=true]')))
surface.addEventListener('focusin',e=>emphasize(e.target.closest('.node')))
surface.addEventListener('focusout',()=>emphasize(null))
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
const chromeLabels=new Map()
for(const el of document.querySelectorAll('header,header *,#workspace,.toolbar *,#lenses,#graphFoot *,#detail')){
  if(el.title)el.dataset.hint=el.title
  if(el.hasAttribute('aria-label'))el.dataset.aria=el.getAttribute('aria-label')
  for(const text of el.childNodes)if(text.nodeType===3&&text.nodeValue.trim())chromeLabels.set(text,text.nodeValue.trim())
}
renderChrome();train();restore()
const openFeed=new URLSearchParams(location.search).get('news')
if(openFeed==='1')showNews('all')
if(openFeed==='following')showNews('following')
let previousWidth=surface.clientWidth,previousHeight=surface.clientHeight
new ResizeObserver(()=>{
  const width=surface.clientWidth,height=surface.clientHeight
  if(width===previousWidth&&height===previousHeight)return
  previousWidth=width;previousHeight=height
  if(mode==='graph'){if(scale>1)adjust(false);drawGraph()}
}).observe(surface)
