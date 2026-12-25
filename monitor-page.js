'use strict';
// Native transport: no iframe, popup, or third-party sign-in. The existing
// Nietzsche OS session authorizes an encrypted read of the private mirror.
window.MonitorPage=(()=>{
 const endpoint='https://sfo.cloud.appwrite.io/v1/functions/read_monitor/executions';
 const project='6b2eadf700176acc655c';
 const PUBLIC_KEY='MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA7h+GRVxcaUunHqulN4s5IBky4ynCu0r9+mJjrsefD6f6XL/ZrOTyFfTKZ4wjCCVgBi5W9/jZhZI0hUL+9c6etIyVlAQtY6XqzMyTHysrAjfsgVCb7jLUQRlgAav//l91ySQsMk9eYlgP4OtmVQ0nhNU6TinMh7xdNV56O5kMhHhLDATbJJfFhKHoViXMzDpYJXU4oqybreeixpOszHJ4NZ53ftu0CDKM/YymkiN3pMdlJjokbM5g4FRNP91Z70M0QUM22PINuoUn7lcpdu5SsSSD5yV4Oizk2bKjHV2VSLtnkmiO6KMFawGSxFMtQnyzFO8YaeGUZCuVjE3C0Hmg4wIDAQAB';
 const allowed=new Set(['/api/snapshot','/api/live','/api/history']);
 let mounted=null;
 const response=(ok,status,data)=>({ok,status,json:async()=>data});
 const authError=()=>response(false,401,{status:'reauthentication_required',message:'Sign in to Nietzsche OS with your verified owner account, then select Refresh.',connect:true});
 const unavailable=(message='Private data connection interrupted. Retrying automatically.')=>response(false,502,{status:'connection_unavailable',message});
 const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 function encode(bytes){let s='';const b=new Uint8Array(bytes);for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)}
 function transport(owner,onAuth){
  let closed=false,blocked=false,jwt=null,jwtAt=0,jwtPending=null,pub=null,latestRevision='',cached=null,syncPending=null,retries=0,retryAt=0;
  const aborters=new Set();
  const alive=()=>!closed&&owner&&session===owner&&!!cloud?.user;
  function deny(){blocked=true;jwt=null;cached=null;latestRevision='';onAuth?.();return authError()}
  async function credential(){
   if(!alive())throw Error('No OS session');
   if(jwt&&Date.now()-jwtAt<8*60*1000)return jwt;
   if(!jwtPending)jwtPending=owner.remote.account.createJWT().then(r=>{
    if(!alive()||typeof r?.jwt!=='string')throw Error('No session proof');
    jwt=r.jwt;jwtAt=Date.now();return jwt;
   }).finally(()=>{jwtPending=null});
   return jwtPending;
  }
  async function call(payload){
   if(!alive()||blocked)return authError();
   if(Date.now()<retryAt)return unavailable();
   let token;try{token=await credential()}catch{return deny()}
   if(!alive())return authError();
   const controller=new AbortController();aborters.add(controller);const timer=setTimeout(()=>controller.abort(),22000);
   try{
    if(!pub)pub=await crypto.subtle.importKey('spki',decode(PUBLIC_KEY),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
    const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const wrapped=await crypto.subtle.encrypt({name:'RSA-OAEP'},pub,await crypto.subtle.exportKey('raw',key));
    const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify({...payload,jwt:token})));
    if(!alive())return authError();
    const request=await fetch(endpoint,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json','X-Appwrite-Project':project},signal:controller.signal,body:JSON.stringify({body:JSON.stringify({v:1,wrappedKey:encode(wrapped),iv:encode(iv),body:encode(encrypted)}),async:false,path:'/',method:'POST',headers:{origin:location.origin,'content-type':'application/json'}})});
    if(!request.ok)throw Error('Private API unavailable');
    const raw=await request.json();if(raw.status!=='completed'||raw.responseStatusCode!==200||typeof raw.responseBody!=='string'||raw.responseBody.length>3700000)throw Error('Invalid private execution');
    const env=JSON.parse(raw.responseBody);if(env.v!==1||typeof env.iv!=='string'||typeof env.body!=='string')throw Error('Invalid encrypted response');
    const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(env.iv)},key,decode(env.body));
    const result=JSON.parse(new TextDecoder().decode(clear));
    if(!alive())return authError();
    if(!result||typeof result.ok!=='boolean'||!Number.isInteger(result.status)||typeof result.data?.status!=='string')throw Error('Invalid private response');
    retries=0;retryAt=0;
    if(result.status===401||result.data.connect===true)return deny();
    return response(result.ok,result.status,result.data);
   }catch{if(!alive())return authError();retries++;retryAt=Date.now()+Math.min(30000,5000*2**Math.min(3,retries-1));return unavailable()}
   finally{clearTimeout(timer);aborters.delete(controller)}
  }
  function cacheMaxAge(result){
   const h=result?.live?.heartbeat,age=Date.now()-Date.parse(h?.updated_at||'');
   const active=h&&['training','evaluating','saving'].includes(h.status)&&Number.isFinite(age)&&age>=-5000&&age<=22000;
   return active?4200:14000; // 5-second chart polling when live, 15-second back-end polling while idle/stale.
  }
  async function sync(revision,force=false){
   if(blocked||!alive())return authError();
   const usable=cached&&!force&&Date.now()-cached.at<cacheMaxAge(cached.data)&&(!cached.data.snapshot?.unchanged||revision===cached.data.snapshot.revision);
   if(usable)return response(true,200,cached.data);
   if(!syncPending){
    syncPending=(async()=>{const r=await call({kind:'sync',revision});if(r.ok){const data=await r.json();if(alive())cached={data,at:Date.now()}}return r})().finally(()=>{syncPending=null});
   }
   const r=await syncPending;
   // A simultaneous live poll may have requested an unchanged snapshot; a
   // consumer without that revision must obtain the actual saved data instead.
   if(r.ok){const d=await r.json();if(d.snapshot?.unchanged&&revision!==d.snapshot.revision&&revision==='')return call({kind:'sync',revision:''})}
   return r;
  }
  async function request(path,options={}){
   if(!allowed.has(path))return unavailable('Invalid monitor request.');
   if(blocked||!alive())return authError();
   if(path==='/api/history'){let body;try{body=JSON.parse(options.body||'{}')}catch{return unavailable('Invalid history selection.')}return call({kind:'history',version:body.version,ends:body.ends})}
   const revision=options.headers?.['X-Snapshot-Revision']||latestRevision||'';
   const r=await sync(revision);if(!r.ok)return r;
   const data=await r.json(),result=path==='/api/live'?data.live:data.snapshot;
   if(!result||typeof result.status!=='string')return unavailable();
   if(path==='/api/snapshot'&&result.status==='success'&&!result.unchanged&&typeof result.revision==='string')latestRevision=result.revision;
   return response(result.status==='success',result.status==='success'?200:502,result);
  }
  function reconnect(){if(!alive())return;blocked=false;retryAt=0;retries=0;cached=null;if(!jwt||Date.now()-jwtAt>=8*60*1000)jwt=null}
  function close(){closed=true;for(const c of aborters)c.abort();aborters.clear();jwt=null;cached=null;latestRevision='';pub=null;blocked=true}
  return {request,reconnect,close};
 }
 function unmount(){if(mounted){mounted.dispose();mounted=null}}
 function mount(area){
  unmount();
  const owner=session, data=transport(owner),host=document.createElement('div');host.className='native-monitor-view';area.append(host);
  if(!window.NietzscheMonitorDashboard){data.close();host.remove();throw Error('Monitor interface unavailable')}
  const content=document.getElementById('content');
  let dashboard;try{dashboard=NietzscheMonitorDashboard.mount(host,data.request,critical=>content.classList.toggle('monitorCritical',critical),null,data.reconnect)}
  catch(e){data.close();host.remove();throw e}
  const observer=typeof MutationObserver==="function"?new MutationObserver(()=>{if(!area.isConnected)unmount()}):null;
  observer?.observe(document.body,{childList:true,subtree:true});
  mounted={dispose(){observer?.disconnect();dashboard.dispose();data.close();content.classList.remove('monitorCritical');host.remove()}};
 }
 return {mount,unmount};
})();
