'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const host = location.protocol === 'file:' && window.webkit?.messageHandlers?.nietzsche;
  const send = (op, id, value) => { if(host)host.postMessage({op,id:id||0,value:value||''}); };
  const engines = new Map([['google','https://www.google.com/search?q='],['duck','https://duckduckgo.com/?q='],['bing','https://www.bing.com/search?q=']]);
  const web = !host && !Sites.native;
  if(web){
    engines.set('wiki','https://en.wikipedia.org/w/index.php?search=');
    $('engine').add(new Option('Wikipedia','wiki'));
    $('engine').value='bing';
  }
  const paths = {
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
    back:'M20 12H4m7-7-7 7 7 7',forward:'M4 12h16m-7-7 7 7-7 7',
    reload:'M20 10a8 8 0 1 0-1 6m1-12v6h-6',home:'M3 10 12 3l9 7v10h-6v-6H9v6H3Z',
    plus:'M5 12h14M12 5v14',close:'M6 6l12 12M6 18 18 6',
    book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    star:'m12 2 3 6.5 7 1-5.1 5 .9 7-5.8-3.2-6.2 3.2 1-7-5-5 7-1z',
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',
    globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
    edit:'m4 15 12-12 5 5-12 12-6 1zM14 5l5 5'
  };
  function icon(el,name){
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
    for (const [attr,val] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true}))svg.setAttribute(attr,val);
    p.setAttribute('d',paths[name]);svg.append(p);el.querySelector('svg')?.remove();el.prepend(svg);
  }
  document.querySelectorAll('[data-icon]').forEach(el=>icon(el,el.dataset.icon));
  const node=(tag,txt,cls)=>{const el=document.createElement(tag);el.textContent=txt||'';if(cls)el.className=cls;return el};
  const storage='nietzsche.browser.start.v1';
  let books=[],editing=-1,serial=0,current,tabs=[],closed=[],timer,editingAddress=false;
  const defaults=web ? [
    {name:'Python',url:'https://docs.python.org/3/'},
    {name:'PyTorch',url:'https://docs.pytorch.org/docs/stable/'},
    {name:'Wikipedia',url:'https://en.wikipedia.org/wiki/Machine_learning'}
  ] : [{name:'Colab',url:'https://colab.research.google.com/'},{name:'GitHub',url:'https://github.com/'},{name:'Hugging Face',url:'https://huggingface.co/'},{name:'Kaggle',url:'https://www.kaggle.com/'}];
  $('sites').onclick=()=>host?send('sites'):Sites.settings();
  const warn=msg=>{clearTimeout(timer);$('toast').textContent=msg;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,4200)};
  const readyUrl=raw=>{
    if(typeof raw!=='string'||raw.length>8192||/[\u0000-\u001f\u007f\\]/.test(raw)||!/^https?:\/\//i.test(raw))return '';
    try {const u=new URL(raw);return u.hostname && !u.username && !u.password ? u.href : ''}catch{return ''}
  };
  function resolve(input,allowSearch){
    const q=input.trim();
    if(!q||q.length>8192||/[\u0000-\u001f\u007f\\]/.test(q))return '';
    if(/^https?:\/\//i.test(q))return readyUrl(q);
    if(/^[a-z][a-z0-9+.\-]*:/i.test(q)&&!/^((localhost)|([a-z0-9.-]+\.[a-z0-9-]+)):\d+([/?#]|$)/i.test(q))return '';
    if(!/\s/.test(q)&&(/^[^/?#]+\.[^/?#]+([/?#]|$)/.test(q)||/^(localhost|\[[a-f0-9:]+\])([/?#:]|$)/i.test(q))){
      return readyUrl('https://'+q);
    }
    if(!allowSearch)return '';
    return readyUrl(engines.get($('engine').value)+encodeURIComponent(q));
  }
  function read(raw){
    try{
      const data=JSON.parse(raw);
      if(engines.has(data?.engine))$('engine').value=data.engine;
      if(Array.isArray(data?.books)){
        const seen=new Set();
        books=data.books.filter(b=>b&&typeof b.name==='string'&&readyUrl(b.url)===b.url&&b.url&&!seen.has(b.url)&&seen.add(b.url)).map(b=>({name:b.name.slice(0,100),url:b.url}));
      }
    }catch{warn('Could not read saved bookmarks.')}
    drawBooks();
  }
  function store(){
    const raw=JSON.stringify({books,engine:$('engine').value});
    if(host)send('save',0,raw);
    else try{localStorage.setItem(storage,raw)}catch{warn('Storage unavailable. Changes only last in this tab.')}
  }
  $('engine').onchange=store;
  function navigate(raw,asNew=false){
    const url=resolve(raw,true);
    if(!url){if(host&&current?.url)send('notice',0,'Use a valid web address without a username or password.');else warn('Enter a search or an HTTP or HTTPS web address.');return}
    if(web){
      const originTab=current;
      Sites.go(url,href=>{
        if(!tabs.includes(originTab))return;
        if(asNew||originTab.kind==='books')newTab();
        else selectTab(originTab);
        WebViews.visit(current,href);
        render();
      });
      return;
    }
    if(!host){Sites.go(url);return}
    if(asNew||current.kind==='books')return newTab(url);
    current.url=url;current.title='';current.error='';current.loading=true;
    editingAddress=false;$('address').blur();render();send('open',current.id,url);
  }
  // A named, fixed Nietzsche tool is opened only by its own launcher.
  // Its separate ChatGPT authorization is still enforced by the monitor host.
  // Arbitrary addresses and other websites always use navigate()/Sites.go().
  function openMonitor(asNew=false){
    if(!web||!current)return;
    if(asNew||current.kind==='books')newTab();
    const href=Sites.monitorURL;
    WebViews.visit(current,href);
    render();
  }
  function anchor(el,url){
    el.href=url;el.target='_blank';el.rel='noopener noreferrer';
    el.onclick=e=>{e.preventDefault();navigate(url,e.metaKey||e.ctrlKey||e.shiftKey)};
    el.onauxclick=e=>{if(e.button===1){e.preventDefault();navigate(url,true)}};
    if(!host)el.removeAttribute('href');
    el.tabIndex=0;el.setAttribute('role','link');el.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();el.click()}};
  }
  const studioURL=$('workspace').href;
  if(!web)anchor($('workspace'),studioURL);
  else{
    if(window!==window.top)$('workspace').hidden=true;
    const resources=$('resources');
    resources.hidden=false;
    for(const [label,domain] of [['GitHub','github.com'],['Hugging Face','huggingface.co'],['Colab','colab.research.google.com'],['Kaggle','www.kaggle.com'],['arXiv','arxiv.org']]){
      const b=node('button',label);b.dataset.link='https://'+domain+'/';
      b.onclick=e=>navigate(b.dataset.link,e.metaKey||e.ctrlKey||e.shiftKey);
      resources.append(b);
    }
    const monitor=node('button','Training Monitor');monitor.dataset.link=Sites.monitorURL;monitor.onclick=e=>openMonitor(e.metaKey||e.ctrlKey||e.shiftKey);resources.append(monitor);
    WebViews.init(navigate);
  }
  $('search').onsubmit=e=>{e.preventDefault();navigate($('query').value)};
  function drawBooks(){
    $('favorites').replaceChildren();$('list').replaceChildren();
    const links=[...books,...defaults.filter(b=>!books.some(a=>a.url===b.url))].slice(0,5);
    for(const b of links){
      const a=node('a',null,'tile'), tile=node('b',b.name.charAt(0).toUpperCase());
      if(defaults.includes(b)){
        tile.dataset.app=b.name;
        if(web&&b.name==='Python')tile.textContent='Py';
        if(web&&b.name==='PyTorch')tile.textContent='PT';
      }
      a.title=b.name;anchor(a,b.url);a.append(tile,node('span',b.name));$('favorites').append(a);
    }
    const add=node('button',null,'tile add'),plus=node('b');
    icon(plus,'plus');add.append(plus,node('span','Add'));add.onclick=()=>editor();$('favorites').append(add);
    const filter=$('filter').value.trim().toLowerCase();
    books.forEach((b,i)=>{
      if(!(b.name+' '+b.url).toLowerCase().includes(filter))return;
      const row=node('div',null,'row'),a=node('a'),edit=node('button'),label=node('span',b.name);
      anchor(a,b.url);label.append(node('small',b.url));a.append(node('b',b.name.charAt(0).toUpperCase(),'tag'),label);
      edit.setAttribute('aria-label','Edit '+b.name);icon(edit,'edit');edit.onclick=()=>editor(i);
      row.append(a,edit);$('list').append(row);
    });
    if(!$('list').children.length)$('list').append(node('p',books.length?'No matching bookmarks.':'No saved bookmarks yet. Add a site to pin it on the start page.'));
  }
  function editor(index=-1,item={}){
    const b=books[index]||item;
    editing=index;$('edTitle').textContent=index===-1?'Add bookmark':'Edit bookmark';
    $('name').value=(b.name||'').slice(0,100);$('link').value=b.url||'';$('remove').hidden=index===-1;$('editError').textContent='';
    if(host)send('display',0);$('editor').showModal();
    (b.url?$('name'):$('link')).focus();
  }
  $('editor').onclose=()=>{drawBooks();if(host||web)render()};
  $('cancel').onclick=()=>$('editor').close();
  $('edit').onsubmit=e=>{
    e.preventDefault();
    const url=resolve($('link').value,false);
    if(!url){$('editError').textContent='Use a valid HTTP or HTTPS address.';return}
    if(books.some((b,i)=>i!==editing&&b.url===url)){$('editError').textContent='That address is already bookmarked.';return}
    const name=$('name').value.trim()||new URL(url).hostname;
    if(editing===-1)books.unshift({name,url});else books[editing]={name,url};
    store();$('editor').close();
  };
  $('remove').onclick=()=>{
    if(editing<0)return;
    if($('remove').textContent!=='Confirm removal'){$('remove').textContent='Confirm removal';return}
    books.splice(editing,1);store();$('editor').close();
  };
  $('editor').addEventListener('close',()=>$('remove').textContent='Remove');
  $('addLink').onclick=()=>editor();$('filter').oninput=drawBooks;
  $('local').textContent=host?'Saved on this Mac. The first five appear on the start page.':'Saved in this browser. The first five appear on the start page.';
  function library(){
    if(host||web){
      const tab=tabs.find(t=>t.kind==='books');
      if(tab)selectTab(tab);else newTab('','books');
    }else{
      $('manage').hidden=!$('manage').hidden;$('start').hidden=!$('manage').hidden;
      $('bookmarks').lastChild.textContent=$('manage').hidden?'Bookmarks':'Start page';
      if(!$('manage').hidden){$('filter').value='';drawBooks();$('filter').focus()}
    }
  }
  $('bookmarks').onclick=$('library').onclick=library;
  if(!host){
    try{read(localStorage.getItem(storage)||'{}')}catch{read('{}');warn('Bookmarks are temporary in this session.')}
    window.addEventListener('storage',e=>{if(e.key===storage)read(e.newValue||'{}')});
    if(!web)return;
  }
  document.body.classList.add(web?'inWeb':'native');$('chrome').hidden=false;$('note').hidden=!web;
  if(web){
    for(const el of document.querySelectorAll('#chrome [title]'))el.title=el.title.replace(/ \(.*⌘.*\)/,'');
    $('address').setAttribute('aria-label','Search or enter a starting address');
    $('address').placeholder='Search or enter URL';
    $('back').title='Previous address opened in Nietzsche';
    $('forward').title='Next address opened in Nietzsche';
  }
  const tabName=t=>t.kind==='books'?'Bookmarks':t.title||(t.url?new URL(t.url).hostname:'New Tab');
  function selectTab(t){
    if(!t)return;
    editingAddress=false;$('address').blur();current=t;$('query').value=t.draft||'';
    render();$('tabs').querySelector('.chosen')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function newTab(url='',kind='page'){
    const t={id:++serial,url:'',kind};
    tabs.push(t);selectTab(t);
    if(url)navigate(url);else if(kind==='books'){$('filter').value='';drawBooks();$('filter').focus()}
    else if(host||serial>1)focusAddress();
  }
  function closeTab(t){
    const i=tabs.indexOf(t);if(i<0)return;
    if(host&&t.url){closed.push(t.url);if(closed.length>12)closed.shift()}
    if(web)WebViews.dispose(t);
    tabs.splice(i,1);send('close',t.id);
    if(!tabs.length)newTab();else if(t===current)selectTab(tabs[Math.min(i,tabs.length-1)]);else render();
  }
  function drawTabs(){
    const bar=$('tabs');
    for(const tab of bar.querySelectorAll('.tab'))if(!tabs.some(t=>t.el===tab))tab.remove();
    for(const t of tabs){
      if(!t.el){
        const box=node('div',null,'tab'),btn=node('button'),close=node('button',null,'close');
        const logo=node('img');logo.src='compass.svg';logo.alt='';btn.append(logo,node('span'));btn.setAttribute('role','tab');
        btn.onclick=()=>selectTab(t);icon(close,'close');close.onclick=()=>closeTab(t);
        box.append(btn,close);bar.append(box);t.el=box;
      }
      const btn=t.el.firstChild;
      t.el.classList.toggle('chosen',t===current);btn.setAttribute('aria-selected',String(t===current));
      btn.title=tabName(t);btn.lastChild.textContent=tabName(t);t.el.lastChild.setAttribute('aria-label','Close '+tabName(t));
    }
  }
  function render(){
    if(!current)return;
    drawTabs();
    const t=current,internal=t.kind==='books',showSite=!!(t.url&&!t.error);
    $('start').hidden=!!t.url||internal;$('manage').hidden=!internal;$('errorPage').hidden=!t.error;
    $('why').textContent=t.error||'';$('page').hidden=showSite;
    if(web)WebViews.show(t);
    $('back').disabled=!t.back;$('forward').disabled=!t.forward;$('reload').disabled=!t.url;
    $('reload').title=web?'Reload starting address':t.loading?'Stop':'Reload (⌘R)';$('reload').setAttribute('aria-label',t.loading?'Stop':'Reload');
    icon($('reload'),t.loading?'close':'reload');
    const saved=books.some(b=>b.url===t.url);
    $('star').disabled=!showSite;$('star').classList.toggle('saved',saved);
    $('star').title=(saved?'Edit bookmark':'Bookmark this page')+(web?' · starting address':' (⌘D)');
    $('star').setAttribute('aria-label',saved?'Edit bookmark':'Bookmark this page');
    const http=t.url.startsWith('http:');
    $('security').classList.toggle('http',http);
    $('security').title=http?'Unencrypted HTTP':t.url?'Web address':'Search or enter an address';
    icon($('security'),t.url?'globe':'search');
    if(!editingAddress)$('address').value=t.url;
    const show=showSite&&!$('editor').open;
    send('display',show?t.id:0);
  }
  function focusAddress(){send('focus');$('address').focus();$('address').select()}
  $('query').oninput=()=>current.draft=$('query').value;
  $('address').onfocus=()=>editingAddress=true;
  $('address').onblur=()=>{editingAddress=false;$('address').value=current.url};
  $('address').onkeydown=e=>{if(e.key==='Escape')$('address').blur()};
  $('location').onsubmit=e=>{e.preventDefault();navigate($('address').value)};
  $('newTab').onclick=()=>newTab();
  $('home').onclick=()=>{if(current.url||current.kind==='books')newTab();else focusAddress()};
  $('star').onclick=()=>{if(!current.url||current.error)return;editor(books.findIndex(b=>b.url===current.url),{name:tabName(current),url:current.url})};
  for(const cmd of ['back','forward','reload'])$(cmd).onclick=()=>{
    if(web){
      const t=current, at=t.at+({back:-1,forward:1,reload:0})[cmd], url=t.history?.[at];
      if(!url)return;
      const move=href=>{if(current===t){WebViews.visit(t,href,at);render()}};
      if(cmd==='reload')move(url);else Sites.go(url,move);
      return;
    }
    if(cmd==='reload'&&current.error)return navigate(current.url);
    send(cmd==='reload'&&current.loading?'stop':cmd,current.id);
  };
  $('retry').onclick=()=>navigate(current.url);
  if(web){
    $('tabs').onkeydown=e=>{
      const i=tabs.findIndex(t=>t.el.firstChild===e.target);
      if(i<0||!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
      e.preventDefault();
      const offset=e.key==='ArrowRight'?1:-1;
      const dest=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+offset+tabs.length)%tabs.length;
      selectTab(tabs[dest]);current.el.firstChild.focus();
    };
    newTab();
    // Opening the dedicated Training Monitor tool displays it in this tab.
    if(new URLSearchParams(location.search).get('tool')==='monitor')openMonitor();
    return;
  }
  window.nativeEvent=(event)=>{
    const {op,id,value}=event;
    if(op==='init'){read(value||'{}');newTab(studioURL);return}
    if(op==='denied'){
      const t=tabs.find(t=>t.id===id);if(!t)return;
      t.url=readyUrl(value);t.error='';t.loading=false;t.title='';
      if(t===current){editingAddress=false;render()}else drawTabs();
      return;
    }
    if(op==='failedSave'){warn('Bookmarks could not be saved.');return}
    if(!current)return;
    if(op==='state'){
      const tab=tabs.find(t=>t.id===id);if(!tab)return;
      if(readyUrl(value.url))tab.url=value.url;
      tab.title=String(value.title||'').slice(0,256);tab.loading=value.loading;tab.back=value.back;tab.forward=value.forward;
      if(value.error)tab.error=value.error;else if(value.committed)tab.error='';
      if(current===tab)render();else drawTabs();return;
    }
    if($('editor').open)return;
    if(op==='open'&&readyUrl(value))newTab(value);
    if(op==='new')newTab();
    if(op==='close')closeTab(current);
    if(op==='reopen'&&closed.length)newTab(closed.pop());
    if(op==='focus')focusAddress();
    if(op==='bookmarks')library();
    if(op==='cycle')selectTab(tabs[(tabs.indexOf(current)+Number(value)+tabs.length)%tabs.length]);
    if(op==='tab')selectTab(tabs[Number(value)===9?tabs.length-1:Number(value)-1]);
    if(['back','forward','reload','star','home'].includes(op))$(op).click();
  };
  send('ready');
})();
