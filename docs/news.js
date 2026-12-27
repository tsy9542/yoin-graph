// Dates follow the venue, independent of the browser's time zone.
import {t,esc,title} from './locale.js'
import {records} from './edition.js'
export const news=records
export const checked=news.map(row=>row.verified).sort().at(-1)
const zones={JP:'Asia/Tokyo',KR:'Asia/Seoul',TW:'Asia/Taipei',WW:'Asia/Taipei'}
const clock=Object.fromEntries(Object.entries(zones).map(([key,timeZone])=>
  [key,new Intl.DateTimeFormat('sv-SE',{timeZone})]))
export function status(item,now=new Date()){
  return item.type==='cancelled'?'cancelled':phaseOn(item,clock[item.region].format(now))
}
function phaseOn(item,today){
  if(item.type==='cancelled')return 'cancelled'
  const period=today.slice(0,item.date.length)
  if(item.date>period)return 'upcoming'
  if(item.end)return today>item.end?'ended':'active'
  return item.date===period?'current':'archive'
}
export const areas=()=>({TW:t('台灣','台湾','Taiwan'),JP:t('日本','日本','Japan'),KR:t('韓國','韓国','Korea'),WW:t('全球','世界','Global')})
const states=['active','current','upcoming','cancelled','archive','ended']
const order=(a,b)=>states.indexOf(a.phase)-states.indexOf(b.phase)||
  (a.phase==='active'?a.item.end.localeCompare(b.item.end):a.phase==='upcoming'?
    a.item.date.localeCompare(b.item.date):b.item.date.localeCompare(a.item.date))
export function inRegion(code,{saved=null,when='all',now=new Date()}={}){
  // Keep dates local to this call so midnight and regional cutoffs stay exact.
  const today={},cutoff={}
  const savedSet=saved&&saved.length>8?new Set(saved):null
  return news.filter(n=>(!code||n.region===code)&&(!saved||n.ids.some(id=>savedSet?savedSet.has(id):saved.includes(id))))
    .map(item=>({item,phase:phaseOn(item,today[item.region]??=clock[item.region].format(now))}))
    .filter(({item,phase})=>{
      if(when==='all')return true
      if(when==='recent'){
        if(phase==='ended')return false
        if(phase!=='archive'&&phase!=='cancelled')return true
        const since=cutoff[item.region]??=clock[item.region].format(new Date(+now-30*86400000))
        return phase==='cancelled'?item.verified>=since:item.date>=since.slice(0,item.date.length)
      }
      return (when==='past')===['ended','archive'].includes(phase)
    })
    .sort(order).map(x=>x.item)
}
export const forWork=id=>inRegion('',{saved:[id]}).filter(n=>status(n)!=='ended')
const canAdd=n=>n.date.length===10&&!['cancelled','notice'].includes(n.type)
const text=s=>s.replace(/[\\;,]/g,'\\$&').replace(/\r?\n/g,'\\n')
// RFC 5545 3.1: fold on UTF-8 character boundaries and count the continuation space.
function fold(line){
  let out='',size=0
  const utf8=new TextEncoder()
  for(const c of line){
    const bytes=utf8.encode(c).length
    if(size+bytes>75){out+='\r\n ';size=1}
    out+=c;size+=bytes
  }
  return out
}
export function calendar(n){
  if(!canAdd(n))return ''
  const next=new Date((n.end||n.date)+'T00:00:00Z')
  next.setUTCDate(next.getUTCDate()+1)
  const basic=s=>s.replaceAll('-','')
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Yoin//Anime Calendar//EN',
    'BEGIN:VEVENT','UID:'+n.key+'@tsy9542.github.io','DTSTAMP:'+basic(n.verified)+'T000000Z',
    'DTSTART;VALUE=DATE:'+basic(n.date),'DTEND;VALUE=DATE:'+basic(next.toISOString().slice(0,10)),
    'SUMMARY:'+text(t(n.zh,n.ja,n.en)),'DESCRIPTION:'+text(areas()[n.region]+' · '+n.source+'\n'+n.url),
    'TRANSP:TRANSPARENT','URL:'+n.url,'END:VEVENT','END:VCALENDAR',''].map(fold).join('\r\n')
}
export function downloadEvent(key){
  const n=news.find(row=>row.key===key)
  if(!n||!canAdd(n))return
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([calendar(n)],{type:'text/calendar;charset=utf-8'}))
  link.download='yoin-'+key+'.ics'
  document.body.append(link);link.click();link.remove()
  setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
export function newsCard(n,byId){
  const state=status(n)
  const badge={active:t('活動中','開催中','Ongoing'),upcoming:t('即將登場','開催・公開予定','Upcoming'),
    ended:t('已結束','終了','Ended'),current:t('本期','今期','Now'),archive:t('已發布','発表済み','Released'),
    cancelled:t('已取消','中止','Cancelled')}[state]
  const type={popup:t('快閃店','ポップアップ','Pop-up'),live:t('活動','イベント','Event'),
    exhibit:t('展覽','展示','Exhibition'),cinema:t('劇場版','劇場版','Film'),release:t('播映','放送・配信','Release'),
    notice:t('公告','発表','Notice'),cancelled:t('異動','変更','Change')}[n.type]
  return `<article class="newsItem">
    <div class="date"><strong data-state="${state}">${badge}</strong> ${areas()[n.region]} · ${type}　${n.date}${n.end?' – '+n.end:''}</div>
    <b>${esc(t(n.zh,n.ja,n.en))}</b>
    <div class="newsActions"><a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${esc(n.source)} ↗</a>
    ${canAdd(n)&&['upcoming','current','active'].includes(state)?`<button data-act="calendar" data-id="${n.key}">＋ ${t('加入行事曆','カレンダーに追加','Add to calendar')}</button>`:''}</div>
    ${byId?`<div class="newsTitles">${n.ids.map(id=>`<button data-act="go" data-id="${id}">${esc(title(byId.get(id)))} →</button>`).join('')}</div>`:''}
    <small>${t('查核','確認','Checked')} ${n.verified}</small></article>`
}
