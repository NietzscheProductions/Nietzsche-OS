'use strict';
// Only the private host authenticates and reads Drive. This data-only channel
// is hidden and carries projected JSON, never credentials, HTML or model files.
window.MonitorPage=(()=>{
 const monitor='https://nietzsche-training-monitor.usa-groups-9315.chatgpt.site/';
 const origin=new URL(monitor).origin;
 const allowed=new Set(['/api/snapshot','/api/live','/api/history']);
 let mounted=null;
 const response=(ok,status,data)=>({ok,status,json:async()=>data});
 const authError=()=>response(false,401,{status:'reauthentication_required',message:'Sign in to the private monitor, then select Refresh here.',connect:true});
 const unavailable=()=>response(false,502,{status:'upstream_error',message:'Private data connection unavailable. Select Refresh and try again.'});
 function transport(area,status,onAuth){
  let frame=null,state='connecting',closed=false,waiting=new Set(),pending=new Map(),sequence=0;
  const nonce=crypto.randomUUID();
  const setStatus=text=>{if(status)status.textContent=text};
  function settle(next){
   state=next;
   setStatus(next==='ready'?'Private data connection authenticated':next==='auth'?'ChatGPT sign-in required. Sign in, then select Refresh.':'Connecting to the private data service…');
   for(const w of waiting){clearTimeout(w.timer);w.resolve(next)}waiting.clear();
   if(next==='auth'){for(const [id,p] of pending){clearTimeout(p.timer);p.resolve(authError());pending.delete(id)}onAuth?.()}
  }
  function listener(event){
   if(closed||!frame||event.origin!==origin||event.source!==frame.contentWindow||!event.data||typeof event.data!=='object')return;
   const m=event.data;
   if(m.type==='openai-sites-login-required'){settle('auth');return}
   if(m.type==='nietzsche-monitor-ready'&&m.protocol===1){settle('ready');return}
   if(m.type!=='nietzsche-monitor-result'||typeof m.id!=='string')return;
   const p=pending.get(m.id);if(!p)return;
   if(!m.data||typeof m.data!=='object'||typeof m.data.status!=='string'||typeof m.ok!=='boolean'||!Number.isInteger(m.status))return;
   pending.delete(m.id);clearTimeout(p.timer);p.resolve(response(m.ok,m.status,m.data));
   if(m.status===401||m.data.connect===true)settle('auth');
  }
  window.addEventListener('message',listener);
  function disconnect(){
   if(frame){frame.remove();frame=null}
   for(const w of waiting){clearTimeout(w.timer);w.resolve('closed')}waiting.clear();
   for(const [id,p] of pending){clearTimeout(p.timer);p.resolve(unavailable());pending.delete(id)}
  }
  function reconnect(){
   if(closed)return;
   disconnect();state='connecting';setStatus('Connecting to the private data service…');
   frame=document.createElement('iframe');frame.hidden=true;frame.tabIndex=-1;frame.title='Private monitor data connection';
   frame.setAttribute('aria-hidden','true');frame.setAttribute('sandbox','allow-scripts allow-same-origin');
   frame.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'; display-capture 'none'; payment 'none'");
   frame.referrerPolicy='no-referrer';frame.loading='eager';
   frame.onload=()=>{if(!closed&&frame?.contentWindow)frame.contentWindow.postMessage({type:'nietzsche-monitor-hello'},origin)};
   frame.src=monitor+'native-bridge';area.append(frame);
  }
  function readiness(){
   if(closed)return Promise.resolve('closed');
   if(state!=='connecting')return Promise.resolve(state);
   return new Promise(resolve=>{const w={resolve,timer:0};w.timer=setTimeout(()=>{waiting.delete(w);setStatus('Private connection not confirmed. Refresh or sign in.');resolve('timeout')},12000);waiting.add(w)});
  }
  async function request(path,options={}){
   if(!allowed.has(path))return unavailable();
   const ready=await readiness();if(ready==='auth')return authError();if(ready!=='ready'||closed||!frame?.contentWindow)return unavailable();
   let body={};try{body=options.body?JSON.parse(options.body):{}}catch{return unavailable()}
   const id=nonce+'-'+(++sequence),revision=options.headers?.['X-Snapshot-Revision'];
   return new Promise(resolve=>{
    const timer=setTimeout(()=>{pending.delete(id);resolve(unavailable())},29000);
    pending.set(id,{resolve,timer});
    try{frame.contentWindow.postMessage({type:'nietzsche-monitor-request',id,path,body,revision},origin)}
    catch{clearTimeout(timer);pending.delete(id);resolve(unavailable())}
   });
  }
  function close(){closed=true;disconnect();window.removeEventListener('message',listener)}
  reconnect();return {request,reconnect,reconnectIfNeeded:()=>{if(state!=='ready')reconnect()},close};
 }
 function unmount(){if(mounted){mounted.dispose();mounted=null}}
 function mount(area,status,signIn,reload){
  unmount();if(signIn){signIn.href=monitor;signIn.target='_blank';signIn.rel='noopener noreferrer';signIn.referrerPolicy='no-referrer'}
  const data=transport(area,status),host=document.createElement('div');host.className='native-monitor-view';area.append(host);
  if(!window.NietzscheMonitorDashboard){data.close();host.remove();throw Error('Monitor interface unavailable')}
  const content=document.getElementById('content');
  let dashboard;try{dashboard=NietzscheMonitorDashboard.mount(host,data.request,critical=>content.classList.toggle('monitorCritical',critical),monitor,data.reconnectIfNeeded)}
  catch(e){data.close();host.remove();throw e}
  if(reload)reload.onclick=()=>{data.reconnect();dashboard.refresh()};
  const observer=typeof MutationObserver==="function"?new MutationObserver(()=>{if(!area.isConnected)unmount()}):null;
  observer?.observe(document.body,{childList:true,subtree:true});
  mounted={dispose(){observer?.disconnect();dashboard.dispose();data.close();content.classList.remove('monitorCritical');host.remove()}};
 }
 return {mount,unmount,connectStudio:(area,onAuth)=>transport(area,null,onAuth),monitor};
})();
