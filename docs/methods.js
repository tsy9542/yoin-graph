import {t,lang,esc,title,labels,languageChange,languageSelect,tr} from './locale.js'
import {evidence,index} from './discover.js?v=64'
import {graph} from './network.js?v=64'
import {fields} from './engine.js?v=64'

const refs=[
 ['Deerwester et al. (1990)','Indexing by Latent Semantic Analysis','https://eric.ed.gov/?id=EJ415308'],
 ['Blondel et al. (2008)','Fast unfolding of communities in large networks','https://arxiv.org/abs/0803.0476'],
 ['Brandes (2001)','A Faster Algorithm for Betweenness Centrality','https://doi.org/10.1080/0022250X.2001.9990249'],
 ['Kipf & Welling (2017)','Semi-Supervised Classification with Graph Convolutional Networks','https://arxiv.org/abs/1609.02907']
]
const cases=['frieren','violet','maquia','anohana','haikyu','shinsekai','fool-night','bgm-621108','jjk','kaguya']
const $=s=>document.querySelector(s)
const [start,match]=location.hash.slice(1,90).split('+')
let a=index.byId.has(start)?start:'frieren'
let b=index.byId.has(match)&&match!==a?match:(a==='violet'?'frieren':'violet')
for(const id of [b,a])if(!cases.includes(id))cases.unshift(id)
function selector(id,value,other){
  return `<label>${id==='a'?t('起點','起点','Start'):t('比較作品','比較する作品','Compare')}<select id="${id}">${cases.map(k=>`<option value="${k}" ${value===k?'selected':''} ${other===k?'disabled':''}>${esc(title(index.byId.get(k)))}</option>`).join('')}</select></label>`
}
function example(){
  const x=index.byId.get(a),y=index.byId.get(b),m=evidence(x,y,'balanced')
  const base=.75*m.score+.25*m.meaning
  $('#guide a').href='./?lang='+lang+'#'+a
  const names=[t('題材','ジャンル','Genre'),t('故事','物語','Story'),tr('氛圍')]
  $('#demo').innerHTML=`<div class="pairPicker">${selector('a',a,b)}${selector('b',b,a)}</div>
    <div aria-live="polite">${fields.map((key,i)=>{
      const common=x[key].filter(k=>y[key].includes(k))
      const val=common.length/Math.sqrt(x[key].length*y[key].length)
      return `<div class="calcRow"><b>${names[i]} · ${[28,38,34][i]}%</b><span>${labels(common)||'—'}</span><code>${common.length} / √(${x[key].length} × ${y[key].length}) = ${val.toFixed(3)}</code></div>`
    }).join('')}
    <p>${t('標籤','タグ','Tags')} ${m.score.toFixed(3)} × 0.75 ＋ ${tr('語意')} ${m.meaning.toFixed(3)} × 0.25 ≈ ${base.toFixed(3)}
    ${x.year||y.year?`<br>${t('延伸目錄校正','追加作品の補正','Catalog adjustment')}　${base.toFixed(3)} × ${(x.year&&y.year?.68+.04/(1+Math.abs(x.year-y.year)):.72).toFixed(3)} ≈ ${m.total.toFixed(3)}`:''}</p>
    <div class="exampleScore"><b>${t('綜合排序分數','総合スコア','Overall score')}</b><strong>${Math.round(100*m.total)} / 100</strong></div></div>`
  for(const id of ['a','b'])$('#'+id).onchange=event=>{
    if(id==='a')a=event.target.value
    else b=event.target.value
    history.replaceState(null,'',location.pathname+'?lang='+lang+'#'+a+'+'+b)
    example();$('#'+id).focus({preventScroll:true})
  }
}
function render(){
  const heading=t('兩部作品，為什麼會連在一起？','なぜ、この2作品がつながるの？','What connects two titles?')
  document.title=heading+' · yoin'
  $('#language').innerHTML=languageSelect()
  languageChange($('.language'),render)
  $('#guide').innerHTML=`<a href="./?lang=${lang}#${a}" rel="noopener noreferrer">← ${t('回到探索地圖','マップへ戻る','Back to the map')}</a>
  <h1>${heading}</h1>
  <p>${t('每個節點代表一個系列。實線表示這次的推薦，同一張圖中線越粗，分數越高。虛線是兩部推薦在全站網絡裡也有連結。色點代表社群。位置為了方便閱讀，距離沒有分數含義。','点は作品シリーズです。実線が太いほどこの画面でのスコアが高く、破線は全体のネットワークでも関係がある作品同士を示します。色はグループを表し、距離はスコアとは無関係です。','One node represents one series. Thicker solid lines mean higher scores in the current view. Dashed lines link recommended titles that are also neighbors in the sitewide graph. Colors show groups. Distance is only for readability.')}</p>
  <div class="keyLines"><span>${t('較高','高い','Higher')}</span><span>${t('較低','低い','Lower')}</span><span>${t('全站鄰居','隣接作品','Neighbors')}</span></div>
  <h2>01　${t('換兩部作品，試算一次','2作品を選んで試す','Try a pair')}</h2>
  <p>${t('用共同標籤數除以雙方標籤數乘積的平方根，得到餘弦相似度。再依三個欄位的權重加總。下方直接使用正式目錄與演算法，未套用個人偏好。','共通タグ数を、双方のタグ数の積の平方根で割るとコサイン類似度になります。3項目の加重和を計算します。サイトと同じデータを使い、個人設定は含めません。','Cosine similarity divides the shared tag count by the square root of the product of the two tag counts. Add the three weighted values. This demo uses the live catalog and ranking code without your preferences.')}</p>
  <section id="demo"></section>
  <p>${t('語意分數來自潛在語意分析（LSA）。我們用標籤與核心短評建立 20 維向量，計算兩個單位向量的內積，負值取零。延伸條目的標籤較少，一方來自延伸目錄時乘 0.72，雙方都是時乘 0.68 ＋ 0.04 /（1 ＋ 年份差）。','潜在意味解析（LSA）でタグと基本カタログの短評を20次元に圧縮し、単位ベクトルの内積を使います。負の値は0です。追加作品はタグが少ないため、片方だけなら0.72、両方なら0.68＋0.04／（1＋年の差）を掛けます。','Latent semantic analysis (LSA) compresses tags and core notes into 20 dimensions. We take the dot product of unit vectors and floor it at zero. Extended titles have less detail. One extended title gives a factor of 0.72. For two the factor is 0.68 + 0.04 / (1 + year gap).')}</p>
  <p>${t('這裡示範未加偏好的單起點綜合分數。預設至少要有兩個共同標籤才會列入推薦。只選一個想延續的元素時，符合該元素就能入選。','ここでは好みを加味しない単一起点の総合スコアを示します。通常は共通タグが2つ以上、要素を指定するとその一致が条件です。','This is the overall score for one starting title before personal adjustments. The default requires at least two shared tags. Choosing a specific tag requires only that match.')}</p>
  <h2>02　${t('加入第二部會改變什麼？','2作品を選ぶとどう変わる？','What changes with two starting titles?')}</h2>
  <p>${t('候選必須和兩邊各有至少一個共同標籤。把兩側分數取調和平均數（harmonic mean），即 2xy / (x + y)。兩側各 50 分仍得 50 分，但 90 與 10 分只得 18 分。','両方と共通するタグが1つ以上必要です。2つのスコアの調和平均 2xy / (x + y) を取ります。50点ずつなら50点ですが、90点と10点なら18点です。','A candidate needs a shared tag on each side. The harmonic mean 2xy / (x + y) rewards balance. Two scores of 50 yield 50, while 90 and 10 yield just 18.')}</p>
  <p>${t('氛圍模式用 65% 氛圍、25% 標籤、10% 語意。語意模式改為 75% 語意與 25% 標籤。跨社群模式只保留其他社群的橋接作品，以綜合分數占 62%、相對介數占 38% 排序。','雰囲気は雰囲気65%、タグ25%、意味10%。意味は意味75%、タグ25%。別の群では、他の群の橋渡し役に絞り、総合62%、相対媒介中心性38%で並べます。','Mood uses 65% mood, 25% tags and 10% semantics. Themes uses 75% semantics and 25% tags. Bridges selects titles from other groups using 62% overall score and 38% relative betweenness.')}</p>
  <h2>03　${t('全站網絡如何建立？','全体のつながり','The sitewide graph')}</h2>
  <p>${graph.nodes.length} ${t('個系列','作品','series')} · ${graph.edges} ${t('條連線','本の線','links')} · ${graph.communities.length} ${tr('作品社群')}</p>
  <p>${t('核心作品從核心目錄選最多五個鄰居。延伸作品從核心選兩個、同類延伸作品選三個。至少要有兩個共同標籤，單方選入就連線。Louvain 演算法把內部連結較密的作品聚在一起。介數中心性（betweenness centrality）衡量其他作品間的最短路徑有多少比例經過這部作品。','基本作品は基本作品から5件まで、追加作品は基本から2件と同じテーマの追加作品から3件まで選びます。共通タグ2つ以上で片方が選べば接続。Louvain法で密につながる作品をまとめ、媒介中心性で他の作品を結ぶ最短経路への関与を測ります。','Core entries select up to five core neighbors. Extended entries select two core and three same-theme extended neighbors. Two shared tags are required. Either direction creates an edge. Louvain groups densely linked titles. Betweenness centrality measures the fraction of shortest paths between other titles that pass through a title.')}</p>
  <h2>04　${t('你的選擇如何改變排序？','好みの反映','How your choices count')}</h2>
  <p>${t('同意後，從第一筆偏好開始，計算候選與「多推薦」及「少推薦」兩組的平均標籤相似度之差。兩組各有至少兩部時，瀏覽器再用圖卷積網路（GCN）補充訊號。偏好最多調整 15 分，可隨時移除。數字反映本站分類和權重，不代表人氣或你喜歡的機率。','同意後、最初の選択から「もっと」と「少なく」の平均タグ類似度の差を使います。各2件から端末上のグラフ畳み込みネットワーク（GCN）も使い、補正は最大15点。削除はいつでも可能です。人気や好みの確率は表しません。','With consent, your first choice affects the difference between mean tag similarity to More and Less selections. From two titles on each side, a local graph convolutional network (GCN) contributes as well. Changes are capped at 15 points and reversible. Scores do not measure popularity or predict a probability.')}</p>
  <p>${t('以 60 分的候選為例，如果和唯一一次「多推薦」的標籤相似度為 0.5，就增加 (100 − 60) × 0.15 × 0.5 = 3 分。改選「少推薦」會從原始分數減去 60 × 0.15 × 0.5 = 4.5 分。','例として、60点の候補と初めて選んだ作品のタグ類似度が0.5なら、「もっと見る」で (100 − 60) × 0.15 × 0.5 = 3点上がり、「少なくする」で60 × 0.15 × 0.5 = 4.5点下がります。','For a match at 60 with a tag similarity of 0.5 to your first choice, More adds (100 − 60) × 0.15 × 0.5 = 3 points. Less subtracts 60 × 0.15 × 0.5 = 4.5 points from the original score.')}</p>
  <h2>${t('延伸閱讀','参考文献','Further reading')}</h2>
  ${refs.map(([who,what,url])=>`<p><small>${who}</small><br><a href="${url}" target="_blank" rel="noopener noreferrer">${what} ↗</a></p>`).join('')}
  <p><a href="https://github.com/tsy9542/yoin-graph#readme" target="_blank" rel="noopener noreferrer">GitHub · ${t('架構、實作與授權','構成・実装とライセンス','Architecture, code and licensing')} ↗</a></p>`
  example()
}
render()
