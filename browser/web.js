'use strict';
// Only the web edition needs a frame viewer. Native tabs use WKWebView.
window.WebViews=(()=>{
  const views=document.getElementById('views');
  const restricted=new Set(['github.com','www.github.com','huggingface.co','www.kaggle.com','kaggle.com',
    'colab.research.google.com','arxiv.org','www.google.com','google.com','duckduckgo.com','www.duckduckgo.com']);
  let navigate;
  function node(tag,label,cls){
    const el=document.createElement(tag);
    if(label)el.textContent=label;
    if(cls)el.className=cls;
    return el;
  }
  function button(label,fn,cls){
    const el=node('button',label,cls);el.type='button';el.onclick=fn;return el;
  }
  function outside(url,label='Open externally ↗'){
    const a=node('a',label,'outLink');
    a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';
    a.title='Open this link in your system browser';return a;
  }
  function show(tab){
    views.hidden=!tab.panel;
    // Never reparent live frames. Reparenting would reload the other tabs.
    for(const child of views.children)child.hidden=child!==tab.panel;
  }
  function dispose(tab){
    tab.request?.abort();tab.request=null;
    tab.panel?.remove();tab.panel=null;
  }
  function visit(tab,href,at){
    const u=new URL(href);
    const isMonitor=!!Sites.monitorURL&&u.origin===new URL(Sites.monitorURL).origin;
    dispose(tab);
    if(at===undefined){
      tab.history=(tab.history||[]).slice(0,(tab.at??-1)+1);
      tab.history.push(href);
      if(tab.history.length>60)tab.history.shift();
      at=tab.history.length-1;
    }
    tab.at=at;tab.url=href;tab.title=isMonitor?'Training Monitor':'';tab.back=at>0;tab.forward=at<tab.history.length-1;
    const panel=tab.panel=node('section',null,'webPanel');
    panel.setAttribute('aria-label',u.host);views.append(panel);show(tab);
    const outer=window.frameElement;
    if(['researchBrowser','monitorBrowser'].includes(outer?.id))outer.onVisit?.();
    // The CSP source is constructed from a parsed, literal HTTPS host only.
    const canFrame=u.protocol==='https:' && /^[a-z0-9.-]+$/i.test(u.hostname)
      && u.origin!==location.origin;
    const noFrame=u.protocol==='http:'?'This workspace uses HTTPS. An HTTP page needs a separate browser window.':
      u.origin===location.origin?'This address belongs to the workspace. Use the desktop to open it.':
      !canFrame?'This address needs a separate browser window.':
      'This site usually blocks embedded pages. You can keep this tab here or open the link in your browser.';
    function help(message,other){
      panel.replaceChildren();
      const area=node('div',null,'helpArea'),card=node('section',null,'viewCard');
      const label=node('strong','NIETZSCHE   /   RESEARCH');
      const actions=node('div',null,'viewActions');
      card.append(label,node('h2',isMonitor?'Private training monitor':u.hostname),node('p',isMonitor?message+' The monitor uses a separate ChatGPT sign-in; Nietzsche OS never reads or copies its training data.':message),actions);
      area.append(card);panel.append(area);
      if(other)actions.append(button('Review '+other.host,()=>navigate(other.origin+'/',true),'pill'));
      if(canFrame)actions.append(button(isMonitor?'Reload inside Nietzsche':'Try in tab',embed));
      if(u.protocol==='http:'){
        const secure=new URL(href);secure.protocol='https:';
        actions.append(button('Try HTTPS',()=>navigate(secure.href),'pill'));
      }
      actions.append(outside(href,isMonitor?'Sign in separately if needed':'Open externally ↗'));
      const query=u.searchParams.get('q');
      if(query&&['google.com','www.google.com','duckduckgo.com','www.duckduckgo.com'].includes(u.hostname))
        actions.prepend(button('Search with Bing here',()=>navigate('https://www.bing.com/search?q='+encodeURIComponent(query)),'pill'));
      if(u.protocol==='https:'&&['github.com','huggingface.co'].includes(u.host))directory(tab,card,u);
    }
    function embed(){
      tab.request?.abort();
      panel.replaceChildren();
      const status=node('div',null,'viewBar'),hint=node('span',isMonitor?'Private monitor · separate ChatGPT sign-in':'Address bar shows the starting link');
      hint.title='The address and bookmark refer to the link you entered. Links inside this page may change the view.';
      status.append(hint,button('Page not showing?',()=>help(isMonitor?'If the private monitor does not load, open it separately to sign in. Embedded sign-in can be blocked by the browser.':'Some sites block embedded views or require browser features. Try the original address again or open it separately.')),outside(href));
      // Apply a separate policy to each tab, so permission for one origin
      // does not allow a second site to silently take over that frame.
      const wrapper=node('iframe',null,'webSurface');
      wrapper.title='View of '+u.host;
      panel.append(status,wrapper);
      const doc=wrapper.contentDocument;
      const policy=doc.createElement('meta');
      policy.httpEquiv='Content-Security-Policy';
      policy.content="default-src 'none'; base-uri 'none'; form-action 'none'; frame-src "+u.origin;
      doc.head.append(policy);
      doc.body.style.margin='0';
      doc.addEventListener('securitypolicyviolation',e=>{
        if(e.effectiveDirective!=='frame-src'||!wrapper.isConnected)return;
        let other;
        try{other=new URL(e.blockedURI)}catch{}
        if(other?.protocol==='https:'&&other.origin!==u.origin){
          help('This page tried to visit '+other.origin+'. The browser only shared the site address. Review it to open its home page in a new tab.',other);
        }else help('This page requested a destination the tab could not display.');
      });
      const site=doc.createElement('iframe');
      site.title=u.hostname;
      if(isMonitor){
        // OpenAI Sites sends a credential-free login-required status from its
        // iframe. Validate both origin and the exact child window; never receive
        // credentials or treat messages as proof of authentication.
        wrapper.contentWindow?.addEventListener('message',event=>{
          if(!wrapper.isConnected||event.origin!==u.origin||event.source!==site.contentWindow||event.data?.type!=='openai-sites-login-required')return;
          hint.textContent='ChatGPT sign-in required · sign in separately, then reload this tab';
          if(!status.querySelector('.monitorSignIn')){
            const signIn=outside(Sites.monitorURL,'Sign in to monitor');signIn.classList.add('monitorSignIn');
            status.append(signIn,button('Reload inside Nietzsche',embed));
          }
        });
      }
      // The owner-approved private monitor needs its own origin for authenticated API calls.
      // This exception is exact-origin only; the wrapper still disallows navigation elsewhere and the monitor cannot access the OS origin.
      site.setAttribute('sandbox',isMonitor?'allow-scripts allow-forms allow-same-origin':'allow-scripts allow-forms');
      site.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'; display-capture 'none'; payment 'none'");
      site.referrerPolicy='no-referrer';
      site.style.cssText='display:block;width:100vw;height:100vh;border:0;background:white';
      site.src=href;
      doc.body.append(site);
    }
    if(!canFrame||restricted.has(u.hostname))help(noFrame);else embed();
  }
  // Offer useful in-tab results where the site itself disallows framing.
  // Only a submitted query, after approval, contacts the public catalog.
  function directory(tab,card,u){
    const github=u.host==='github.com',service=github?'GitHub':'Hugging Face';
    const title=github?'Search public repositories':'Search public models';
    const box=node('form',null,'catalog'),input=node('input'),submit=node('button','Search','pill');
    const info=node('p','Results from '+service+' stay in this tab.'),list=node('div',null,'matches');
    input.type='search';input.required=true;input.maxLength=180;input.placeholder=title;input.setAttribute('aria-label',title);
    info.setAttribute('role','status');
    box.append(input,submit);card.append(box,info,list);
    box.onsubmit=event=>{
      event.preventDefault();
      const q=input.value.trim();if(!q)return;
      const endpoint=new URL(github?'https://api.github.com/search/repositories':'https://huggingface.co/api/models');
      endpoint.searchParams.set(github?'q':'search',q);endpoint.searchParams.set(github?'per_page':'limit','10');
      Sites.go(endpoint.href,async approved=>{
        if(!card.isConnected)return;
        tab.request?.abort();
        const request=tab.request=new AbortController();
        const timer=setTimeout(()=>request.abort(),15000);
        info.textContent='Searching '+service+'…';list.replaceChildren();
        try{
          const response=await fetch(approved,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:request.signal});
          if(!response.ok)throw Error();
          const data=await response.json();
          if(!card.isConnected||request!==tab.request)return;
          const rows=github?data.items:data;
          for(const r of rows.slice(0,10)){
            const name=github?r.full_name:r.id;
            if(typeof name!=='string'||!/^[-a-zA-Z0-9_.]+(\/[-a-zA-Z0-9_.]+)?$/.test(name)||name.split('/').some(s=>s==='.'||s==='..'))continue;
            const item=node('article');
            item.append(node('b',name),node('p',github?r.description:r.pipeline_tag),
              node('small',Number(github?r.stargazers_count:r.downloads).toLocaleString()+(github?' stars':' downloads')),outside(u.origin+'/'+name));
            list.append(item);
          }
          info.textContent=list.children.length?'Top results from '+service:'No matches. Try another search.';
        }catch{
          if(card.isConnected&&tab.request===request)info.textContent=service+' search is unavailable. Try again later.';
        }finally{clearTimeout(timer)}
      });
    };
  }
  return {init:fn=>navigate=fn,visit,dispose,show};
})();
