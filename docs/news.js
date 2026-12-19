// Fact checks and direct links only. Dates belong to the venue, not the visitor.
import {t,esc,title} from './locale.js'
export const checked='2026-12-19'
const entries=[
  ['haikyu','JP','2026-10-30','2027-01-11','排球少年!! 原畫展「挑戰者們」｜東京・森藝術中心畫廊','ハイキュー!! 原画展「挑戦者たち」｜東京・森アーツセンターギャラリー','Haikyu!! original art exhibition · Mori Arts Center Gallery, Tokyo','Haikyu!!', 'https://haikyu-challengers-ex.com/'],
  ['jjk','KR','2026-12-04','2027-02-28','咒術迴戰動畫展｜首爾・弘大 DUEX','呪術廻戦 アニメーション展｜ソウル・弘大 DUEX','Jujutsu Kaisen exhibition · DUEX Hongdae, Seoul','DUEX','https://www.duex.co.kr/43/48'],
  ['frieren yomi hunter fullmetal slime bachi','TW','2026-12-10','2027-01-17','木棉花多部作品聯合快閃店｜高雄・夢時代 8 樓','木棉花 合同ポップアップ｜高雄・夢時代 8階','Muse multi-series pop-up · Dream Mall 8F, Kaohsiung','CCPA','https://www.ccpa.org.tw/ccpa/data.php?id=835'],
  ['frieren','JP','2026-12-19','2027-01-11','葬送的芙莉蓮「對峙」主題活動｜日本 animate 門市與網店','葬送のフリーレン フェア「対峙」｜アニメイト店舗・通販','Frieren “Confrontation” fair · Animate Japan stores and online','Frieren','https://frieren-anime.jp/news/6334/'],
  ['spy','JP','2026-12-19','2026-12-20','SPY×FAMILY 參展 Jump Festa 2027｜千葉・幕張展覽館','SPY×FAMILY ジャンプフェスタ2027｜千葉・幕張メッセ','SPY×FAMILY at Jump Festa 2027 · Makuhari Messe, Chiba','SPY×FAMILY','https://spy-family.net/tvseries/jf2027/'],
  ['dandadan','TW','2026-12-25','2027-04-06','膽大黨 Animation Works 展｜台北華山東 2A、2B 館，2/5 休館','ダンダダン Animation Works展｜台北・華山 東2A・2B、2/5休館','DAN DA DAN Animation Works · Huashan, Taipei, East 2A & 2B, closed Feb 5','Huashan 1914','https://www.huashan1914.com/exhibition/DAN%20DA%20DAN'],
  ['attack','TW','2026-12-30','2027-03-01','進擊的巨人 The Final Season 快閃店｜台北・松山文創園區','進撃の巨人 The Final Season ポップアップ｜台北・松山文創園区','Attack on Titan The Final Season pop-up · Songshan Cultural Park, Taipei','SCCP','https://www.songshanculturalpark.org/exhibition/activity/03e40c55-b1d3-468b-8ae8-aba3cba1840e'],
  ['conan','JP','2027-01-16','2027-02-14','名偵探柯南動畫 30 週年展｜靜岡・沼津','名探偵コナン 放送30周年記念展｜静岡・沼津','Detective Conan 30th anniversary exhibition · Numazu, Shizuoka','Numazu (PDF)','https://www.city.numazu.shizuoka.jp/shisei/pr/press/pdf/2026/20261207_1.pdf'],
  ['onepiece','WW','2027-02-04','','新版動畫 THE ONE PIECE 預定於 Netflix 上線','新作アニメ THE ONE PIECE がNetflixで配信予定','THE ONE PIECE anime remake premieres on Netflix','Netflix Tudum','https://www.netflix.com/tudum/articles/the-one-piece-release-date'],
  ['conan','JP','2027-04-16','','名偵探柯南劇場版《ふたりの名探偵》日本上映日','劇場版 名探偵コナン ふたりの名探偵 公開日','Detective Conan · Japanese theatrical release of ふたりの名探偵','Conan Movie','https://www.conan-movie.jp/2027/index.html'],
  ['bachi','JP','2027-04','','神樂鉢電視動畫化，預定 4 月開播','カグラバチ TVアニメ化、4月放送予定','Kagurabachi TV adaptation scheduled for April','Shonen Jump','https://sp.shonenjump.com/j/rensai/kagurabachi/'],
  ['frieren','JP','2027-10','','葬送的芙莉蓮第三季預定 10 月播出','葬送のフリーレン 第3期は10月放送予定','Frieren season three scheduled for October','Frieren','https://frieren-anime.jp/news/5417/'],
  ['haikyu','JP','2027','','排球少年!! 劇場版《VS 小さな巨人》預定上映','劇場版ハイキュー!! VS 小さな巨人 公開予定','Haikyu!! VS the Little Giant · planned theatrical release','Haikyu!!','https://haikyu.jp/news/5693/'],
  ['bgm-621108','JP','2027','','螢火蟲的出嫁宣布改編真人版，預計於富士電視台播出','ホタルの嫁入り フジテレビ系で実写化決定','Firefly Wedding live-action adaptation announced for Fuji TV','Hotaru','https://hotaru-anime.com/news/187/'],
  ['fool-night','WW','2026-11-26','','愚者之夜動畫全 12 話於 Netflix 推出','フールナイト 全12話がNetflixで配信開始','All 12 episodes of Fool Night released on Netflix','Fool Night','https://www.foolnight.com/news/detail.php?id=29361'],
  ['bgm-621108','JP','2026-10-09','','螢火蟲的出嫁電視動畫於日本開播','ホタルの嫁入り TVアニメ放送開始','Firefly Wedding TV anime premiered in Japan','Hotaru','https://hotaru-anime.com/onair/'],
  ['jjk','JP','2026-08-29','','咒術迴戰第四季公開首波視覺消息','呪術廻戦 第4期のビジュアル公開','Jujutsu Kaisen season four visual unveiled','Jujutsu Kaisen','https://jujutsukaisen.jp/news/20260829_01.php']
]
export const news=entries.map(([ids,region,date,end,zh,ja,en,source,url])=>({ids:ids.split(' '),region,date,end,zh,ja,en,source,url}))
const zones={JP:'Asia/Tokyo',KR:'Asia/Seoul',TW:'Asia/Taipei',WW:'Asia/Taipei'}
export function status(item,now=new Date()){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:zones[item.region]}).format(now)
  const day=today.slice(0,item.date.length)
  if(item.date>day)return 'upcoming'
  if(item.end)return today>item.end?'ended':'active'
  return item.date===day?'current':'archive'
}
export const areas=()=>({TW:t('台灣','台湾','Taiwan'),JP:t('日本','日本','Japan'),KR:t('韓國','韓国','Korea'),WW:t('全球','世界','Global')})
export function forWork(id){
  return news.filter(n=>n.ids.includes(id)&&status(n)!=='ended').sort((a,b)=>order(a)-order(b))
}
const order=n=>['active','current','upcoming','archive','ended'].indexOf(status(n))
export const inRegion=code=>news.filter(n=>!code||n.region===code).sort((a,b)=>order(a)-order(b))
export function newsCard(n,byId){
  const state=status(n)
  const badge={active:t('活動中','開催中','Ongoing'),upcoming:t('即將登場','開催・公開予定','Upcoming'),ended:t('已結束','終了','Ended'),current:t('本期預告','今期の予定','Scheduled'),archive:t('已發布','発表済み','Announced')}[state]
  const kind=n.end?t('活動期間','会期','Dates'):n.date==='2026-08-29'?t('公告日','発表日','Announced'):
    t('上映、播出或上線','公開・放送・配信','Release')
  return `<article class="newsItem"><div class="date"><strong data-state="${state}">${badge}</strong>　${areas()[n.region]} · ${kind}　${n.date}${n.end?' – '+n.end:''}</div>
   <b>${esc(t(n.zh,n.ja,n.en))}</b>
   <a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${t('來源','出典','Source')} · ${esc(n.source)} ↗</a>
   ${byId?`<div class="newsTitles">${n.ids.map(id=>`<button data-act="go" data-id="${id}">${esc(title(byId.get(id)))} →</button>`).join('')}</div>`:''}</article>`
}
