'use strict';
// The native page receives only projected JSON from the authenticated private
// monitor. The first-party connection window is an explicit fallback for
// browsers that isolate or block third-party iframe sign-in cookies.
window.MonitorPage=(()=>{
 const monitor='https://nietzsche-training-monitor.usa-groups-9315.chatgpt.site/';
 const origin=new URL(monitor).origin;
 const allowed=new Set(['/api/snapshot','/api/live','/api/history']);
 let mounted=null;
 const response=(ok,status,data)=>({ok,status,json:async()=>data});
 const authError=()=>response(false,401,{status:'reauthentication_required',message:'Sign in to the private monitor. If the browser blocks embedded sign-in, use Connect data window.',connect:true});
 const unavailable=(message='Private data connection unavailable. Retrying automatically; you can also select Refresh.')=>response(false,502,{status:'connection_unavailable',message,needsWindow:true});
 function transport(area,status,onAuth){
  let frame=null,popup=null,port=null,mode='frame',state='connecting',closed=false,sequence=0,retries=0,retryAt=0,lastIssue='';
  const waiting=new Set(),pending=new Map(),nonce=crypto.randomUUID();
  const setStatus=text=>{if(status)status.textContent=text};
  const popupWaiting=()=>unavailable('Private connection window is waiting. Sign in if necessary, then return to Nietzsche OS. If it did not pair, choose Connect data window again.');
  function wakeWaiters(next){for(const w of waiting){clearTimeout(w.timer);w.resolve(next)}waiting.clear()}
  function finishPending(result){for(const [id,p] of pending){clearTimeout(p.timer);p.resolve(result);pending.delete(id)}}
  function settle(next){
   state=next;
   if(next==='ready'){retries=0;retryAt=0;lastIssue='';setStatus(mode==='popup'?'First-party data connection ready':'Private data connection authenticated')}
   if(next==='auth'){setStatus('ChatGPT sign-in required.');finishPending(authError());onAuth?.()}
   wakeWaiters(next);
  }
  function detach(closeWindow=true){
   if(frame){frame.remove();frame=null}
   if(port){port.close();port=null}
   if(popup){if(closeWindow)try{if(!popup.closed)popup.close()}catch{}popup=null}
   wakeWaiters('closed');finishPending(unavailable());
  }
  function retryLater(){
   if(closed)return;
   if(mode==='popup'&&popup&&!popup.closed){
    // Do not close a user-facing sign-in window during authentication.
    state='connecting';setStatus('Waiting for the private connection window…');wakeWaiters('timeout');finishPending(popupWaiting());try{if(port)port.postMessage({type:'nietzsche-monitor-hello'});else popup.postMessage({type:'nietzsche-monitor-hello'},origin)}catch{}return;
   }
   detach();mode='frame';state='retry';retries++;retryAt=Date.now()+Math.min(30000,5000*2**Math.min(3,retries-1));
   setStatus('Connection interrupted; retrying automatically.');
  }
  function receive(m){
   if(!m||typeof m!=='object')return;
   if(m.type==='openai-sites-login-required'){settle('auth');return}
   if(m.type==='nietzsche-monitor-ready'&&m.protocol===1){settle('ready');return}
   if(m.type!=='nietzsche-monitor-result'||typeof m.id!=='string')return;
   const p=pending.get(m.id);if(!p)return;
   if(!m.data||typeof m.data!=='object'||typeof m.data.status!=='string'||typeof m.ok!=='boolean'||!Number.isInteger(m.status))return;
   pending.delete(m.id);clearTimeout(p.timer);p.resolve(response(m.ok,m.status,m.data));
   if(m.status===401||m.data.connect===true)settle('auth');
  }
  function listener(event){
   if(closed||event.origin!==origin||!event.data||typeof event.data!=='object')return;
   if(mode==='frame'&&frame&&event.source===frame.contentWindow){receive(event.data);return}
   if(mode==='popup'&&popup&&event.source===popup&&event.data.type==='nietzsche-monitor-ready'&&event.data.protocol===1&&event.data.pairSupported===true&&!port){
    const channel=new MessageChannel(),bound=channel.port1;port=bound;
    bound.onmessage=e=>{if(!closed&&mode==='popup'&&port===bound)receive(e.data)};bound.start?.();
    try{popup.postMessage({type:'nietzsche-monitor-pair'},origin,[channel.port2])}
    catch{bound.close();port=null;retryLater()}
   }
  }
  window.addEventListener('message',listener);
  function reconnect(){
   if(closed)return;
   detach();mode='frame';state='connecting';lastIssue='';setStatus('Connecting to private data…');
   frame=document.createElement('iframe');frame.hidden=true;frame.tabIndex=-1;frame.title='Private monitor data connection';
   frame.setAttribute('aria-hidden','true');frame.setAttribute('sandbox','allow-scripts allow-same-origin');
   frame.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'; display-capture 'none'; payment 'none'");
   frame.referrerPolicy='no-referrer';frame.loading='eager';
   const current=frame;current.onload=()=>{if(!closed&&frame===current&&current.contentWindow)current.contentWindow.postMessage({type:'nietzsche-monitor-hello'},origin)};
   current.src=monitor+'native-bridge';area.append(current);
  }
  function connectWindow(){
   if(closed)return;
   detach();mode='popup';state='connecting';lastIssue='';setStatus('Opening private data connection window…');
   // Only invoked by a visitor click. No automatic popups, no credentials in the URL.
   try{popup=window.open(monitor+'native-bridge','nietzsche-monitor-'+nonce,'popup,width=560,height=260')}catch{}
   if(!popup){mode='frame';state='retry';retryAt=Date.now()+5000;lastIssue='The connection window was blocked. Allow popups for Nietzsche OS or select Refresh.';setStatus(lastIssue);return}
   try{popup.postMessage({type:'nietzsche-monitor-hello'},origin)}catch{}
  }
  function readiness(){
   if(closed)return Promise.resolve('closed');
   if(mode==='popup'&&popup?.closed){detach(false);mode='frame';state='retry';retryAt=0}
   if(state==='retry'&&Date.now()>=retryAt)reconnect();
   if(state!=='connecting')return Promise.resolve(state);
   return new Promise(resolve=>{
    const w={resolve,timer:0};w.timer=setTimeout(()=>{
     waiting.delete(w);resolve('timeout');
     if(state==='connecting'&&mode==='frame')retryLater();
    },12000);waiting.add(w)
   });
  }
  async function request(path,options={}){
   if(!allowed.has(path))return unavailable();
   const ready=await readiness();if(ready==='auth')return authError();if(ready!=='ready'||closed)return mode==='popup'?popupWaiting():unavailable(lastIssue||undefined);
   let body={};try{body=options.body?JSON.parse(options.body):{}}catch{return unavailable()}
   const id=nonce+'-'+(++sequence),revision=options.headers?.['X-Snapshot-Revision'];
   return new Promise(resolve=>{
    const timer=setTimeout(()=>{pending.delete(id);resolve(unavailable());retryLater()},32000);
    pending.set(id,{resolve,timer});
    const message={type:'nietzsche-monitor-request',id,path,body,revision};
    try{if(mode==='popup'&&port)port.postMessage(message);else if(mode==='frame'&&frame?.contentWindow)frame.contentWindow.postMessage(message,origin);else throw Error('missing transport')}
    catch{clearTimeout(timer);pending.delete(id);resolve(unavailable());retryLater()}
   });
  }
  function reconnectIfNeeded(){
   if(closed)return;
   if(mode==='popup'&&popup&&!popup.closed&&state==='connecting'){try{if(port)port.postMessage({type:'nietzsche-monitor-hello'});else popup.postMessage({type:'nietzsche-monitor-hello'},origin)}catch{}return;}
   if(state!=='ready'||(mode==='popup'&&(!popup||popup.closed)))reconnect()
  }
  function close(){closed=true;detach();window.removeEventListener('message',listener)}
  reconnect();return {request,reconnect,reconnectIfNeeded,connectWindow,close};
 }
 function unmount(){if(mounted){mounted.dispose();mounted=null}}
 function mount(area,status,signIn,reload){
  unmount();if(signIn){signIn.href=monitor;signIn.target='_blank';signIn.rel='noopener noreferrer';signIn.referrerPolicy='no-referrer'}
  const data=transport(area,status),host=document.createElement('div');host.className='native-monitor-view';area.append(host);
  if(!window.NietzscheMonitorDashboard){data.close();host.remove();throw Error('Monitor interface unavailable')}
  const content=document.getElementById('content');
  let dashboard;try{dashboard=NietzscheMonitorDashboard.mount(host,data.request,critical=>content.classList.toggle('monitorCritical',critical),monitor,data.reconnectIfNeeded,data.connectWindow)}
  catch(e){data.close();host.remove();throw e}
  if(reload)reload.onclick=()=>{data.reconnect();dashboard.refresh()};
  const observer=typeof MutationObserver==="function"?new MutationObserver(()=>{if(!area.isConnected)unmount()}):null;
  observer?.observe(document.body,{childList:true,subtree:true});
  mounted={dispose(){observer?.disconnect();dashboard.dispose();data.close();content.classList.remove('monitorCritical');host.remove()}};
 }
 return {mount,unmount,connectStudio:(area,onAuth)=>transport(area,null,onAuth),monitor};
})();
