const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const url='https://nietzsche-training-monitor.usa-groups-9315.chatgpt.site/';
function fixture(){
  const all=[];
  function element(tag){
    const e={tag,children:[],attrs:{},style:{},isConnected:true,setAttribute(k,v){this.attrs[k]=v},append(...xs){this.children.push(...xs)},replaceChildren(...xs){this.children=xs},remove(){this.removed=true;this.isConnected=false},addEventListener(){},querySelector(selector){return this.children.find(c=>c.className===selector.slice(1)||c.classes?.has(selector.slice(1)))},classes:new Set()};
    e.classList={add:name=>e.classes.add(name)};
    if(tag==='iframe'){
      e.contentDocument={head:element('head'),body:element('body'),createElement:element,addEventListener(){}};
      e.contentWindow={events:{},addEventListener(t,fn){this.events[t]=fn}};
    }
    all.push(e);return e;
  }
  const views=element('section'),ctx=vm.createContext({URL,location:{origin:'https://nietzscheproductions.github.io'},document:{getElementById:()=>views,createElement:element},Sites:{monitorURL:url},window:{frameElement:{id:'monitorBrowser'}}});
  vm.runInContext(read('browser/web.js'),ctx);return {ctx,all,views};
}
test('only exact private monitor origin gets same-origin in its isolated sandbox',()=>{
  for(const [href,expected] of [[url,true],['https://other-monitor.test/',false],['https://nietzsche-training-monitor.usa-groups-9315.chatgpt.site.example.com/',false]]){
    const {ctx,all}=fixture();
    ctx.window.WebViews.visit({},href);
    const inner=all.find(e=>e.tag==='iframe'&&e.src===href);
    assert.ok(inner);
    assert.equal(inner.attrs.sandbox.includes('allow-same-origin'),expected);
    assert.ok(!inner.attrs.sandbox.includes('allow-top-navigation')&&!inner.attrs.sandbox.includes('allow-popups'));
    assert.equal(inner.referrerPolicy,'no-referrer');
    assert.ok(all.some(e=>e.tag==='meta'&&e.content.endsWith('frame-src '+new URL(href).origin)));
    const link=all.find(e=>e.tag==='a');
    assert.equal(link.href,href);assert.equal(link.rel,'noopener noreferrer');
  }
});
test('the fixed monitor launcher opens only its own site directly while arbitrary addresses retain permission flow',()=>{
  const app=read('browser/browser.js'),policy=read('browser/policy.js'),studio=read('studio.js');
  assert.match(app,/if\(new URLSearchParams\(location.search\).get\('tool'\)==='monitor'\)openMonitor\(\)/);
  assert.match(app,/const href=Sites.monitorURL;\s*WebViews.visit\(current,href\)/);
  assert.match(app,/Sites.go\(url,href=>/);
  assert.match(policy,/const monitorURL='https:\/\/nietzsche-training-monitor\.usa-groups-9315\.chatgpt\.site\/'/);
  assert.match(studio,/if\(k==='monitor'\)\{show\('Training Monitor'\);return;\}/);
});

test('monitor sign-in status validates exact origin and iframe without changing authentication or allowing popups',()=>{
 const web=read('browser/web.js');
 assert.match(web,/event.origin!==u.origin\|\|event.source!==site.contentWindow\|\|event.data\?\.type!=='openai-sites-login-required'/);
 assert.match(web,/Sign in to monitor/);
 assert.match(web,/Reload inside Nietzsche/);
});

test('only the actual private monitor login-required signal shows the sign-in and in-tab reload controls',()=>{
 const {ctx,all}=fixture();ctx.window.WebViews.visit({},url);
 const outer=all.find(e=>e.tag==='iframe'&&!e.src),inner=all.find(e=>e.tag==='iframe'&&e.src===url);
 const emit=outer.contentWindow.events.message;
 const event={data:{type:'openai-sites-login-required'},origin:new URL(url).origin,source:inner.contentWindow};
 emit({...event,origin:'https://unrelated.test'});emit({...event,source:{}});
 assert.ok(!all.find(e=>e.textContent==='Sign in to monitor'));
 emit(event);const sign=all.find(e=>e.textContent==='Sign in to monitor');
 assert.equal(sign.href,url);assert.equal(sign.target,'_blank');assert.equal(sign.rel,'noopener noreferrer');
 assert.ok(all.find(e=>e.textContent==='Reload inside Nietzsche'));
 emit(event);assert.equal(all.filter(e=>e.textContent==='Sign in to monitor').length,1);
});
