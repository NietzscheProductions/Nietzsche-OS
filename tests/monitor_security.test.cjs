const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const url='https://nietzsche-training-monitor.usa-groups-9315.chatgpt.site/';
function fixture(){
  const all=[];
  function element(tag){
    const e={tag,children:[],attrs:{},style:{},setAttribute(k,v){this.attrs[k]=v},append(...xs){this.children.push(...xs)},replaceChildren(...xs){this.children=xs},remove(){this.removed=true},addEventListener(){}};
    if(tag==='iframe')e.contentDocument={head:element('head'),body:element('body'),createElement:element,addEventListener(){}};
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
test('the fixed monitor route goes through the existing permission flow',()=>{
  const app=read('browser/browser.js'),policy=read('browser/policy.js'),studio=read('studio.js');
  assert.match(app,/if\(new URLSearchParams\(location.search\).get\('tool'\)==='monitor'\)navigate\(Sites.monitorURL\)/);
  assert.match(app,/Sites.go\(url,href=>/);
  assert.match(policy,/const monitorURL='https:\/\/nietzsche-training-monitor\.usa-groups-9315\.chatgpt\.site\/'/);
  assert.match(studio,/frame.src='browser\/\?studio=1&tool=monitor&v=211'/);
});
