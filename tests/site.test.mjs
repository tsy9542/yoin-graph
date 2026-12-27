import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {catalog} from '../docs/catalog.js'
import {tags} from '../docs/engine.js'
const root=new URL('../docs/',import.meta.url)
const read=file=>readFileSync(new URL(file,root),'utf8')
test('static release contains only modules, licensed fonts, CSS and HTML, without embedded artwork',()=>{
  for(const name of readdirSync(root)){
    if(name==='fonts'){
      const files=readdirSync(new URL('fonts/',root))
      assert.deepEqual(files.sort(),['BebasNeue-OFL.txt','GenSen-OFL.txt','Noto-OFL.txt','Outfit-OFL.txt','YoinCondensed.woff2','YoinJapanese.woff2','YoinLatin.woff2','YoinRounded-Bold.woff2','YoinRounded-Regular.woff2'])
      for(const file of files){
        if(file.endsWith('.txt'))assert.match(read('fonts/'+file),/SIL OPEN FONT LICENSE Version 1.1/i)
        else assert.equal(readFileSync(new URL('fonts/'+file,root)).toString('ascii',0,4),'wOF2')
      }
      continue
    }
    assert.match(name,/^(?:[a-z]+\.js|(?:index|methods)\.html|style\.css|\.nojekyll)$/)
    assert.doesNotMatch(read(name),/<(?:img|image|picture|iframe|video|canvas)\b|data:image|url\s*\(\s*['"]?https?:/i)
  }
  for(const w of catalog)for(const tag of tags(w))assert.doesNotMatch(tag,/[<>"&]/)
})
test('privacy settings restrict subresources, connections and external navigation',()=>{
  const page=read('index.html')
  for(const rule of ["default-src 'none'","script-src 'self'","worker-src 'self'","img-src 'none'","font-src 'self'","connect-src 'none'","base-uri 'none'","form-action 'none'"])assert.ok(page.includes(rule))
  assert.match(page,/name="referrer" content="no-referrer"/)
  for(const name of readdirSync(root).filter(f=>f.endsWith('.js'))){
    const js=read(name)
    assert.doesNotMatch(js,/\b(fetch|eval|WebSocket|XMLHttpRequest|sendBeacon|importScripts)\s*\(/)
    for(const anchor of js.match(/<a href=[^>]*>/g)||[])assert.match(anchor,/rel="noopener noreferrer"/)
  }
})
test('manual map adjustment on touch keeps native page zoom and vertical scrolling',()=>{
  const html=read('index.html'),css=read('style.css'),js=read('app.js')
  assert.doesNotMatch(html,/user-scalable|maximum-scale/)
  assert.match(html,/data-act="adjust"[^>]+aria-expanded="false"/)
  assert.match(css,/#workspace:not\(\.editing\) \.zoom[^{}]*\{display:none\}/)
  assert.match(css,/touch-action:pan-y pinch-zoom/)
  assert.match(css,/font-size:max\(16px,1rem\)/)
  assert.match(js,/!editing\|\|scale<=1/)
  assert.match(js,/if\(touchLayout.matches&&\!editing\)return;zoom/)
  assert.doesNotMatch(js,/addEventListener\(['"](?:dblclick|wheel|gesturestart)['"]/)
})

test('fresh releases request compatible UI assets and keep the daily edition independent',()=>{
  const page=read('index.html')
  const version=page.match(/app\.js\?v=(\d+)/)?.[1]
  assert.ok(version)
  for(const name of ['index.html','methods.html'])assert.ok(read(name).includes('style.css?v='+version))
  for(const module of ['news','intro'])assert.ok(read('app.js').includes(module+'.js?v='+version))
  assert.ok(read('news.js').includes("from './edition.js'"))
})

test('the home page and methods guide share a solid, self-hosted Bebas Neue wordmark',()=>{
  for(const page of ['index.html','methods.html']){
    assert.ok(read(page).includes('href="./fonts/YoinCondensed.woff2"'))
    assert.ok(read(page).includes('<b>YOIN</b>'))
  }
  const css=read('style.css')
  assert.match(css,/font:normal 400 [^;]*YoinCondensed/)
  assert.doesNotMatch(css,/text-stroke|paint-order:stroke/)
  assert.ok(read('app.js').includes('./fonts/BebasNeue-OFL.txt'))
})

test('Chinese headings and body share both weights of GenSen Rounded TW',()=>{
  const css=read('style.css')
  for(const [weight,range] of [['Regular','100 500'],['Bold','501 900']]){
    const face=css.match(/@font-face\{[^}]+\}/g).find(rule=>rule.includes('YoinRounded-'+weight+'.woff2'))
    assert.ok(face?.includes('font-family:"GenSen Rounded TW"'))
    assert.ok(face.includes('font-weight:'+range))
  }
  assert.ok(css.includes('--text:YoinLatin,"GenSen Rounded TW","PingFang TC"'))
  assert.doesNotMatch(css,/YoinDisplay|YoinText|--display/)
  assert.ok(read('app.js').includes('./fonts/GenSen-OFL.txt'))
})

test('preloads, page modules and the optional worker agree on dependency URLs',()=>{
  const urls=new Map()
  function visit(url){
    const path=url.split('?')[0]
    if(urls.has(path))return assert.equal(url,urls.get(path),path)
    urls.set(path,url)
    for(const [,child] of read(path).matchAll(/(?:from |new URL\()['"]\.\/([a-z]+\.js(?:\?v=\d+)?)['"]/g))visit(child)
  }
  for(const page of ['index.html','methods.html']){
    const html=read(page)
    visit(html.match(/type="module" src="\.\/([^"]+)"/)[1])
    for(const [,preload] of html.matchAll(/rel="modulepreload" href="\.\/([^"]+)"/g))
      assert.equal(urls.get(preload.split('?')[0]),preload)
  }
  assert.equal(urls.get('edition.js'),'edition.js')
  assert.ok(urls.has('train.js')&&urls.has('preference.js'))
})
