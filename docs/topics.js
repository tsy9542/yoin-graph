// Compact editorial tags. Capital first letter also marks an indexed manga.
// Second letter adds a motif or tone. Missing media tags do not imply absence.
import {entries as earlier} from './extensiona.js'
import {entries as later} from './extensionb.js?v=69'

import {notes,corrections} from './notes.js?v=69'

// Reviewed rows in data/topics.tsv supersede both the category and motif.
const themes={
  a:['動作','交鋒','熱血'], b:['運動','競技','熱血 勵志'],
  c:['喜劇','趣事','幽默 輕快'], d:['劇情','成長','細膩'],
  e:['科幻','探索','哲思'], f:['奇幻 冒險','旅途','夢幻'],
  g:['奇幻 怪談','靈異','神祕'], h:['恐怖 懸疑','危機','驚悚 黑暗'],
  i:['奇幻 冒險','異世界','輕快'], j:['科幻 機甲','交鋒','熱血'],
  k:['校園','青春','輕快'], l:['戀愛 劇情','情感','細膩'],
  m:['音樂','舞台','勵志'], n:['家庭','成長','溫暖 輕快'],
  o:['職場 劇情','工作','細膩'], p:['推理 懸疑','追查','緊張'],
  q:['科幻 動作','交鋒','緊張'], r:['喜劇 戀愛','邂逅','輕快 幽默'],
  s:['日常','生活','輕快'], t:['歷史 劇情','時代','沉重'],
  u:['奇幻','魔法','夢幻'], v:['奇幻 動作','交鋒','熱血'],
  w:['動作','戰爭','沉重 緊張'], x:['犯罪 動作','交鋒','緊張'],
  y:['冒險','遊戲','熱血'], z:['日常','生活','療癒 溫柔']
}
const motifs='夥伴 交鋒 成長 夢想 邂逅 友情 遊戲 家人 自我認同 職人 祕密 初戀 魔法 人與自然 孤獨 權力 科技 復仇 生存 旅途 青春 舞台 戰爭 超能力 溫柔 黑暗'.split(' ')
const formats={tv:'電視動畫',web:'網路動畫',movie:'動畫電影'}
export const extension=[...earlier,...later].map(([uid,title,original,aliases,code,year,type,acg,nf])=>{
  const topic=code[0].toLowerCase(), format=formats[type]
  const [genre,story,mood]=corrections[uid]||themes[topic].map(s=>s.split(' '))
  const extra=motifs[code.charCodeAt(1)-97]
  if(!corrections[uid]&&extra&&![...genre,...story,...mood].includes(extra))('yz'.includes(code[1])?mood:story).push(extra)
  const media=topic===code[0]?['動畫']:['動畫','漫畫']
  const note=notes[uid]
  return {id:'bgm-'+uid,title,original,aliases,media,genre,story,mood,note,topic,year,format,uid,acg,nf}
})
