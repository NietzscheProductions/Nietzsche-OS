// Signed-in, in-app automations. Matching is read-only. Effects are saved in
// the same workspace revision as the source edit, without a second save loop.
window.Workflows=(()=>{
  'use strict';
  const overdue='Overdue tasks',today='Tasks due today',soon='Tasks due soon',done='Completed tasks',
    events='Events today',upcoming='Upcoming events',stage='Deals at stage',missing='Deals without a follow-up',
    contacts='Contacts by status',follow='CRM follow-ups due',evaluated='Evaluated training runs',schedule='Schedule';
  const triggers=[overdue,today,soon,done,events,upcoming,stage,missing,contacts,follow,evaluated,schedule];
  const stages=['Discovery','Qualified','Proposal','Negotiation','Won','Lost'];
  const statuses=['Lead','Prospect','Client','Partner','Inactive'];
  const priorities=['Low','Medium','High'];
  const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const intervals=['Daily','Weekdays','Weekly'];
  const reminder='Show reminder',task='Create task',event='Create event',raise='Set high priority';
  const templates=[
    {title:'Follow up on proposals',kind:stage,stage:'Proposal',action:task,pattern:'Follow up on {name}',delay:2,priority:'High'},
    {title:'Review an evaluation',kind:evaluated,action:task,pattern:'Review {name} · epoch {epoch}',priority:'High'},
    {title:'Plan the week',kind:schedule,interval:'Weekly',weekday:'Monday',start:'08:00',action:event,pattern:'Weekly planning',time:'09:00'},
    {title:'Flag overdue tasks',kind:overdue,action:raise},
    {title:'Prepare for meetings',kind:upcoming,days:1,action:task,pattern:'Prepare for {name}'},
    {title:'Find stalled deals',kind:missing,action:reminder},
    {title:'Welcome new leads',kind:contacts,status:'Lead',action:task,pattern:'Contact {name}'},
    {title:'Check today’s follow-ups',kind:follow,action:reminder},
    {title:'Weekday priorities',kind:schedule,interval:'Weekdays',start:'08:00',action:task,pattern:'Set priorities for {date}'}
  ];
  const history=()=>state.automationRuns||[];
  const safe=s=>String(s??'');
  const dayKey=(d=new Date())=>isoDay(d);
  const offset=(date,n)=>{const d=new Date(date);d.setDate(d.getDate()+n);return dayKey(d)};
  const clock=d=>String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
  const timeOK=v=>typeof v==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  const validDay=s=>typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s);
  const inRange=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
  const usesProject=k=>[today,soon,overdue,done,events,upcoming,follow,evaluated].includes(k);
  const choices=k=>[reminder,task,event,...([overdue,today,soon,follow].includes(k)?[raise]:[])];
  const action=r=>r.action||reminder;
  const batchLimit=25;
  const defaultRule=()=>({title:'',kind:today,action:reminder,days:3,delay:0,pattern:'Review {name}',stage:'Proposal',
    status:'Lead',priority:'Medium',interval:'Daily',weekday:'Monday',start:'08:00',time:'09:00',
    projectId:'',target:'',contains:'',enabled:true});
  const isWriting=r=>action(r)!==reminder;
  const wasGenerated=row=>!!row.automationId;
  const active=()=>!!session && !!cloud?.user && !busy && !document.hidden && !session.block &&
    !session.conflict && !session.unsaved && !session.problem && !session.checking;
  const textCount=(n,s)=>n+' '+s+(n===1?'':'s');
  const sortedStatus=()=>[...new Set([...statuses,...state.contacts.map(c=>safe(c.status).trim()).filter(Boolean)])];
  function valid(r){
    if(!triggers.includes(r.kind)||!choices(r.kind).includes(action(r)))return false;
    if(r.kind===stage && !stages.includes(r.stage))return false;
    if(r.kind===contacts && (typeof r.status!=='string'||!r.status))return false;
    if([soon,upcoming].includes(r.kind)&&!inRange(r.days,1,365))return false;
    if(r.kind===schedule && (!intervals.includes(r.interval)||!timeOK(r.start)||
        (r.interval==='Weekly'&&!days.includes(r.weekday))))return false;
    if([task,event].includes(action(r))){
      if(!inRange(r.delay,0,365)||typeof r.pattern!=='string'||!r.pattern.trim()||r.pattern.length>240)return false;
      if(r.action===task && !priorities.includes(r.priority))return false;
      if(r.action===event && !timeOK(r.time))return false;
    }
    return true;
  }
  function invalidReason(r){
    if(!valid(r))return 'Review the trigger and action settings.';
    if(usesProject(r.kind)&&r.projectId&&!viewProject(r.projectId))return 'The source project is unavailable. Edit this rule.';
    if([task,event].includes(r.action)&&r.target&&!viewProject(r.target))return 'The destination project is unavailable. Edit this rule.';
    return '';
  }
  function describe(r){
    const k=r.kind;
    let text=k;
    if(k===schedule)text=(r.interval==='Weekly'?'Every '+r.weekday:r.interval)+' at '+r.start;
    if(k===evaluated)text='Saved ML Studio evaluation';
    if(k===stage)text='Deal in '+r.stage;
    if(k===contacts)text='Contact is '+r.status;
    if(k===soon||k===upcoming)text=(k===soon?'Tasks due':'Events')+' in the next '+textCount(r.days,'day');
    if(r.projectId && usesProject(k))text+=' · '+(viewProject(r.projectId)?.name||'Missing project');
    if(r.contains && k!==schedule)text+=' · contains “'+r.contains+'”';
    return text;
  }
  function timing(r){
    if(![task,event].includes(action(r)))return action(r);
    return r.action+' · '+(r.action===task?'due ':'')+(r.delay?'in '+textCount(r.delay,'day'):'same day')+(r.action===event?' at '+r.time:' · '+r.priority+' priority');
  }
  function sourceRows(r,now){
    const date=dayKey(now),k=r.kind;
    const until=[soon,upcoming].includes(k)?offset(now,r.days):date;
    let list=[],type='task';
    if([overdue,today,soon,done,follow].includes(k)){
      list=state.tasks.filter(t=>{
        if(k===done)return t.done;
        if(t.done||!validDay(t.due))return false;
        if(k===overdue)return t.due<date;
        if(k===today)return t.due===date;
        if(k===follow)return t.crmRef && t.due<=date;
        return t.due>date && t.due<=until;
      });
    }else if(k===events||k===upcoming){
      type='event';list=state.events.filter(e=>k===events?e.date===date:e.date>date&&e.date<=until);
    }else if(k===stage||k===missing){
      type='deal';
      const pending=new Set(state.tasks.filter(t=>!t.done&&t.crmRef).map(t=>t.crmRef));
      list=state.crmDeals.filter(d=>k===stage?d.stage===r.stage:
        !['Won','Lost'].includes(d.stage)&&!pending.has('deal:'+d.id));
    }else if(k===contacts){
      type='contact';list=state.contacts.filter(c=>(safe(c.status).trim()||'Lead')===r.status);
    }else if(k===evaluated){
      type='run';list=(state.mlRuns||[]).filter(run=>run.status==='Evaluated');
    }else if(k===schedule){
      type='day';
      const matches=r.interval==='Weekly'?days[now.getDay()]===r.weekday:r.interval==='Weekdays'?[1,2,3,4,5].includes(now.getDay()):true;
      if(matches && clock(now)>=r.start)list=[{id:date,title:r.title,date}];
    }
    const contains=safe(r.contains).trim().toLowerCase();
    const project=viewProject(r.projectId);
    return list.filter(v=>{
      if(isWriting(r) && wasGenerated(v))return false;
      if(project && usesProject(k) && (type==='run'?v.projectId!==project.id:v.project!==project.name))return false;
      return k===schedule || !contains || safe(v.title||v.name).toLowerCase().includes(contains);
    }).map(v=>{
      const title=v.title||v.name||'Untitled';
      const project=type==='run'?viewProject(v.projectId)?.name||'':v.project||'';
      const crmRef=['deal','contact'].includes(type)?type+':'+v.id:type==='task'?v.crmRef||'':'';
      const cycle=type==='event'?v.date:type==='task'&&k!==done?v.due:type==='run'?v.epoch:k===stage?r.stage:k===contacts?r.status:'';
      const key=JSON.stringify([r.id,k,type,v.id,cycle]);
      const meta=type==='run'?'Epoch '+(v.epoch??'—'):type==='deal'?v.stage:type==='contact'?v.company:
        type==='event'?v.date+' · '+v.time:type==='day'?r.start:v.due;
      return {row:v,type,title,project,crmRef,key,meta,epoch:v.epoch};
    });
  }
  function build(r,m,now){
    const date=dayKey(now),due=offset(now,r.delay);
    const project=viewProject(r.target)?.name || m.project;
    const parts={name:m.title,date,project,epoch:m.epoch??'—'};
    const title=r.pattern.replace(/\{(name|date|epoch|project)\}/g,(_,token)=>parts[token]).trim()||m.title;
    return {title,due,project};
  }
  // Once per rule and source occurrence. The key excludes mutable titles and
  // action settings, so saving a rename cannot replay an old action.
  function plan(r,now=new Date(),seen=new Set(history().map(x=>x.sourceKey))){
    const error=invalidReason(r);
    if(error)return {rows:[],pending:[],error};
    const rows=sourceRows(r,now);
    const pending=[];
    for(const m of rows){
      if(!isWriting(r))continue;
      if(seen.has(m.key))m.reason='Already ran';
      else if(r.action===raise && m.row.priority==='High')m.reason='Already high';
      else if(r.action===task && m.crmRef && !window.CRM)m.reason='Reload CRM';
      else{
        if([task,event].includes(r.action))m.output=build(r,m,now);
        pending.push(m);
      }
    }
    return {rows,pending,error:''};
  }
  function apply(r,m,now){
    let result,description;
    if(r.action===raise){
      result=m.row;result.priority='High';description='Raised priority · '+m.title;
      if(result.crmRef)window.CRM?.taskChange(result,result.done);
    }else{
      const {title,due,project}=m.output;
      result={id:uid(r.action===task?'t':'e'),title,project,automationId:r.id};
      if(r.action===task){
        Object.assign(result,{status:'Todo',done:false,priority:r.priority,due});
        if(m.crmRef)result.crmRef=m.crmRef;
        state.tasks.unshift(result);
        if(result.crmRef)CRM.taskChange(result);
        description=(result.crmRef?'Follow-up':'Task')+' · '+title+' · '+due;
      }else{
        Object.assign(result,{date:due,time:r.time});state.events.unshift(result);
        description='Event · '+title+' · '+due+' at '+r.time;
      }
    }
    (state.automationRuns??=[]).unshift({id:uid('ar'),title:r.title,ruleId:r.id,sourceKey:m.key,
      source:m.title,action:r.action,resultId:result.id,description,created:now.toISOString(),day:dayKey(now)});
  }
  function run(r,now,seen,manual=false){
    const {pending}=plan(r,now,seen);
    if(pending.length>batchLimit&&!manual)return 0;
    const batch=pending.slice(0,batchLimit);
    for(const m of batch){apply(r,m,now);seen.add(m.key)}
    if(batch.length)state.activity.unshift([r.title+' · '+textCount(batch.length,'action'),now.toLocaleString()]);
    return batch.length;
  }
  let ui,day='',lastNotice='',failure=false;
  function reset(){
    ui={tab:'Rules',query:'',filter:'All rules'};day='';lastNotice='';failure=false;
    const bell=$('notify');if(bell){bell.textContent='◌';bell.setAttribute('aria-label','Notifications')}
  }
  function reminders(now=new Date()){
    return state.rules.filter(r=>r.enabled && !isWriting(r) && !invalidReason(r))
      .map(r=>({...r,items:sourceRows(r,now)})).filter(r=>r.items.length);
  }
  function badge(now=new Date()){
    const n=reminders(now).reduce((a,r)=>a+r.items.length,0);
    $('notify').textContent=n?'◌ '+n:'◌';
    $('notify').setAttribute('aria-label','Notifications'+(n?' · '+n+' reminder matches':''));
    return n;
  }
  function check(now=new Date()){
    if(!active())return 0;
    let count=0;
    try{
      const running=state.rules.filter(r=>r.enabled===true && isWriting(r));
      if(running.length){
        const seen=new Set(history().map(x=>x.sourceKey));
        for(const r of running)count+=run(r,now,seen);
      }
      badge(now);
      if(count)notify('Automations',textCount(count,'action')+' completed. See Run history.');
      failure=false;
    }catch{
      if(!failure)notify('Automation check stopped','Open Automations to review your rules.');
      failure=true;
    }
    return count;
  }
  function tick(initial=false){
    if(!active()||$('editDialog').open||$('projectModal')?.isConnected)return;
    const now=new Date(),previous=day;
    day=dayKey(now);
    const before=lastNotice,count=check(now);
    lastNotice=reminders(now).map(r=>r.id+':'+r.items.length).join('|');
    if(count)save(false);
    if(initial)return;
    const refresh=count||previous!==day||before!==lastNotice;
    if(currentPage==='Automations' && (refresh || state.rules.some(r=>r.kind===schedule)) && !searchOpen && !document.activeElement?.closest?.('#flowRoot input, #flowRoot select'))paint();
    else if(refresh && ['Dashboard','Tasks','Calendar','CRM'].includes(currentPage) && !searchOpen)show(currentPage);
  }


  const glyphs={
    add:'M5 12h14M12 5v14',check:'m4 12 5 5L20 6',
    bolt:'M13 2 4 14h7l-1 8L20 9h-8z',
    arrow:'M4 12h15m-6-6 6 6-6 6',back:'M20 12H4m6-6-6 6 6 6',
    calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h3m-3 3h7',
    task:'M7 5H4v16h16V5h-3M8 3h8v4H8zM8 14l3 3 5-6',
    clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
    bell:'M5 17v-7a7 7 0 0 1 14 0v7M3 17h18M10 20a2 2 0 0 0 4 0',
    contact:'M15 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21a8 7 0 0 1 16 0M18 11h5M20.5 8.5v5',
    deal:'M3 7h18v13H3zM8 7V3h8v4M3 12q9 4 18 0M12 12v3',
    flag:'M5 21V4q3-2 7 0t7 0v10q-3 2-7 0t-7 0',
    run:'M4 4v16h17M7 15l4-5 4 3 5-8',
    find:'M17 10A7 7 0 1 1 3 10a7 7 0 1 1 14 0M15 15l6 6',
    test:'M3 12q9-15 18 0-9 15-18 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
    play:'M6 3 20 12 6 21z',pause:'M8 5v14M16 5v14'
  };
  const icon=k=>`<svg width="17" height="17" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[k]}"/></svg>`;
  const sourceIcon=k=>k===schedule?'clock':[stage,missing].includes(k)?'deal':k===contacts?'contact':k===evaluated?'run':
    [events,upcoming].includes(k)?'calendar':'task';
  const actionIcon=r=>r.action===task?'task':r.action===event?'calendar':r.action===raise?'flag':'bell';
  const btn=(cmd,label,id='',symbol='',style='')=>`<button type="button" class="wf-btn ${style}" data-flow="${cmd}" data-id="${esc(id)}">${symbol?icon(symbol):''}${esc(label)}</button>`;
  const pair=(a,b)=>`<div class="wf-pair">${a}${b}</div>`;
  const tiles=r=>`<span class="wf-glyph wf-${sourceIcon(r.kind)}">${icon(sourceIcon(r.kind))}</span><span class="wf-bridge">${icon('arrow')}</span><span class="wf-glyph wf-${actionIcon(r)}">${icon(actionIcon(r))}</span>`;
  const step=(k,label)=>`<span class="wf-step">${icon(k)}${esc(label)}</span>`;
  const flow=r=>`<div class="wf-flow">${step(sourceIcon(r.kind),describe(r))}${icon('arrow')}${step(actionIcon(r),timing(r))}</div>`;
  const templateCard=(t,i)=>{
    const r={...defaultRule(),...t};
    return `<button type="button" class="wf-template" data-flow="use" data-id="${i}">
      <span class="wf-line">${tiles(r)}<span class="wf-use">Use template ${icon('arrow')}</span></span>
      <strong>${esc(r.title)}</strong>
      <span>${esc(describe(r))}</span>
      <span class="wf-result">${icon('arrow')} ${esc(timing(r))}</span></button>`;
  };
  function gallery(starter=false){
    return `<div class="wf-section"><div><h3>${starter?'Start with a template':'Templates'}</h3>
      <p>Choose one to customize the trigger and preview the action.</p></div>
      ${starter?btn('tab','All templates','Templates','arrow','wf-link'):''}</div>
      <div class="wf-grid">${templates.slice(0,starter?6:templates.length).map(templateCard).join('')}</div>`;
  }
  function card(r,seen){
    const p=plan(r,new Date(),seen),count=p.pending.length;
    const ran=history().find(a=>a.ruleId===r.id);
    const note=p.error||(count>batchLimit?'Large batch · review required':isWriting(r)?
      count?textCount(count,'action')+' ready':ran?'Last run '+formatted(ran.created):'No pending actions':
      p.rows.length+' matching');
    return `<article class="wf-rule"><div class="wf-line">
      <span class="wf-glyph wf-${sourceIcon(r.kind)}">${icon(sourceIcon(r.kind))}</span>
      <div class="wf-grow"><h3>${esc(r.title)}</h3><small class="${p.error||count>batchLimit?'wf-warn':''}">${esc(note)}</small></div>
      <button class="wf-toggle" role="switch" aria-checked="${!!r.enabled}" aria-label="${esc(r.title)}" data-flow="toggle" data-id="${esc(r.id)}">
        ${r.enabled?'Active':'Paused'}<i></i></button></div>
      <div class="wf-line wf-bottom">${flow(r)}<div class="wf-actions">${btn('preview','Preview',r.id,'test')+btn('edit','Edit',r.id,'edit')}</div></div></article>`;
  }
  const noMatches=()=>`<div class="wf-empty"><h3>No matching results</h3>${btn('clear','Reset filters','','','wf-link')}</div>`;
  function ruleList(){
    const seen=new Set(history().map(x=>x.sourceKey));
    const rows=state.rules.filter(r=>(ui.filter==='All rules'||(ui.filter==='Active'?r.enabled:!r.enabled)) &&
      [r.title,describe(r),action(r)].some(s=>safe(s).toLowerCase().includes(ui.query.trim().toLowerCase())));
    return rows.map(r=>card(r,seen)).join('')||noMatches();
  }
  function formatted(value){
    const d=new Date(value);
    return Number.isFinite(d.getTime())?d.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'';
  }
  function historyList(){
    if(!history().length)return `<div class="wf-empty">${icon('clock')}<h3>No actions yet</h3>
      <p>Created tasks, calendar events and priority changes will appear here. Reminders stay on the dashboard.</p></div>`;
    const list=history().filter(a=>[a.title,a.description,a.source].some(s=>safe(s).toLowerCase().includes(ui.query.trim().toLowerCase())));
    return list.length?`<div class="wf-history">${list.slice(0,ui.limit).map(a=>{
      const isEvent=a.action===event;
      const exists=(isEvent?state.events:state.tasks).some(v=>v.id===a.resultId);
      return `<div class="wf-line wf-entry"><span class="wf-glyph wf-task">${icon('check')}</span>
        <div class="wf-grow"><h3>${esc(a.title)}</h3><p>${esc(a.description)}</p><small>${esc(a.source)} · ${esc(formatted(a.created))}</small></div>
        ${exists?btn(isEvent?'event':'task',isEvent?'Open event':'Open task',a.resultId,'arrow','wf-link'):'<small>Unavailable</small>'}</div>`;
    }).join('')}</div>${list.length>ui.limit?btn('more','Show more','','','wf-more'):''}`:noMatches();
  }
  function listBody(){
    const rules=ui.tab==='Rules';
    if(rules&&!state.rules.length)return gallery(true);
    if(!rules&&!history().length)return historyList();
    return `<div class="wf-tools"><label>${icon('find')}<input type="search" id="wfSearch" aria-label="Search ${ui.tab}" placeholder="Search ${ui.tab.toLowerCase()}…" value="${esc(ui.query)}"></label>
      ${rules?`<select aria-label="Filter by status" id="wfFilter">${options(['All rules','Active','Paused'],ui.filter)}</select>`:''}</div>
      <div id="wfList">${rules?ruleList():historyList()}</div>`;
  }
  function paint(){
    if(!session||currentPage!=='Automations')return;
    if(!ui)reset();
    ui.limit??=50;
    const activeCount=state.rules.filter(r=>r.enabled).length;
    const runCount=history().filter(x=>x.day===dayKey()).length;
    const matched=reminders().reduce((n,r)=>n+r.items.length,0);
    const info=[[activeCount,'Active rules'],[state.rules.length-activeCount,'Paused'],[matched,'Reminder matches'],[runCount,'Actions today']];
    content.innerHTML=`<section id="flowRoot" aria-label="Automations">
      <div class="wf-header"><div><div class="eyebrow">WORKSPACE</div><h2>Automations</h2></div>
        <div class="wf-actions">${btn('review','Check now','','play')+btn('new','New automation','','add','wf-primary')}</div></div>
      <div class="wf-summary">${info.map(([n,s])=>`<div><b>${n}</b><span>${s}</span></div>`).join('')}</div>
      <div class="wf-note">${icon('clock')}<span>Checks on open, on edits and about once a minute while this tab is visible. Schedules use this device’s local time.</span></div>
      ${failure?'<p class="wf-warn" role="alert">The last check stopped. Preview your rules before trying again.</p>':''}
      <nav aria-label="Automation views">${['Rules','Templates','Run history'].map(tab=>`<button data-flow="tab" data-id="${tab}" aria-pressed="${tab===ui.tab}">${tab}</button>`).join('')}</nav>
      ${ui.tab==='Templates'?gallery():listBody()}</section>`;
  }
  function go(tab='Rules'){
    ui={tab,query:'',filter:'All rules',limit:50};paint();
  }
  function updateList(){
    ui.limit=50;
    $('wfList').innerHTML=ui.tab==='Rules'?ruleList():historyList();
  }
  function summary(){
    const rows=reminders();
    return rows.length?`<div class="module reminder">${rows.map(r=>`<button class="rowlink" data-flow="preview" data-id="${esc(r.id)}"><b>${esc(r.title)} · ${r.items.length}</b><span>${r.items.slice(0,3).map(m=>esc(m.title)).join(' · ')}</span></button>`).join('')}</div>`:'';
  }
  function itemDescription(m,r){
    if(m.reason)return m.reason;
    if(r.action===raise)return 'Set priority to High';
    if(m.output)return m.output.title+' · '+m.output.due+(r.action===event?' at '+r.time:m.crmRef?' · CRM follow-up':' · '+r.priority);
    return [m.meta,m.project].filter(Boolean).join(' · ')||'Dashboard reminder';
  }
  function results(r,p,limit=5,links=false){
    if(p.error)return `<p class="wf-warn">${esc(p.error)}</p>`;
    const n=p.pending.length;
    const rows=isWriting(r)?[...p.pending,...p.rows.filter(m=>m.reason)]:p.rows;
    const sub=rows.length?'':r.kind===schedule?'No occurrence is due right now.':'No records match yet.';
    return `<div class="wf-preview"><strong>${p.rows.length} matching${isWriting(r)?' · '+textCount(n,'action')+' ready':''}</strong>
      ${rows.slice(0,limit).map(m=>`<div class="wf-item">
        ${links && ['task','event','deal','contact'].includes(m.type)?btn(m.type,m.title,m.row.id,'','wf-link'):`<b>${esc(m.title)}</b>`}
        <span>${esc(itemDescription(m,r))}</span></div>`).join('')}
      ${rows.length>limit?`<small>And ${rows.length-limit} more</small>`:''}
      ${sub?`<small>${sub}</small>`:''}
      ${n>batchLimit?`<p class="wf-warn">Over 25 actions. Automatic runs are on hold for this rule. Narrow the filter or process a batch in Preview.</p>`:''}</div>`;
  }


  const group=(id,body)=>`<div class="wf-fields" id="${id}">${body}</div>`;
  function projectField(label,id,empty,selected){
    return `<div class="field"><label for="${id}">${label}</label><select id="${id}"><option value="">${empty}</option>
      ${state.projects.map(p=>`<option value="${esc(p.id)}" ${selected===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></div>`;
  }
  function fields(r){
    return `<div id="wfEditor">
      ${field('Automation name','ruleTitle',r.title,'text','required maxlength="120" placeholder="Name this rule"')}
      <h4>When</h4>
      ${selectField('Trigger','ruleType',triggers,r.kind)}
      ${group('wfStageBox',selectField('Stage','wfStage',stages,r.stage))}
      ${group('wfContactBox',selectField('Contact status','wfStatus',[...new Set([...sortedStatus(),r.status])],r.status))}
      ${group('wfDaysBox',field('Days ahead, starting tomorrow','wfDays',r.days,'number','required min="1" max="365"'))}
      ${group('wfScheduleBox',pair(selectField('Repeat','wfInterval',intervals,r.interval),field('Start time','wfStart',r.start,'time','required'))+
        group('wfWeekBox',selectField('Day of week','wfWeekday',days,r.weekday))+
        '<small>Runs once on each scheduled day, at or after this local time while Nietzsche OS is open. Missed days are skipped.</small>')}
      ${group('wfProjectBox',projectField('Source project','wfProject','All projects',r.projectId))}
      ${group('wfQueryBox',field('Name or title contains (optional)','wfContains',r.contains,'text','maxlength="120" placeholder="Any text"'))}
      <h4>Then</h4>
      ${selectField('Action','wfAction',choices(r.kind),r.action)}
      ${group('wfOutputBox',field('Title','wfPattern',r.pattern,'text','required maxlength="240"')+
        '<small id="wfTokens">Use {name}, {date} or {project} to insert values.</small>'+
        pair(field('Days after run','wfDelay',r.delay,'number','required min="0" max="365"'),
          group('wfPriorityBox',selectField('Priority','wfPriority',priorities,r.priority))+
          group('wfTimeBox',field('Event time','wfTime',r.time,'time','required')))+
        projectField('Destination project','wfTarget','Same as source, if available',r.target))}
      <small id="wfExplanation"></small>
      <div id="wfLive" aria-live="polite"></div>
      <label class="wf-enable"><input type="checkbox" id="wfEnabled" ${r.enabled?'checked':''}> Enable on save</label>
      </div>`;
  }
  function read(id){
    return {id,title:value('ruleTitle'),kind:value('ruleType'),enabled:$('wfEnabled').checked,action:value('wfAction'),
      days:Number(value('wfDays')),stage:value('wfStage'),status:value('wfStatus'),projectId:value('wfProject'),
      contains:value('wfContains'),interval:value('wfInterval'),weekday:value('wfWeekday'),start:value('wfStart'),
      pattern:value('wfPattern'),delay:Number(value('wfDelay')),time:value('wfTime'),priority:value('wfPriority'),target:value('wfTarget')};
  }
  function updateEditor(id){
    const k=value('ruleType'),allowed=choices(k),a=$('wfAction');
    if(a.options.length!==allowed.length)a.innerHTML=options(allowed,a.value);
    const r=read(id);
    for(const [box,visible] of Object.entries({
      Stage:k===stage,Contact:k===contacts,Days:[soon,upcoming].includes(k),Schedule:k===schedule,
      Week:k===schedule&&r.interval==='Weekly',Project:usesProject(k),Query:k!==schedule,
      Output:[event,task].includes(r.action),Priority:r.action===task,Time:r.action===event
    })){
      const el=$('wf'+box+'Box');el.hidden=!visible;
      el.querySelectorAll('input,select').forEach(input=>input.disabled=!visible);
    }
    $('wfTokens').textContent='Use {name}, {date} or {project}'+(k===evaluated?' or {epoch}':'')+' to insert values.';
    $('wfExplanation').textContent=!isWriting(r)?'Current matches appear on the dashboard and in Notifications.':
      'Runs once per match. Generated items cannot trigger more changes.'+
      (r.action===task && [stage,missing,contacts,follow].includes(k)?' Tasks link to the CRM record.':'');
    if(k===evaluated)$('wfExplanation').textContent+=' Matches evaluations saved in ML Studio. Live Training Monitor data stays private.';
    const p=plan(r);
    $('wfLive').innerHTML=results(r,p,3);
    $('editorForm').querySelector('[type=submit]').textContent=!r.enabled?'Save paused':
      p.pending.length && p.pending.length<=batchLimit?'Save & run '+p.pending.length:'Save automation';
  }
  function commit(r,old){
    const title=r.title.trim();
    if(!title)throw Error('Enter an automation name.');
    const p=plan(r);
    if(p.error)throw Error(p.error);
    if(r.enabled && p.pending.length && p.pending.length<=batchLimit &&
       !confirm('Enable “'+title+'” and run '+textCount(p.pending.length,'action')+' now?'))return false;
    if(old)Object.assign(old,r);else state.rules.unshift(r);
    logChange((old?'Updated automation · ':'Created automation · ')+title);
    go();
  }
  function editor(id,template){
    const old=state.rules.find(r=>r.id===id);
    const r={...defaultRule(),id:uid('rule'),...template,...old};
    form(old?'Edit automation':'New automation',fields(r),'Save automation',()=>commit(read(r.id),old));
    const refresh=()=>updateEditor(r.id);
    $('wfEditor').oninput=refresh;$('wfEditor').onchange=refresh;
    refresh();
  }
  function preview(id,resume=false){
    const r=state.rules.find(x=>x.id===id);if(!r)return;
    const p=plan(r),count=Math.min(batchLimit,p.pending.length);
    const canRun=!p.error&&(resume||count>0);
    const label=resume?'Enable automation':count?'Run '+count+' now':'Close';
    const hint=p.pending.length>batchLimit?
      (resume?'Automatic runs are on hold while more than 25 actions are pending.':'Run the first 25 actions and pause the rule for review.'):
      resume?'Enabling applies to current and future matches.':
      count?'Running applies the actions below once. '+(r.enabled?'':'This rule will stay paused.'):'Preview only. No changes will be made.';
    form(r.title,`<div class="wf-dialog">${flow(r)}<p>${hint}</p>${results(r,p,Math.max(25,count),true)}</div>`,
      canRun?label:'Close',()=>{
        if(!canRun)return;
        if(!active())throw Error('Wait for account verification or resolve the save issue in Settings.');
        if(resume){
          r.enabled=true;logChange('Enabled automation · '+r.title);
        }else{
          const n=run(r,new Date(),new Set(history().map(a=>a.sourceKey)),true);
          if(n){
            if(p.pending.length>batchLimit)r.enabled=false;
            save(false);badge();
            notify(r.title,textCount(n,'action')+' completed.'+(p.pending.length>batchLimit?' Paused for batch review.':''));
          }
        }
        if(currentPage==='Automations')paint();else if(currentPage==='Dashboard')dashboard();
      });
  }
  function toggle(id){
    const r=state.rules.find(v=>v.id===id);if(!r)return;
    if(!r.enabled && isWriting(r)){preview(id,true);return}
    r.enabled=!r.enabled;
    logChange((r.enabled?'Enabled':'Paused')+' automation · '+r.title);
    paint();
  }
  function checkNow(){
    if(!active()){notify('Check paused','Wait for account verification or resolve the save issue in Settings.');return}
    const n=check();
    if(n)save(false);
    else{
      const held=state.rules.filter(r=>r.enabled&&isWriting(r)&&plan(r).pending.length>batchLimit).length;
      const count=badge();
      notify('Checked active rules',held?'Review large batches in Preview.':count?count+' reminder matches. No new actions.':'No new actions or reminders.');
    }
    paint();
  }
  function openItem(kind,id){
    if($('editDialog').open)$('editDialog').close();
    if(kind==='task')editTask(id);
    else if(kind==='event')editEvent(id);
    else window.CRM?.fromSearch(kind+':'+id);
  }
  document.addEventListener('click',e=>{
    if(!session||busy)return;
    const b=e.target.closest('[data-flow]');if(!b)return;
    const {flow:cmd,id}=b.dataset;
    switch(cmd){
      case 'new':editor();break;
      case 'edit':editor(id);break;
      case 'use':editor(undefined,templates[Number(id)]);break;
      case 'tab':go(id);break;
      case 'toggle':toggle(id);break;
      case 'preview':preview(id);break;
      case 'review':checkNow();break;
      case 'clear':go(ui.tab);break;
      case 'more':ui.limit+=50;$('wfList').innerHTML=historyList();break;
      case 'task':case 'event':case 'deal':case 'contact':openItem(cmd,id);break;
    }
  });
  document.addEventListener('input',e=>{if(session&&e.target.id==='wfSearch'){ui.query=e.target.value;updateList()}});
  document.addEventListener('change',e=>{if(session&&e.target.id==='wfFilter'){ui.filter=e.target.value;updateList()}});
  return {paint,reset,check,tick,editor,preview,toggle,plan,reminders,summary};
})();

