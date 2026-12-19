// The IDs and the Chinese tags stay stable when the interface language changes.
export const languages=['zh','ja','en']
export let lang='zh'
export function selectLanguage(value,remember=false){
  if(languages.includes(value))lang=value
  if(remember)try{localStorage.setItem('yoin.lang',lang)}catch{}
  if(typeof document!=='undefined')document.documentElement.lang=lang==='zh'?'zh-Hant-TW':lang
}
if(typeof window!=='undefined'){
  let stored
  try{stored=localStorage.getItem('yoin.lang')}catch{}
  selectLanguage(new URLSearchParams(location.search).get('lang')||stored||'zh')
}
export const t=(zh,ja,en)=>lang==='ja'?ja:lang==='en'?en:zh
export const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const words=`
婚約|婚約|Engagement
殺手|殺し屋|Assassins
奇幻|ファンタジー|Fantasy
冒險|冒険|Adventure
旅途|旅|Journey
告別|別れ|Farewell
回憶|思い出|Memories
夥伴|仲間|Companions
溫柔|優しい|Gentle
淡淡哀傷|ほろ苦い|Bittersweet
怪談|怪談|Ghost stories
人與自然|人と自然|Nature
邂逅|出会い|Encounters
靜謐|静寂|Quiet
孤獨|孤独|Solitude
療癒|癒し|Soothing
劇情|ドラマ|Drama
成長|成長|Growing up
料理|料理|Cooking
探索|探求|Discovery
幽默|ユーモア|Humorous
溫暖|温かい|Warm
選擇|選択|Choices
哲思|哲学|Reflective
沉重|重厚|Heavy
家人|家族|Family
科幻|SF|Sci-fi
生存|サバイバル|Survival
末日|終末|Apocalypse
守護|守る|Protection
魔法|魔法|Magic
輕快|軽快|Lighthearted
惆悵|切ない|Wistful
日常|日常|Slice of life
職人|職人|Craft
戀愛|恋愛|Romance
神祕|神秘|Mysterious
黑暗|ダーク|Dark
自我認同|自分探し|Identity
陰謀|陰謀|Conspiracy
熱血|熱い|Fiery
交鋒|対決|Rivalry
機智|機転|Witty
戰爭|戦争|War
壯闊|壮大|Epic
夢幻|幻想的|Dreamlike
機甲|ロボット|Mecha
動作|アクション|Action
復仇|復讐|Revenge
社會制度|社会制度|Social systems
緊張|緊迫|Tense
修練|修行|Training
感傷|感傷|Melancholy
荒誕|不条理|Absurd
夢想|夢|Ambition
校園|学園|School
勵志|前向き|Inspiring
喜劇|コメディ|Comedy
祕密|秘密|Secrets
任務|任務|Mission
青春|青春|Youth
歷史|歴史|History
懸疑|サスペンス|Suspense
犯罪|犯罪|Crime
正義|正義|Justice
追查|捜査|Investigation
時間旅行|時間旅行|Time travel
冷冽|冷徹|Stark
職場|お仕事|Workplace
解謎|謎解き|Puzzles
競技|競技|Competition
和解|和解|Reconciliation
音樂|音楽|Music
舞台|舞台|Performance
暗戀|片思い|Crush
運動|スポーツ|Sports
細膩|繊細|Subtle
恐怖|ホラー|Horror
變身|変身|Transformation
友情|友情|Friendship
驚悚|スリル|Thrilling
超能力|超能力|Superpowers
太空|宇宙|Space
初戀|初恋|First love
醫療|医療|Medicine
異世界|異世界|Isekai
創作|創作|Art
靈異|心霊|Supernatural
妖怪|妖怪|Yokai
遊戲|ゲーム|Games
權力|権力|Power
神話|神話|Myth
警察|警察|Police
甜蜜|甘い|Sweet
龍|ドラゴン|Dragons
樂團|バンド|Bands
轉生|転生|Reincarnation
家庭|ファミリー|Family life
趣事|笑い話|Antics
科技|技術|Technology
時代|時代|Period
情感|感情|Emotions
生活|暮らし|Everyday life
危機|危機|Crisis
工作|仕事|Work
推理|ミステリー|Mystery
動畫|アニメ|Anime
漫畫|マンガ|Manga
電視動畫|TVアニメ|TV anime
網路動畫|配信アニメ|Web anime
動畫電影|アニメ映画|Anime film
串流平台|配信|Streaming
出版社索引|出版社|Publishers
動畫公司|制作会社|Studios
發行與企劃|配給・企画|Distribution
作品索引|作品データ|Catalogs
巴哈姆特作品庫|バハムート作品情報|Bahamut ACG
巴哈姆特動畫瘋|アニメ瘋|Bahamut Anime
集英社|集英社|Shueisha
講談社|講談社|Kodansha
小學館|小学館|Shogakukan
雙葉社|双葉社|Futabasha
吉卜力工作室|スタジオジブリ|Studio Ghibli
京都動畫|京都アニメーション|Kyoto Animation
地圖工作室|スタジオ地図|Studio Chizu
東映動畫|東映アニメーション|Toei Animation
綜合|総合|Overall
氛圍|雰囲気|Mood
語意|意味|Themes
跨社群|別の群|Bridges
隨機探索|おまかせ|Shuffle
作品社群|グループ|Groups
我的片單|マイリスト|Library
近期消息|新着情報|News
搜尋片名、主題或來源|作品・テーマ・配信先を検索|Search titles, topics or sources
關聯圖|マップ|Map
清單|リスト|List
篩選|絞り込み|Filter
調整視野|表示調整|Zoom
完成|完了|Done
放大|拡大|Zoom in
縮小|縮小|Zoom out
重設視野|表示をリセット|Reset view
色點代表社群|色はグループ|Colors show groups
依社群瀏覽|グループから探す|Browse groups
關於餘韻與操作說明|使い方|How to use Yoin
搜尋動畫、漫畫、主題或來源|アニメ・マンガ・テーマ・配信先を検索|Search anime, manga, topics and sources
餘韻 Yoin，回到起始作品|最初の作品に戻る|Yoin home
探索工具|ツール|Tools
作品探索|作品を探す|Explore
作品資訊|作品情報|Title details
推薦角度|おすすめの基準|Ranking
呈現方式|表示形式|View
探索紀錄|履歴|History
取消收藏|保存を解除|Unsave
加入收藏|保存|Save
取消看過|視聴済みを解除|Unmark as seen
標為看過|視聴済みにする|Mark as seen
關閉|閉じる|Close
複製作品連結|リンクをコピー|Copy link
移除第二部|2作品目を外す|Remove second title
`.trim().split('\n').map(s=>s.split('|'))
const table=new Map(words.map(row=>[row[0],row]))
export const translations=k=>table.get(k)||[k]
export const tr=k=>table.has(k)?t(...table.get(k)):k
export const labels=(arr,sep=' · ')=>arr.map(tr).join(sep)
const latin=/^[\p{Script=Latin}\p{N}\p{P}\p{Zs}\p{M}\p{S}]+$/u
export const title=w=>t(w.title,w.original,w.aliases.find(a=>latin.test(a)&&/[a-z]{2}/i.test(a))||w.original)
export const titleLang=w=>lang==='en'&&/[ぁ-ヿ一-龯]/.test(title(w))?'ja':lang
export const languageSelect=()=>`<select class="language" aria-label="${t('介面語言','表示言語','Language')}">${['繁中','日本語','EN'].map((label,i)=>`<option value="${languages[i]}" ${languages[i]===lang?'selected':''}>${label}</option>`).join('')}</select>`
export const methodLink=()=>`<a href="./methods.html?lang=${lang}" rel="noopener noreferrer" target="_blank">${t('節點與推薦怎麼算？','つながりの仕組み','How the map works')} ↗</a>`
export function languageChange(select,apply){
  select.value=lang
  select.addEventListener('change',()=>{
    selectLanguage(select.value,true)
    if(location.search)history.replaceState(null,'',location.pathname+location.hash)
    apply()
  })
}
