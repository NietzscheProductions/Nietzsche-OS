const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
function fixture(){
 const all=[],posts=[],encryptedInputs=[];
 const content={classList:{toggle(){},remove(){}}};
 let request,refreshConnection,disposed=0,now=100000,jwtCalls=0,serverResult={ok:true,status:200,data:{status:'success',snapshot:{status:'success',revision:'a'.repeat(64),models:[]},live:{status:'success',heartbeat:{epoch:12,status:'training',updated_at:new Date(now).toISOString()}}}};
 class FakeDate extends Date{static now(){return now}}
 function node(tag){const e={tag,children:[],isConnected:true,append(...xs){xs.forEach(x=>x.parent=this);this.children.push(...xs)},remove(){this.isConnected=false;if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this)}};all.push(e);return e}
 const ctx=vm.createContext({URL,Date:FakeDate,TextEncoder,TextDecoder,atob,btoa,AbortController,setTimeout,clearTimeout,location:{origin:'https://nietzscheproductions.github.io'},
   crypto:{getRandomValues:b=>b.fill(7),subtle:{importKey:async()=>({}),generateKey:async()=>({}),exportKey:async()=>new Uint8Array(32),encrypt:async(alg,key,bytes)=>{if(alg.name==='AES-GCM')encryptedInputs.push(new TextDecoder().decode(bytes));return new Uint8Array(40).buffer},decrypt:async()=>new TextEncoder().encode(JSON.stringify(serverResult))}},
   fetch:async(url,options)=>{posts.push({url,options});return {ok:true,json:async()=>({status:'completed',responseStatusCode:200,responseBody:JSON.stringify({v:1,iv:'AA==',body:'AA=='})})}},
   session:{remote:{account:{createJWT:async()=>{jwtCalls++;return{jwt:'fixture-owner-token-not-a-real-credential'}}}}},cloud:{user:{id:'fixture'}},document:{createElement:node,getElementById:()=>content}});
 ctx.window=ctx;ctx.NietzscheMonitorDashboard={mount:(h,r,_critical,_url,refresh)=>{request=r;refreshConnection=refresh;return {refresh(){},dispose(){disposed++}}}};
 vm.runInContext(read('monitor-page.js'),ctx);
 const area=node('section');ctx.MonitorPage.mount(area);
 return {ctx,area,posts,encryptedInputs,advance:ms=>now+=ms,setResult:r=>serverResult=r,get request(){return request},get refreshConnection(){return refreshConnection},get disposed(){return disposed},get jwtCalls(){return jwtCalls}};
}
test('native connection has no iframe or popup and sends no plaintext token',async()=>{
 const f=fixture();assert.deepEqual(f.area.children.map(x=>x.tag),['div']);
 const [a,b]=await Promise.all([f.request('/api/snapshot',{body:'{}'}),f.request('/api/live',{body:'{}'})]);
 assert.equal((await a.json()).revision,'a'.repeat(64));assert.equal((await b.json()).heartbeat.epoch,12);assert.equal(f.posts.length,1);assert.equal(f.jwtCalls,1);
 const {url,options}=f.posts[0];assert.equal(url,'https://sfo.cloud.appwrite.io/v1/functions/read_monitor/executions');assert.equal(options.credentials,'omit');
 assert.doesNotMatch(options.body,/fixture-owner-token/);assert.match(f.encryptedInputs[0],/fixture-owner-token/);
 f.ctx.MonitorPage.unmount();assert.equal(f.disposed,1);assert.equal(f.area.children.length,0);
});
test('unauthorized response clears access, new request is blocked until refresh, and sign-out stops reads',async()=>{
 const f=fixture();f.setResult({ok:false,status:401,data:{status:'reauthentication_required',connect:true,message:'Denied'}});
 assert.equal((await f.request('/api/live')).status,401);assert.equal((await f.request('/api/snapshot')).status,401);assert.equal(f.posts.length,1);
 f.refreshConnection();f.ctx.session=null;assert.equal((await f.request('/api/snapshot')).status,401);assert.equal(f.posts.length,1);
 f.ctx.MonitorPage.unmount();
});
