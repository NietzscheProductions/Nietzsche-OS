// Nietzsche OS CRM. All persisted fields are flat workspace records.
// A crmRef identifies one contact, company or deal by stable ID, never by label.
window.CRM = (() => {
  'use strict';
  const collections = {contact:'contacts', company:'crmCompanies', deal:'crmDeals'};
  const stages = ['Discovery','Qualified','Proposal','Negotiation','Won','Lost'];
  const odds = [10,30,60,80,100,0];
  const statuses = ['Lead','Prospect','Client','Partner','Inactive'];
  const kinds = ['Note','Call','Email','Meeting'];
  const tabs = ['Contacts','Companies','Pipeline','Follow-ups','Activity'];
  const names = {contact:'Contact',company:'Company',deal:'Deal'};
  const emptyUI = () => ({tab:'Contacts',filter:'',search:'',sort:'',view:'Board',trail:[]});
  let ui = emptyUI();
  const clean = x => String(x ?? '').trim();
  const key = x => clean(x).toLowerCase();
  const companyKey = s => key(s).replace(/\s+/g,' ');
  const ref = (kind,r) => kind+':'+r.id;
  const type = link => String(link||'').split(':')[0];
  const records = kind => state[collections[kind]];
  const open = d => !['Won','Lost'].includes(d.stage);
  const total = rows => rows.reduce((sum,d)=>sum+d.cents,0);
  const amount = n => (n/100).toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:n%100?2:0});
  const match = (...fields) => fields.some(x=>key(x).includes(key(ui.search)));
  const byName = (a,b) => a.name.localeCompare(b.name);
  const byDue = (a,b) => (a.due||'9999').localeCompare(b.due||'9999');
  const current = () => ui.trail.at(-1);
  const dueNow = t => !t.done && (isOverdue(t) || t.due===isoDay());
  const refValid = s => typeof s==='string' && /^(contact|company|deal):[\w.-]+$/.test(s);
  const dateValid = s => typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  const stamp = () => new Date().toISOString();
  const newCompany = (name,id=uid('org')) => ({id,name});
  const when = day => {
    if(!day) return 'No date';
    if(day===isoDay() || day===dateOffset(1))return prettyDate(day);
    if(!dateValid(day))return esc(day);
    return new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',
      ...(day.slice(0,4)===isoDay().slice(0,4)?{}:{year:'numeric'})});
  };

  // Old contacts had free-text company names. Preserve their original fields,
  // assign repeatable IDs in memory and persist only on the next user edit.
  function normalizeCRM(next){
    const companies = new Map(next.crmCompanies.map(c=>[companyKey(c.name),c]));
    const ids = new Set(next.crmCompanies.map(c=>c.id));
    for(const c of next.contacts){
      if(c.companyId && ids.has(c.companyId))continue;
      const name=clean(c.company);
      if(!name)continue;
      const k=companyKey(name);
      if(!companies.has(k)){
        let id='org.'+c.id;
        while(ids.has(id))id+='.';
        const org=newCompany(name,id);
        ids.add(id);companies.set(k,org);next.crmCompanies.push(org);
      }
      c.companyId=companies.get(k).id;
    }
    const refs=new Set(Object.entries(collections).flatMap(([kind,k])=>next[k].map(r=>ref(kind,r))));
    function validLink(link){return refValid(link)&&refs.has(link)}
    for(const d of next.crmDeals){
      if(!validLink(d.crmRef) || type(d.crmRef)==='deal' || !stages.includes(d.stage) ||
          !Number.isSafeInteger(d.cents) || d.cents<0 || !Number.isInteger(d.probability) ||
          d.probability<0 || d.probability>100 || (d.closeDate && !dateValid(d.closeDate)))
        throw Error('Invalid deal in workspace backup.');
    }
    for(const a of next.crmLog){
      if(!validLink(a.crmRef) || !dateValid(a.date) || typeof a.kind!=='string' ||
          typeof a.created!=='string' || typeof a.details!=='string')throw Error('Invalid CRM activity.');
    }
    for(const t of next.tasks)if(t.crmRef && (!validLink(t.crmRef) || (t.due && !dateValid(t.due))))
      throw Error('Invalid CRM follow-up.');
    return next;
  }
  function parseAmount(text){
    if(!/^\d+(\.\d{1,2})?$/.test(text))throw Error('Enter a dollar amount with up to two decimal places.');
    const [dollars,cents='']=text.split('.');
    const n=Number(dollars+cents.padEnd(2,'0'));
    if(!Number.isSafeInteger(n) || n>99999999999999)throw Error('Check the deal amount.');
    return n;
  }
  function summary(deals){
    const active=deals.filter(open),won=deals.filter(d=>d.stage==='Won');
    const closed=deals.length-active.length;
    return {count:active.length,pipeline:total(active),won:total(won),wins:won.length,
      weighted:Math.round(active.reduce((n,d)=>n+d.cents*d.probability,0)/100),
      rate:closed?Math.round(100*won.length/closed):null};
  }

  // Rebuild the relationship index from the current workspace for each view.
  // No contact details, lookup tables or selections are stored outside the account.
  function index(){
    const rows=new Map(), related=new Map(), follow=new Map(), history=new Map();
    const add=(map,k,v)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(v)};
    for(const kind of Object.keys(collections)){
      for(const r of records(kind))rows.set(ref(kind,r),r);
    }
    function parent(link){
      const r=rows.get(link);
      if(type(link)==='deal')return r?.crmRef;
      if(type(link)==='contact' && r?.companyId)return 'company:'+r.companyId;
    }
    function each(link,fn){
      for(let k=link;k && rows.has(k);k=parent(k))fn(k);
    }
    for(const [link,r] of rows)each(parent(link),p=>add(related,p,link));
    const tasks=state.tasks.filter(t=>t.crmRef && rows.has(t.crmRef)).sort((a,b)=>Number(a.done)-Number(b.done)||byDue(a,b));
    for(const t of tasks)each(t.crmRef,k=>add(follow,k,t));
    const entries=state.crmLog.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.created.localeCompare(a.created));
    for(const a of entries)each(a.crmRef,k=>add(history,k,a));
    const name=link=>rows.get(link)?.name||'';
    const label=link=>[name(link),name(parent(link)),name(parent(parent(link)))].filter(Boolean).join(' · ');
    return {rows,name,label,parent,tasks,entries,
      tasksFor:k=>follow.get(k)||[],logsFor:k=>history.get(k)||[],
      children:(k,kind)=>(related.get(k)||[]).filter(s=>type(s)===kind).map(s=>rows.get(s))};
  }
  function log(link,kind,details,date=isoDay()){
    state.crmLog.unshift({id:uid('act'),name:kind,kind,crmRef:link,details,date,created:stamp()});
  }
  function taskChange(t,previous){
    if(!t.crmRef)return;
    const action=previous===undefined?(t.done?'Completed':'Scheduled'):t.done!==previous?(t.done?'Completed':'Reopened'):'Updated';
    log(t.crmRef,'Follow-up',action+' · '+t.title+(t.due?' · '+t.due:''));
  }
  function ensureCompany(name){
    if(!name)return;
    let org=state.crmCompanies.find(r=>companyKey(r.name)===companyKey(name));
    if(!org){org=newCompany(name);state.crmCompanies.unshift(org)}
    return org;
  }
  function assignCompany(contact){
    const org=ensureCompany(contact.company);
    contact.company=org?.name||'';contact.companyId=org?.id||'';
  }
  function move(id,stage){
    const d=state.crmDeals.find(r=>r.id===id);
    if(!d || d.stage===stage || !stages.includes(stage))return;
    const before=d.stage;
    d.stage=stage;d.probability=odds[stages.indexOf(stage)];
    d.outcome='';
    d.closedOn=open(d)?'':isoDay();
    log(ref('deal',d),'Stage',before+' → '+stage);
    logChange(d.name+' · '+before+' → '+stage);
    paint();
    if(!open(d) && !current())notify(d.name+' · '+stage,'View closed deals in Pipeline → List.');
  }

  const paths={
    contact:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12.5 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M19 7v7m-3.5-3.5h7',
    company:'M4 21V4l11-2v19 M15 9h5v12 M2 21h20 M8 7h.5M11 7h.5M8 11h.5M11 11h.5M8 15h.5M11 15h.5',
    deal:'M3 6h18v14H3z M8 6V3h8v3 M3 11q9 4 18 0M12 12v3',
    forecast:'M3 18l6-7 4 4 8-10M15 5h6v6',
    won:'M21 11v1a9 9 0 1 1-5.2-8.16 M8 11l4 4L22 4',
    date:'M3 5h18v16H3z M7 3v4m10-4v4 M3 10h18 M8 15h3m3 0h2',
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
    plus:'M12 5v14M5 12h14',back:'M20 12H4m7-7-7 7 7 7',
    download:'M12 3v12m-5-5 5 5 5-5 M4 16v5h16v-5',
    upload:'M12 15V3m-5 5 5-5 5 5 M4 16v5h16v-5',
    log:'M5 3h14v18H5z M9 8h6m-6 4h6m-6 4h4',
    check:'M4 12l5 5L20 6',arrow:'M9 6l6 6-6 6',edit:'M4 16 17 3l4 4L8 20l-5 1z M14 6l4 4',
    board:'M3 4h4v16H3z M10 4h4v11h-4z M17 4h4v8h-4z',
    list:'M4 6h1m3 0h12M4 12h1m3 0h12M4 18h1m3 0h12',
    clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2'
  };
  const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
  const btn=(action,title,id='',symbol='',style='')=>`<button type="button" class="cr-btn ${style}" data-cr="${action}" data-key="${esc(id)}">${symbol?icon(symbol):''}${esc(title)}</button>`;
  const linkTo=(link,label)=>btn('detail',label,link,'','cr-link');
  const tag=(s,variant='')=>`<span class="cr-tag ${variant}">${esc(s)}</span>`;
  const stageTag=s=>tag(s,'cr-s'+stages.indexOf(s));
  const statusTag=s=>tag(clean(s)||'Lead','cr-s'+([0,2,4,1,5][statuses.indexOf(clean(s)||'Lead')]??0));
  const dateText=t=>`<span class="${isOverdue(t)?'cr-overdue':''}">${when(t.due)}</span>`;
  const person=(kind,r,sub='')=>{
    const letters=clean(r.name).split(/\s+/).slice(0,2).map(x=>Array.from(x)[0]).join('').toUpperCase();
    return `<button class="cr-person" data-cr="detail" data-key="${esc(ref(kind,r))}">
      <span aria-hidden="true" class="cr-avatar ${kind}">${kind==='contact'?esc(letters):icon(kind)}</span>
      <span><b>${esc(r.name||'Unnamed '+kind)}</b>${sub?`<small>${esc(sub)}</small>`:''}</span></button>`;
  };
  const select=(id,label,values,selected)=>`<select aria-label="${label}" id="${id}">${options(values,selected)}</select>`;
  const allStatuses=()=>[...new Set([...statuses,...state.contacts.map(c=>clean(c.status)).filter(Boolean)])];
  const isRecordTab=()=>['Contacts','Companies','Pipeline'].includes(ui.tab);
  function stats(x){
    const s=summary(state.crmDeals),due=x.tasks.filter(dueNow),overdue=due.filter(isOverdue).length;
    const metric=(id,label,big,detail,symbol)=>`<button class="cr-summary" data-cr="metric" data-key="${id}">
      <span>${icon(symbol)}${label}</span><strong>${big}</strong><small>${detail}</small></button>`;
    return `<div class="cr-stats">
      ${metric('open','Open pipeline',amount(s.pipeline),s.count+' open deal'+(s.count===1?'':'s'),'deal')}
      ${metric('weighted','Forecast',amount(s.weighted),'Weighted by probability','forecast')}
      ${metric('won','Won to date',amount(s.won),s.rate===null?'No closed deals':s.wins+' won · '+s.rate+'% win rate','won')}
      ${metric('due','Follow-ups due',due.length,due.length?`${due.length-overdue} today${overdue?` · <span class="cr-overdue">${overdue} overdue</span>`:'' }`:'All caught up','date')}
    </div>`;
  }
  function toolbar(){
    const filters={
      'Contacts':['All statuses',...allStatuses()],
      'Companies':['All companies','With open deals','Without open deals'],
      'Pipeline':ui.view==='Board'?['Open deals','Closing this month','Past expected close','No follow-up']:['All deals','Open deals','Closing this month','Past expected close','No follow-up',...stages],
      'Follow-ups':['Open tasks','Due or overdue','Overdue','Today','Upcoming','Completed','All tasks'],
      'Activity':['All activity',...kinds,'Stage','Follow-up','Record']
    }[ui.tab];
    const sorts={
      'Contacts':['Name A–Z','Latest activity','Next follow-up'],
      'Companies':['Name A–Z','Highest value'],
      'Pipeline':['Next close','Highest value','Name A–Z']
    }[ui.tab];
    const pipeline=ui.tab==='Pipeline';
    return `<div class="cr-tools">
      <label class="cr-find">${icon('search')}<input id="crmQuery" aria-label="Search ${ui.tab}" type="search" value="${esc(ui.search)}" placeholder="Search ${ui.tab.toLowerCase()}…"></label>
      ${select('crmFilter','Filter '+ui.tab,filters,ui.filter)}
      ${sorts?select('crmSort','Sort '+ui.tab,sorts,ui.sort):''}
      <div class="cr-actions">
      ${pipeline?`<div class="cr-switch">${['Board','List'].map(v=>btn('view',v,v,v.toLowerCase(),ui.view===v?'is-active':'')).join('')}</div>`:''}
      ${ui.tab==='Contacts'?btn('import','Import CSV','','upload'):''}
      ${isRecordTab()?btn('export','Export CSV','','download'):''}
      </div>
    </div>`;
  }
  function filtered(x){
    const f=ui.filter,sort=ui.sort;
    function visibleDeal(d){
      if(!match(d.name,x.label(d.crmRef),d.notes))return false;
      if(f==='No follow-up')return open(d) && !x.tasksFor(ref('deal',d)).some(t=>!t.done);
      if(f==='Closing this month')return open(d) && d.closeDate?.slice(0,7)===isoDay().slice(0,7);
      if(f==='Past expected close')return open(d) && d.closeDate && d.closeDate<isoDay();
      if(ui.view==='Board'||f==='Open deals')return open(d);
      return !f||f==='All deals'||f===d.stage;
    }
    switch(ui.tab){
      case 'Contacts':{
        const next=c=>x.tasksFor(ref('contact',c)).find(t=>!t.done)?.due || '9999';
        const last=c=>x.logsFor(ref('contact',c))[0]?.date||'';
        return state.contacts.filter(c=>(!f || f==='All statuses' || (clean(c.status)||'Lead')===f) &&
          match(c.name,c.email,c.company,c.job,c.phone,c.source,c.notes,c.tags))
          .sort((a,b)=>(sort==='Next follow-up'?next(a).localeCompare(next(b)):sort==='Latest activity'?last(b).localeCompare(last(a)):0)||byName(a,b));
      }
      case 'Companies':{
        const active=c=>x.children(ref('company',c),'deal').filter(open);
        return state.crmCompanies.filter(c=>match(c.name,c.industry,c.website,c.phone,c.notes) &&
          (!f||f==='All companies'||(f==='With open deals'?active(c).length:!active(c).length)))
          .sort((a,b)=>(sort==='Highest value'?total(active(b))-total(active(a)):0)||byName(a,b));
      }
      case 'Pipeline':
        return state.crmDeals.filter(visibleDeal).sort((a,b)=>
          (sort==='Highest value'?b.cents-a.cents:sort==='Name A–Z'?0:(a.closeDate||'9999').localeCompare(b.closeDate||'9999'))||byName(a,b));
      case 'Follow-ups':
        return x.tasks.filter(t=>match(t.title,x.label(t.crmRef),t.priority) && (
          f==='All tasks'?true:f==='Completed'?t.done:f==='Due or overdue'?dueNow(t):
          f==='Overdue'?isOverdue(t):f==='Today'?!t.done && t.due===isoDay():
          f==='Upcoming'?!t.done && t.due>isoDay():!t.done));
      case 'Activity':
        return x.entries.filter(a=>(!f||f==='All activity'||a.kind===f) && match(a.details,a.kind,x.label(a.crmRef)));
    }
  }
  function empty(){
    const filtered=ui.search || (ui.filter && !['All statuses','All companies','All deals','All activity','Open deals','Open tasks'].includes(ui.filter));
    const [symbol,title,copy,action]={
      'Contacts':['contact','Add your first contact','Start with one person or bring in a contact list from a CSV file.',btn('new','New contact','contact','plus','cr-primary')+btn('import','Import CSV','','upload')],
      'Companies':['company','No companies yet','Add a company here or enter one when creating a contact.',btn('new','New company','company','plus','cr-primary')],
      'Pipeline':['deal','No open deals','Create a deal to track its value and expected close.',btn('new','New deal','deal','plus','cr-primary')+btn('view','All deals','List','list')],
      'Follow-ups':['date','No open follow-ups','Schedule your next call, meeting or email. It will also appear in Tasks.',btn('follow','Schedule follow-up','','plus','cr-primary')],
      'Activity':['log','No activity yet','Log a call, email, meeting or note on a CRM record.',btn('log','Log activity','','plus','cr-primary')]
    }[ui.tab];
    return `<div class="cr-empty"><span>${icon(filtered?'search':symbol)}</span>
      <h3>${filtered?'No matching records':title}</h3><p>${filtered?'Try a different search or filter.':copy}</p>
      <div class="cr-actions">${filtered?btn('clear','Clear filters'):action}</div></div>`;
  }
  function table(labels,rows){
    return `<div class="cr-tablewrap"><table><thead><tr>${labels.map(s=>`<th scope="col">${esc(s)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(cells=>`<tr>${cells.map((cell,i)=>`<td data-head="${esc(labels[i])}">${cell||'—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  const emailLink=s=>/^[^\s@]+@[^\s@]+$/.test(s||'')?`<a href="mailto:${encodeURIComponent(s).replace('%40','@')}">${esc(s)}</a>`:esc(s);
  const phoneLink=s=>s?`<a href="tel:${encodeURIComponent(clean(s).replace(/[^\d+]/g,''))}">${esc(s)}</a>`:'';
  function nextAction(x,link){
    const t=x.tasksFor(link).find(r=>!r.done);
    return t?`<button type="button" class="cr-next" data-cr="task" data-key="${esc(t.id)}">${dateText(t)}<small>${esc(t.title)}</small></button>`:btn('follow','Follow-up',link,'plus','cr-link');
  }
  function directory(x,rows){
    if(ui.tab==='Contacts')return table(['Name','Company','Status','Email','Next follow-up'],rows.map(r=>[
      person('contact',r,r.job||r.phone),r.companyId && x.name('company:'+r.companyId)?linkTo('company:'+r.companyId,x.name('company:'+r.companyId)):esc(r.company),
      statusTag(r.status),emailLink(r.email)||phoneLink(r.phone),nextAction(x,ref('contact',r))
    ]));
    return table(['Company','Contacts','Open deals','Pipeline','Next follow-up'],rows.map(c=>{
      const k=ref('company',c),ds=x.children(k,'deal').filter(open);
      return [person('company',c,c.industry||c.website),String(x.children(k,'contact').length),String(ds.length),amount(total(ds)),nextAction(x,k)];
    }));
  }
  function stageSelect(r){
    return `<select class="cr-stage cr-s${stages.indexOf(r.stage)}" aria-label="Stage for ${esc(r.name)}" data-stage-for="${esc(r.id)}">${options(stages,r.stage)}</select>`;
  }
  function pipeline(x,rows){
    if(ui.view==='List')return table(['Deal','Value','Probability','Stage','Close date','Next follow-up'],rows.map(r=>[
      person('deal',r,x.label(r.crmRef)),amount(r.cents),r.probability+'%',stageSelect(r),when(r.closedOn||r.closeDate),nextAction(x,ref('deal',r))
    ]));
    return `<div class="cr-board">${stages.slice(0,4).map((s,i)=>{
      const deals=rows.filter(d=>d.stage===s);
      return `<section data-lane="${s}" class="cr-lane cr-s${i}"><div class="cr-lane-head"><b>${s}</b><span>${deals.length}</span>
        <button data-cr="stageAdd" aria-label="Add deal in ${s}" data-key="${s}">${icon('plus')}</button></div>
        <div class="cr-subtotal">${amount(total(deals))}</div>
        ${deals.map(d=>`<article draggable="true" data-drag="${esc(d.id)}">
          <button class="cr-open" data-cr="detail" data-key="${esc(ref('deal',d))}">
            <b>${esc(d.name)}</b><small>${esc(x.label(d.crmRef))}</small>
            <strong>${amount(d.cents)}<span>${d.probability}%</span></strong>
          </button>
          <div class="cr-close ${d.closeDate && d.closeDate<isoDay()?'cr-overdue':''}">${icon('date')}${d.closeDate?'Close '+when(d.closeDate):'No close date'}</div>
          ${stageSelect(d)}
          <div class="cr-next-step">${nextAction(x,ref('deal',d))}</div></article>`).join('')||btn('stageAdd','Add deal',s,'plus','cr-dashed')}
        </section>`;
    }).join('')}</div>`;
  }
  function followList(x,rows){
    return rows.map(t=>`<div class="cr-row ${t.done?'cr-done':''}">
      <button class="cr-tick" data-cr="toggle" data-key="${esc(t.id)}" aria-label="${t.done?'Reopen':'Complete'} ${esc(t.title)}">${t.done?icon('check'):''}</button>
      <div class="cr-grow">${btn('task',t.title,t.id,'','cr-link cr-title')}${linkTo(t.crmRef,x.label(t.crmRef))}</div>
      <small>${esc(t.priority)}</small>${dateText(t)}</div>`).join('');
  }
  function timeline(x,rows){
    return rows.map(a=>`<div class="cr-row cr-entry"><span class="cr-dot"></span><div class="cr-grow">
      <div class="cr-line"><b>${esc(a.kind)}</b>${linkTo(a.crmRef,x.label(a.crmRef))}<small>${when(a.date)}</small></div>
      <p>${esc(a.details)}</p></div></div>`).join('');
  }
  function results(x){
    const rows=filtered(x);
    const label=({'Pipeline':'deal','Activity':'entry','Companies':'company','Contacts':'contact','Follow-ups':'follow-up'})[ui.tab];
    const heading=rows.length+' '+(rows.length===1?label:label==='entry'?'entries':label==='company'?'companies':label+'s');
    const counts=ui.tab==='Contacts' && rows.length && (!ui.filter || ui.filter==='All statuses')?
      statuses.slice(0,3).map(s=>{
        const n=rows.filter(c=>(clean(c.status)||'Lead')===s).length;
        return n?' · '+n+' '+key(s)+(n===1?'':'s'):'';
      }).join(''):'';
    return `<div class="cr-count" role="status">${heading}${counts}${ui.tab==='Pipeline'&&rows.length?' · '+amount(total(rows)):''}</div>`+
      (!rows.length?empty():ui.tab==='Pipeline'?pipeline(x,rows):ui.tab==='Follow-ups'?`<div class="cr-panel">${followList(x,rows)}</div>`:
      ui.tab==='Activity'?`<div class="cr-panel">${timeline(x,rows)}</div>`:directory(x,rows));
  }


  const panel=(title,body,action='')=>`<section class="cr-panel"><div class="cr-head"><h3>${title}</h3>${action}</div>${body}</section>`;
  const hint=s=>`<p class="cr-hint">${s}</p>`;
  function detail(x,link){
    const r=x.rows.get(link),kind=type(link),parent=x.parent(link),people=x.children(link,'contact'),deals=x.children(link,'deal');
    const facts=kind==='deal'?
      [['Amount',amount(r.cents)],['Stage',stageSelect(r)],['Probability',r.probability+'%'],['Expected close',when(r.closeDate)],
       ['Closed',r.closedOn?when(r.closedOn):''],['Outcome',esc(r.outcome)]]:
      kind==='contact'?
      [['Status',statusTag(r.status)],['Job title',esc(r.job)],['Email',emailLink(r.email)],['Phone',phoneLink(r.phone)],['Source',esc(r.source)],['Tags',esc(r.tags)]]:
      [['Industry',esc(r.industry)],['Website',esc(r.website)],['Phone',phoneLink(r.phone)],['Location',esc(r.location)]];
    if(parent)facts.unshift([names[type(parent)],linkTo(parent,x.name(parent))]);
    if(kind!=='deal')facts.push(['Open pipeline',amount(total(deals.filter(open)))]);
    const info=`<dl>${facts.filter(([,value])=>value).map(([label,v])=>`<div><dt>${label}</dt><dd>${v}</dd></div>`).join('')}</dl>`+
      (r.notes?`<p class="cr-notes">${esc(r.notes)}</p>`:'');
    const related=kind==='deal'?'':panel('Deals · '+deals.length,
      deals.map(d=>`<div class="cr-row"><div class="cr-grow">${linkTo(ref('deal',d),d.name)}<small>${amount(d.cents)}</small></div>${stageTag(d.stage)}</div>`).join('')||hint('No linked deals.'),
      btn('new','Deal','deal','plus','cr-link'));
    const contacts=kind==='company'?panel('Contacts · '+people.length,
      people.map(c=>`<div class="cr-row">${person('contact',c,c.job||c.email)}</div>`).join('')||hint('No linked contacts.'),
      btn('new','Contact','contact','plus','cr-link')):'';
    const follow=x.tasksFor(link),entries=x.logsFor(link);
    return `${btn('back',ui.trail.length>1?x.name(ui.trail.at(-2)):ui.tab,'','back','cr-link cr-back')}
      <div class="cr-top"><div><div class="eyebrow">CRM / ${names[kind].toUpperCase()}</div><h2 tabindex="-1">${esc(r.name)}</h2></div>
      <div class="cr-actions">${btn('edit','Edit',link,'edit')}${btn('log','Log activity',link,'log')}${btn('follow','Follow-up',link,'plus','cr-primary')}</div></div>
      <div class="cr-detail"><div>${panel(names[kind]+' details',info)}${contacts}${related}</div>
      <div>${panel('Follow-ups',followList(x,follow)||hint('Schedule a next step to see it here.'))}
      ${panel('Activity',timeline(x,entries)||hint('Add a note or log a call, email or meeting.'))}</div></div>`;
  }
  function home(x){
    const extra=ui.tab==='Companies'?btn('new','New company','company','plus'):
      ui.tab==='Follow-ups'?btn('follow','Follow-up','','plus'):
      ui.tab==='Activity'?btn('log','Log activity','','log'):btn('new','New contact','contact','plus');
    return `<div class="cr-top"><div><div class="eyebrow">WORKSPACE</div><h2 tabindex="-1">CRM</h2></div>
      <div class="cr-actions">${extra}${btn('new','New deal','deal','plus','cr-primary')}</div></div>
      ${stats(x)}
      <nav aria-label="CRM views" class="cr-nav">${tabs.map(s=>`<button data-cr="tab" data-key="${s}" aria-pressed="${s===ui.tab}">${s}</button>`).join('')}</nav>
      ${toolbar()}<div id="crmResults">${results(x)}</div>`;
  }
  function paint(focus=false){
    if(!session||currentPage!=='CRM')return;
    const x=index();
    if(!x.rows.has(current()))ui.trail=[];
    content.innerHTML=`<section id="crmRoot" aria-label="Customer relationships">${current()?detail(x,current()):home(x)}</section>`;
    if(focus){
      document.querySelector('#crmRoot h2')?.focus({preventScroll:true});
      window.scrollTo?.(0,0);
    }
  }
  function navigate(tab,filter='',view='Board'){
    ui={...emptyUI(),tab,filter,view};paint(true);
  }
  function visit(link){
    const i=ui.trail.indexOf(link);
    ui.trail=i<0?[...ui.trail,link]:ui.trail.slice(0,i+1);
    paint(true);
  }
  function fromSearch(link){
    if(!session || !refValid(link))return;
    ui={...emptyUI(),tab:{contact:'Contacts',company:'Companies',deal:'Pipeline'}[type(link)],trail:[link]};
    show('CRM');
  }
  function searchRows(term){
    if(!session||!term)return [];
    const x=index(),rows=[];
    for(const [k,r] of x.rows){
      if([r.name,r.email,r.phone,r.company].some(s=>key(s).includes(term))){
        rows.push(`<div class="palrow" data-cmd="crm" data-id="${esc(k)}"><b>${esc(r.name)}</b><span>CRM · ${names[type(k)]}</span></div>`);
      }
      if(rows.length>=8)break;
    }
    return rows;
  }

  const pair=(a,b)=>`<div class="cr-pair">${a}${b}</div>`;
  const area=(label,id,value='',opts='')=>`<div class="field"><label for="${id}">${label}</label><textarea rows="3" id="${id}" ${opts}>${esc(value)}</textarea></div>`;
  const noteField=r=>area('Notes','crmNotes',r.notes);
  function selector(selected,allowDeals=true){
    const x=index();
    const groups=(allowDeals?['contact','company','deal']:['contact','company']).map(k=>{
      const list=records(k).slice().sort(byName);
      return list.length?`<optgroup label="${names[k]} records">${list.map(r=>{
        const id=ref(k,r),extra=k==='contact' && r.email?' · '+r.email:'';
        return `<option value="${esc(id)}" ${selected===id?'selected':''}>${esc(x.label(id)+extra)}</option>`;
      }).join('')}</optgroup>`:'';
    });
    return `<div class="field"><label for="crmLink">${allowDeals?'Linked record':'Contact or company'}</label>
      <select id="crmLink" required><option value="">Choose a record…</option>${groups.join('')}</select></div>`;
  }
  function selectedLink(allowDeals=true){
    const link=value('crmLink');
    if(!index().rows.has(link)||(!allowDeals && type(link)==='deal'))throw Error('Choose a linked record.');
    return link;
  }
  function requireRecord(action){
    if(state.contacts.length || state.crmCompanies.length)return true;
    form('Add a contact or company first',
      `<p class="cr-help">Choose a record to link to your ${action}.</p>`+
      selectField('Record type','crmFirst',['Contact','Company'],'Contact'),'Continue',()=>{
        const kind=value('crmFirst').toLowerCase();
        const active=session;
        setTimeout(()=>{if(active===session && currentPage==='CRM')editor(kind,'','Discovery',action)},0);
      });
    return false;
  }
  function fields(kind,r,initialStage){
    if(kind==='contact'){
      const org=!r.id && type(current())==='company'?index().name(current()):'';
      return field('Full name','crmName',r.name,'text','required autocomplete="off"')+
        pair(field('Company','crmCompany',r.company??org,'text','list="crmOrgs" placeholder="Choose or type a name"')+
          `<datalist id="crmOrgs">${options(state.crmCompanies.map(c=>c.name))}</datalist>`,
          field('Job title','crmJob',r.job))+
        pair(field('Email','crmEmail',r.email,'email'),field('Phone','crmPhone',r.phone,'tel'))+
        pair(selectField('Status','crmStatus',allStatuses(),clean(r.status)||'Lead'),field('Source','crmSource',r.source))+
        field('Tags','crmTags',r.tags,'text','placeholder="Separate with commas"')+noteField(r);
    }
    if(kind==='company')return field('Company name','crmName',r.name,'text','required')+
      pair(field('Industry','crmIndustry',r.industry),field('Phone','crmPhone',r.phone,'tel'))+
      field('Website','crmWeb',r.website)+field('Location','crmLocation',r.location)+noteField(r);
    const s=r.stage||initialStage;
    return field('Deal name','crmName',r.name,'text','required')+selector(r.crmRef||current(),false)+
      pair(field('Value (USD)','crmValue',r.cents!=null?(r.cents/100).toFixed(2):'','text','required inputmode="decimal" placeholder="0.00"'),
        field('Expected close','crmClose',r.closeDate,'date','min="1000-01-01" max="9999-12-31"'))+
      pair(selectField('Stage','crmStage',stages,s),field('Probability (%)','crmProb',r.probability??odds[stages.indexOf(s)],'number','min="0" max="100" step="1" required'))+
      `<div id="crmOutcomeBox">${field('Outcome or reason','crmOutcome',r.outcome)}</div>`+noteField(r);
  }
  function input(kind,old){
    const base={name:required('crmName'),notes:value('crmNotes')};
    if(kind==='contact'){
      const email=value('crmEmail');
      if(email && key(email)!==key(old?.email) && state.contacts.some(c=>key(c.email)===key(email)))
        throw Error('That email already belongs to a contact. Search for it in Contacts.');
      const data={...base,email,company:value('crmCompany'),job:value('crmJob'),phone:value('crmPhone'),
        status:value('crmStatus'),tags:value('crmTags'),source:value('crmSource')};
      assignCompany(data);return data;
    }
    if(kind==='company'){
      if(state.crmCompanies.some(c=>c!==old && companyKey(c.name)===companyKey(base.name)))
        throw Error('This company already exists. Choose it in Companies.');
      return {...base,industry:value('crmIndustry'),phone:value('crmPhone'),website:value('crmWeb'),location:value('crmLocation')};
    }
    const stage=value('crmStage'),probability=Number(value('crmProb')),closed=!open({stage});
    if(!stages.includes(stage)||!Number.isInteger(probability)||probability<0||probability>100)throw Error('Check stage and probability.');
    return {...base,stage,crmRef:selectedLink(false),cents:parseAmount(value('crmValue')),closeDate:value('crmClose'),
      probability:closed?odds[stages.indexOf(stage)]:probability,closedOn:closed?(stage===old?.stage && old.closedOn || isoDay()):'',
      outcome:closed?value('crmOutcome'):''};
  }
  function editor(kind,link='',initialStage='Discovery',then=''){
    if(kind==='deal' && !requireRecord('deal'))return;
    const r=link?index().rows.get(link):null;
    const title=names[kind].toLowerCase();
    form((r?'Edit ':'New ')+title,fields(kind,r||{},initialStage),r?'Save changes':'Create '+title,()=>{
      const data=input(kind,r),row=r||{id:uid('crm')},k=ref(kind,row);
      const changedStage=kind==='deal' && r && r.stage!==data.stage;
      const change=changedStage?r.stage+' → '+data.stage:
        kind==='contact' && r && r.status!==data.status?(r.status||'Lead')+' → '+data.status:
        (r?'Updated ':'Created ')+title+(kind==='deal'?' · '+data.stage:'');
      Object.assign(row,data);
      if(!r)records(kind).unshift(row);
      if(kind==='company')for(const c of state.contacts)if(c.companyId===row.id)c.company=data.name;
      log(k,changedStage?'Stage':'Record',change+(data.outcome?' · '+data.outcome:''));
      logChange(change+' · '+data.name);
      if(!current() && !r)ui={...emptyUI(),tab:{deal:'Pipeline',company:'Companies',contact:'Contacts'}[kind],
        view:kind==='deal' && !open(row)?'List':'Board'};
      visit(k);
      if(then){
        const active=session;
        setTimeout(()=>{
          if(active!==session||currentPage!=='CRM'||current()!==k)return;
          if(then==='deal')editor('deal','',initialStage);
          else if(then==='follow-up')follow(k);
          else activity(k);
        },0);
      }
    });
    if(kind==='deal'){
      const update=()=>{
        const stage=value('crmStage');
        $('crmProb').value=stage===r?.stage?r.probability:odds[stages.indexOf(stage)];
        $('crmProb').disabled=!open({stage});
        $('crmOutcomeBox').hidden=open({stage});
      };
      $('crmStage').onchange=update;update();
    }
  }
  function follow(link){
    if(requireRecord('follow-up'))newTask('',null,link||'');
  }
  function activity(link){
    if(!requireRecord('activity'))return;
    form('Log activity',selector(link)+pair(selectField('Type','crmKind',kinds,'Note'),
      field('Date','crmDate',isoDay(),'date',`required min="1000-01-01" max="${isoDay()}"`))+
      area('What happened?','crmDetails','','required')+
      '<small class="cr-help">This records a past interaction. No messages are sent.</small>','Save activity',()=>{
        const target=selectedLink(),kind=value('crmKind'),date=value('crmDate');
        if(!kinds.includes(kind)||!dateValid(date)||date>isoDay())throw Error('Choose a valid date through today.');
        const details=value('crmDetails');if(!details)throw Error('Enter a note about this interaction.');
        log(target,kind,details,date);logChange('Logged '+kind.toLowerCase()+' · '+index().name(target));paint();
      });
  }


  // CSV is a contact exchange format. Settings JSON remains the lossless backup.
  const columns=['Name','Company','Job title','Email','Phone','Status','Source','Tags','Notes'];
  const safeCell=v=>{
    let s=String(v??'');
    if(/^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/.test(s))s="'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  };
  function exportCSV(){
    const x=index(),rows=filtered(x);
    if(!rows.length){notify('No records to export','Change the search or filter.');return}
    const data=ui.tab==='Contacts'?[columns,...rows.map(r=>[r.name,r.company,r.job,r.email,r.phone,r.status,r.source,r.tags,r.notes])]:
      ui.tab==='Companies'?[['Company','Industry','Website','Phone','Location','Notes'],...rows.map(r=>[r.name,r.industry,r.website,r.phone,r.location,r.notes])]:
      [['Deal','Account','USD','Stage','Probability (%)','Expected close','Closed','Outcome','Notes'],
        ...rows.map(r=>[r.name,x.label(r.crmRef),(r.cents/100).toFixed(2),r.stage,r.probability,r.closeDate,r.closedOn,r.outcome,r.notes])];
    download('nietzsche-'+key(ui.tab)+'-'+isoDay()+'.csv','\ufeff'+data.map(r=>r.map(safeCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');
  }
  function parseCSV(raw){
    const text=raw.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n');
    const rows=[];let row=[],cell='',quoted=false,closed=false;
    for(let i=0;i<=text.length;i++){
      const c=i===text.length?'\n':text[i];
      if(quoted){
        if(c!=='"')cell+=c;
        else if(text[i+1]==='"'){cell+='"';i++}
        else {quoted=false;closed=true}
      }else if(c===','||c==='\n'){
        row.push(cell.trim());cell='';closed=false;
        if(row.length>200)throw Error('Choose a CSV with at most 200 columns.');
        if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
      }else if(closed || c==='"' && cell)throw Error('Unexpected text in a quoted field. Check the CSV format.');
      else if(c==='"')quoted=true;
      else cell+=c;
    }
    if(quoted)throw Error('A quoted field is missing its closing quote.');
    return rows;
  }
  function preview(raw){
    const [header,...rows]=parseCSV(raw);
    if(!header||!rows.length)throw Error('Include a header row and at least one contact.');
    if(rows.length>1000)throw Error('Choose up to 1,000 contacts at a time.');
    const keys=header.map(s=>key(s).replace(/[\s_-]/g,''));
    if(!keys.includes('name')&&!keys.includes('fullname')&&!keys.includes('firstname'))throw Error('Add a Name column or First Name and Last Name columns.');
    const existing=new Set(),seen=new Set(),accepted=[],issues=[];
    const identity=r=>JSON.stringify([key(r.name),companyKey(r.company)]);
    const remember=r=>{if(key(r.email))existing.add(key(r.email));seen.add(identity(r))};
    state.contacts.forEach(remember);
    rows.forEach((row,i)=>{
      const get=(...names)=>names.map(n=>row[keys.indexOf(n)]).find(Boolean)||'';
      const contact={name:get('name','fullname')||[get('firstname'),get('lastname')].filter(Boolean).join(' '),
        company:get('company','organization','companyname'),email:get('email','emailaddress'),phone:get('phone','phonenumber','mobile').replace(/^'(?=\+\d)/,''),
        job:get('jobtitle','title'),status:get('status')||'Lead',source:get('source'),tags:get('tags'),notes:get('notes')};
      const error=row.length!==header.length?'Column count':!contact.name?'Missing name':
        contact.email && !/^[^\s@]+@[^\s@]+$/.test(contact.email)?'Invalid email':
        (contact.email?existing.has(key(contact.email)):seen.has(identity(contact)))?'Duplicate':'';
      if(error)issues.push('Row '+(i+2)+' · '+error);
      else {remember(contact);accepted.push(contact)}
    });
    return {accepted,issues};
  }
  function importContacts(){
    const active=session,workspace=state;
    let approved=null;
    form('Import contacts',field('Choose a CSV file','crmFile','','file','accept=".csv,text/csv" required')+
      `<div class="cr-help">Use a header row with Name. Optional columns include ${columns.slice(1).join(', ')}. Import up to 1,000 rows and 1 MB at a time.</div>
      <div id="crmPreview" class="cr-help" aria-live="polite">Existing contacts stay unchanged. Matches by email, or by name and company when email is missing, are skipped.</div>`,'Import contacts',()=>{
        if(!approved?.length || session!==active || state!==workspace)return false;
        for(const c of approved){assignCompany(c);c.id=uid('crm');state.contacts.push(c)}
        logChange('Imported '+approved.length+' contacts');navigate('Contacts');
        notify('Contacts imported',approved.length+' added.');
      });
    const file=$('crmFile'),submit=$('editorForm').querySelector('button[type=submit]');
    submit.disabled=true;
    file.onchange=async()=>{
      const f=file.files[0];approved=null;submit.disabled=true;$('formError').textContent='';
      $('crmPreview').textContent='';
      if(!f)return;
      const valid=()=>active===session && workspace===state && $('editDialog').open && $('crmFile')===file && file.files[0]===f;
      try{
        if(f.size>1000000)throw Error('Choose a CSV file smaller than 1 MB.');
        const raw=await f.text();if(!valid())return;
        const {accepted,issues}=preview(raw);
        $('crmPreview').innerHTML=`<b>${accepted.length} to add · ${issues.length} skipped</b>
          <p>${accepted.slice(0,4).map(c=>esc([c.name,c.company,c.email].filter(Boolean).join(' · '))).join('<br>')}</p>
          ${issues.length?`<details><summary>Review skipped rows</summary>${issues.map(esc).join('<br>')}</details>`:''}`;
        approved=accepted;submit.disabled=!accepted.length;
      }catch(error){if(valid())$('formError').textContent=error.message}
    };
  }

  function handle(action,k){
    switch(action){
      case 'tab':navigate(k);break;
      case 'back':ui.trail.pop();paint(true);break;
      case 'detail':visit(k);break;
      case 'clear':navigate(ui.tab,'',ui.view);break;
      case 'view':
        ui.view=k;
        if(k==='Board' && !['Closing this month','Past expected close','No follow-up'].includes(ui.filter))ui.filter='Open deals';
        else if(k==='List' && ui.filter==='Open deals')ui.filter='';
        paint();break;
      case 'metric':
        if(k==='due')navigate('Follow-ups','Due or overdue');
        else navigate('Pipeline',k==='won'?'Won':'Open deals',k==='open'?'Board':'List');
        break;
      case 'new':editor(k);break;
      case 'stageAdd':editor('deal','',k);break;
      case 'edit':editor(type(k),k);break;
      case 'task':editTask(k);break;
      case 'toggle':toggleTask(k);break;
      case 'follow':follow(k);break;
      case 'log':activity(k);break;
      case 'export':exportCSV();break;
      case 'import':importContacts();break;
    }
  }
  function active(){return !!session && currentPage==='CRM' && !busy}
  document.addEventListener('click',e=>{
    if(!active())return;
    const b=e.target.closest('#crmRoot [data-cr]');
    if(b)handle(b.dataset.cr,b.dataset.key);
  });
  document.addEventListener('input',e=>{
    if(!active()||e.target.id!=='crmQuery')return;
    ui.search=e.target.value;$('crmResults').innerHTML=results(index());
  });
  document.addEventListener('change',e=>{
    if(!active())return;
    const el=e.target;
    if(el.dataset.stageFor){move(el.dataset.stageFor,el.value);return}
    if(el.id==='crmFilter')ui.filter=el.value;
    else if(el.id==='crmSort')ui.sort=el.value;
    else return;
    $('crmResults').innerHTML=results(index());
  });
  const dragType='application/x-nietzsche-deal';
  document.addEventListener('dragstart',e=>{
    if(!active())return;
    const card=e.target.closest('#crmRoot [data-drag]');
    if(card){e.dataTransfer.setData(dragType,card.dataset.drag);e.dataTransfer.effectAllowed='move'}
  });
  for(const event of ['dragover','dragleave','drop'])document.addEventListener(event,e=>{
    if(!active())return;
    const lane=e.target.closest('#crmRoot [data-lane]');
    if(!lane||!Array.from(e.dataTransfer.types).includes(dragType))return;
    e.preventDefault();lane.classList.toggle('is-target',event==='dragover');
    if(event==='drop')move(e.dataTransfer.getData(dragType),lane.dataset.lane);
  });
  return {reset(){ui=emptyUI()},normalize:normalizeCRM,paint,fromSearch,searchRows,
    selector,selectedLink,taskChange,taskLabel:t=>refValid(t.crmRef)?records(type(t.crmRef)).find(r=>ref(type(t.crmRef),r)===t.crmRef)?.name||'':'',
    summary,parseAmount,preview,safeCell};
})();

