const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const origin='https://nietzsche-training-monitor.usa-groups-9315.chatgpt.site';
function fixture(){
 const all=[],listeners=new Map(),posts=[];
 const content={classList:{toggle(){},remove(){}}};
 let renderHost,request,refreshConnection,refreshes=0,disposed=0;
 function node(tag){
  const e={tag,children:[],attrs:{},style:{},isConnected:true,textContent:'',append(...xs){xs.forEach(x=>x.parent=this);this.children.push(...xs)},remove(){this.isConnected=false;if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this)},setAttribute(k,v){this.attrs[k]=v}};
  if(tag==='iframe')e.contentWindow={postMessage:(m,o)=>posts.push({m,o,frame:e})};
  all.push(e);return e;
 }
 const ctx=vm.createContext({URL,crypto:require('node:crypto').webcrypto,setTimeout,clearTimeout,document:{createElement:node,getElementById:()=>content}});
 ctx.window=ctx;ctx.addEventListener=(key,f)=>listeners.set(key,f);ctx.removeEventListener=key=>listeners.delete(key);
 ctx.NietzscheMonitorDashboard={mount:(h,r,_critical,_url,refresh)=>{renderHost=h;request=r;refreshConnection=refresh;return {refresh(){refreshes++},dispose(){disposed++}}}};
 vm.runInContext(read('monitor-page.js'),ctx);
 const area=node('section'),status=node('p'),sign=node('a'),reload=node('button');
 ctx.MonitorPage.mount(area,status,sign,reload);
 return {ctx,area,status,sign,reload,posts,listeners,get request(){return request},get refreshConnection(){return refreshConnection},get renderHost(){return renderHost},get refreshes(){return refreshes},get disposed(){return disposed}};
}
test('native page mounts actual UI host, with only a hidden, read-only data channel',()=>{
 const f=fixture(),frame=f.area.children.find(e=>e.tag==='iframe');
 assert.equal(f.renderHost.tag,'div');assert.equal(f.renderHost.className,'native-monitor-view');
 assert.equal(frame.src,origin+'/native-bridge');assert.equal(frame.hidden,true);assert.equal(frame.attrs['aria-hidden'],'true');
 assert.equal(frame.attrs.sandbox,'allow-scripts allow-same-origin');assert.equal(frame.referrerPolicy,'no-referrer');
 assert.equal(f.sign.href,origin+'/');assert.equal(f.sign.target,'_blank');assert.equal(f.sign.rel,'noopener noreferrer');
 f.ctx.MonitorPage.unmount();assert.equal(f.disposed,1);assert.equal(f.area.children.length,0);assert.equal(f.listeners.has('message'),false);
});
test('data connection validates origin, source, and request id; only fixed read paths and no data after unmount',async()=>{
 const f=fixture(),frame=f.area.children[0],emit=f.listeners.get('message');
 const ready={origin,source:frame.contentWindow,data:{type:'nietzsche-monitor-ready',protocol:1}};
 emit({...ready,origin:'https://evil.invalid'});emit({...ready,source:{}});assert.match(f.status.textContent,/Connecting/);
 emit(ready);assert.match(f.status.textContent,/authenticated/);
 const forbidden=await f.request('/api/anything',{});assert.equal(forbidden.ok,false);assert.equal(f.posts.length,0);
 const request=f.request('/api/live',{body:'{}'});await Promise.resolve();const sent=f.posts.at(-1);assert.equal(sent.o,origin);assert.equal(sent.m.path,'/api/live');
 emit({origin,source:{},data:{type:'nietzsche-monitor-result',id:sent.m.id,ok:true,status:200,data:{status:'success',heartbeat:{epoch:999}}}});
 emit({origin,source:frame.contentWindow,data:{type:'nietzsche-monitor-result',id:sent.m.id,ok:true,status:200,data:{status:'success',heartbeat:{epoch:12}}}});
 assert.equal((await (await request).json()).heartbeat.epoch,12);
 emit({origin,source:frame.contentWindow,data:{type:'openai-sites-login-required'}});const denied=await f.request('/api/live');assert.equal(denied.status,401);assert.match(f.status.textContent,/sign-in required/i);
 f.refreshConnection();assert.equal(frame.isConnected,false);
 f.ctx.MonitorPage.unmount();assert.equal((await f.request('/api/live')).ok,false);
});
