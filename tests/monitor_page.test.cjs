const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const url='https://nietzsche-training-monitor.usa-groups-9315.chatgpt.site/';
function fixture(){
 const all=[];
 function node(tag){
  const e={tag,children:[],attrs:{},style:{},isConnected:true,textContent:'',append(...xs){this.children.push(...xs)},replaceChildren(...xs){this.children.forEach(c=>c.isConnected=false);this.children=xs},setAttribute(k,v){this.attrs[k]=v},addEventListener(t,fn){this.events??={};this.events[t]=fn}};
  if(tag==='iframe'){e.contentWindow={events:{},addEventListener(t,fn){this.events[t]=fn}};e.contentDocument={head:node('head'),body:node('body'),createElement:node,addEventListener(){}}}
  all.push(e);return e;
 }
 const ctx=vm.createContext({URL,document:{createElement:node},window:{}});
 vm.runInContext(read('monitor-page.js'),ctx);
 return {all,ctx,area:node('section'),status:node('p'),sign:node('a'),reload:node('button')};
}
test('the standard OS page directly mounts the fixed private dashboard, without browser chrome or popup',()=>{
 const {ctx,all,area,status,sign,reload}=fixture();ctx.window.MonitorPage.mount(area,status,sign,reload);
 const wrapper=area.children[0],frame=wrapper.contentDocument.body.children[0];
 assert.equal(wrapper.title,'Nietzsche Training Monitor');assert.equal(frame.src,url);
 assert.equal(frame.attrs.sandbox,'allow-scripts allow-forms allow-same-origin');assert.equal(frame.referrerPolicy,'no-referrer');
 assert.equal(sign.href,url);assert.equal(sign.target,'_blank');assert.equal(sign.rel,'noopener noreferrer');
 assert.ok(all.some(e=>e.tag==='meta'&&e.content.endsWith('frame-src '+new URL(url).origin)));
 assert.equal(area.children.length,1);assert.match(status.textContent,/Private monitor/);
});
test('login status is accepted only from the exact private frame; reload replaces only its frame',()=>{
 const {ctx,area,status,sign,reload}=fixture();ctx.window.MonitorPage.mount(area,status,sign,reload);
 const prior=area.children[0],frame=prior.contentDocument.body.children[0],emit=prior.contentWindow.events.message;
 const evt={origin:new URL(url).origin,source:frame.contentWindow,data:{type:'openai-sites-login-required'}};
 emit({...evt,origin:'https://other.test'});emit({...evt,source:{}});assert.match(status.textContent,/Private monitor/);
 emit(evt);assert.match(status.textContent,/sign-in required/);
 reload.onclick();assert.equal(area.children.length,1);assert.notEqual(area.children[0],prior);assert.equal(prior.isConnected,false);assert.match(status.textContent,/Private monitor/);
 emit(evt);assert.match(status.textContent,/Private monitor/);
});
