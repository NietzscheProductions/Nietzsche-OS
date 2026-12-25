'use strict';
/* Check explicit navigations before creating a web view. On macOS
   WKNavigationDelegate also checks site changes inside web tabs. */
window.Sites=(()=>{
  const key='nietzsche.siteApprovals.v1';
  const native=!!(location.protocol==='file:'&&window.webkit?.messageHandlers?.nietzsche)||navigator.userAgent.includes('NietzscheStudio/');
  const own='https://nietzscheproductions.github.io';
  const monitorURL='https://nietzsche-training-monitor.usa-groups-9315.chatgpt.site/';
  function read(){
    try{const a=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(a)?a.filter(s=>{try{return (new URL(s)).origin===s&&/^https?:/.test(s)}catch{return false}}):[]}catch{return []}
  }
  function save(items){
    try{localStorage.setItem(key,JSON.stringify([...new Set(items)]));return true}catch{return false}
  }
  function el(t,txt){const e=document.createElement(t);e.textContent=txt;return e}
  function box(title,details){
    const d=el('dialog','');d.className='siteChoice';d.setAttribute('aria-label',title);
    d.append(el('h2',title),el('p',details));document.body.append(d);
    d.onclose=()=>d.remove();
    return d;
  }
  function btn(txt,fn){
    const b=el('button',txt);b.type='button';b.onclick=fn;return b;
  }
  function external(url){
    if(!native)return window.open(url,'_blank','noopener,noreferrer');
    const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.click();
  }
  function go(raw,open=external){
    let u;
    try{u=new URL(raw)}catch{return false}
    if(!['https:','http:'].includes(u.protocol)||!u.host||u.username||u.password)return false;
    const first=u.origin===own && (u.pathname==='/Nietzsche-OS/'||u.pathname==='/Nietzsche-OS/browser/');
    if(native||first||read().includes(u.origin)){open(u.href);return true}
    const d=box('Open this site?',u.origin);
    d.append(el('small',(u.protocol==='http:'?'This connection uses unencrypted HTTP. ':'')+'Open once lets you visit this site now. Always allow remembers this exact site and port in this browser.'));
    const row=el('div','');
    row.append(btn('Cancel',()=>d.close()),btn('Open once',()=>{d.close();open(u.href)}),
      btn('Always allow',()=>{if(!save([...read(),u.origin])){d.querySelector('small').textContent='Storage unavailable. Choose Open once instead.';return}d.close();open(u.href)}));
    d.append(row);d.showModal();return true;
  }
  function settings(){
    const d=box('Allowed sites',native?'Use the Sites menu in Nietzsche to review or revoke site access.':'Approvals apply to new visits from Nietzsche in this browser. Forget asks again next time. Close an existing tab to end its visit.');
    function refresh(){
      d.querySelectorAll('section').forEach(e=>e.remove());
      const items=read();
      if(!items.length)d.append(el('section','No saved approvals.'));
      for(const name of items){
        const line=el('section','');line.append(el('span',name),btn('Forget',()=>{if(save(read().filter(v=>v!==name)))refresh()}));d.append(line);
      }
    }
    if(!native)refresh();
    const row=el('div','');row.append(btn('Done',()=>d.close()));d.prepend(row);d.showModal();
  }
  return {go,settings,native,monitorURL};
})();
