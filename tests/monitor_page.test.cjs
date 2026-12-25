const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const origin='https://nietzsche-training-monitor.usa-groups-9315.chatgpt.site';
function fixture(){
 const all=[],listeners=new Map(),posts=[];
 const content={classList:{toggle(){},remove(){}}};
 let renderHost,request,refreshConnection,connectWindow,refreshes=0,disposed=0,now=100000,serial=0;
 const timers=new Map(),popups=[],channels=[];
 class FakeDate extends Date{static now(){return now}}
 const tick=ms=>{now+=ms;for(const [id,t] of [...timers])if(t.at<=now){timers.delete(id);t.fn()}};
 class FakeChannel{constructor(){this.port1={sent:[],postMessage(m){this.sent.push(m)},close(){this.closed=true},start(){}};this.port2={};channels.push(this)}}
 function node(tag){
  const e={tag,children:[],attrs:{},style:{},isConnected:true,textContent:'',append(...xs){xs.forEach(x=>x.parent=this);this.children.push(...xs)},remove(){this.isConnected=false;if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this)},setAttribute(k,v){this.attrs[k]=v}};
  if(tag==='iframe')e.contentWindow={postMessage:(m,o)=>posts.push({m,o,frame:e})};
  all.push(e);return e;
 }
 const ctx=vm.createContext({URL,Date:FakeDate,MessageChannel:FakeChannel,crypto:require('node:crypto').webcrypto,setTimeout:(fn,ms)=>{timers.set(++serial,{fn,at:now+ms});return serial},clearTimeout:id=>timers.delete(id),document:{createElement:node,getElementById:()=>content}});
 ctx.window=ctx;ctx.open=(url,name,features)=>{const p={url,name,features,closed:false,posts:[],postMessage(m,o,ports){this.posts.push({m,o,ports})},close(){this.closed=true}};popups.push(p);return p};ctx.addEventListener=(key,f)=>listeners.set(key,f);ctx.removeEventListener=key=>listeners.delete(key);
 ctx.NietzscheMonitorDashboard={mount:(h,r,_critical,_url,refresh,connect)=>{renderHost=h;request=r;refreshConnection=refresh;connectWindow=connect;return {refresh(){refreshes++},dispose(){disposed++}}}};
 vm.runInContext(read('monitor-page.js'),ctx);
 const area=node('section'),status=node('p'),sign=node('a'),reload=node('button');
 ctx.MonitorPage.mount(area,status,sign,reload);
 return {ctx,area,status,sign,reload,posts,listeners,tick,popups,channels,get connectWindow(){return connectWindow},get request(){return request},get refreshConnection(){return refreshConnection},get renderHost(){return renderHost},get refreshes(){return refreshes},get disposed(){return disposed}};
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

test('connection handshake timeout automatically retries with backoff and ignores the retired frame',async()=>{
 const f=fixture(),old=f.area.children[0];const request=f.request('/api/live');f.tick(12000);assert.equal((await request).ok,false);assert.equal(old.isConnected,false);
 assert.equal((await f.request('/api/live')).ok,false);f.tick(5000);const next=f.request('/api/live');const frame=f.area.children.find(e=>e.tag==='iframe');assert.ok(frame);assert.notEqual(frame,old);
 const emit=f.listeners.get('message');const ready={type:'nietzsche-monitor-ready',protocol:1};emit({origin,source:old.contentWindow,data:ready});emit({origin,source:frame.contentWindow,data:ready});await Promise.resolve();const sent=f.posts.at(-1);
 emit({origin,source:frame.contentWindow,data:{type:'nietzsche-monitor-result',id:sent.m.id,ok:true,status:200,data:{status:'success',heartbeat:{epoch:22}}}});assert.equal((await (await next).json()).heartbeat.epoch,22);f.ctx.MonitorPage.unmount();
});
test('first-party fallback is explicit, pairs only with exact origin and uses isolated channel; closes on unmount',async()=>{
 const f=fixture();assert.equal(f.popups.length,0);f.connectWindow();const popup=f.popups[0];assert.equal(popup.url,origin+'/native-bridge');assert.equal(f.area.children.some(e=>e.tag==='iframe'),false);
 const emit=f.listeners.get('message'),ready={type:'nietzsche-monitor-ready',protocol:1,pairSupported:true};emit({origin:'https://bad.invalid',source:popup,data:ready});emit({origin,source:{},data:ready});assert.equal(f.channels.length,0);
 emit({origin,source:popup,data:ready});assert.equal(f.channels.length,1);const channel=f.channels[0];assert.equal(popup.posts.at(-1).o,origin);assert.equal(popup.posts.at(-1).ports[0],channel.port2);
 channel.port1.onmessage({data:ready});const request=f.request('/api/live');await Promise.resolve();const msg=channel.port1.sent[0];assert.equal(msg.path,'/api/live');
 channel.port1.onmessage({data:{type:'nietzsche-monitor-result',id:msg.id,ok:true,status:200,data:{status:'success',heartbeat:{epoch:42}}}});assert.equal((await (await request).json()).heartbeat.epoch,42);
 f.ctx.MonitorPage.unmount();assert.equal(channel.port1.closed,true);assert.equal(popup.closed,true);
});
