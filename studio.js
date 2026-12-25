// Nietzsche Studio shares the signed-in workspace save queue. Reports are parsed
// in memory. Only the reviewed fields get saved, never raw prompts or weights.
window.Studio=(()=>{
  const apps={runs:['◫','Runs'],data:['▤','Datasets'],compare:['⇄','Compare'],notes:['✎','Lab book'],web:['◎','Research'],monitor:['▥','Training Monitor']};
  let project='',top=1,positions={},cancelDrag=null,training=null;
  const get=id=>document.getElementById(id);
  const visible=()=>window.Studio&&typeof session!=='undefined'&&session&&currentPage==='Studio';
  const items=key=>(state[key]||[]).filter(r=>(r.projectId||'')===project);
  const num=(v,label,max=Infinity,integer=false)=>{
    if(v===''||v===undefined||v===null)return null;
    const n=Number(v);
    if(!['string','number'].includes(typeof v)||!Number.isFinite(n)||n<0||n>max||(integer&&!Number.isSafeInteger(n)))throw Error('Check '+label+'.');
    return n;
  };
  const fmt=(x,d=4)=>x==null?'—':Number(x).toLocaleString('en-US',{maximumFractionDigits:d});
  const date=r=>new Date(r.updated).toLocaleDateString(undefined,{month:'short',day:'numeric'});
  const text=(v,limit=160)=>typeof v==='string'?v.trim().slice(0,limit):'';
  function parse(report){
    if(!report||typeof report!=='object'||Array.isArray(report))throw Error('Choose an evaluation report in JSON format.');
    const rows=Array.isArray(report.rows)?report.rows:Array.isArray(report.scores)?report.scores:[report];
    if(!rows.length||rows.length>5000)throw Error('Expected between 1 and 5,000 evaluations.');
    return rows.map(r=>{
      if(!r||typeof r!=='object')throw Error('Invalid epoch record.');
      const loss=num(r.loss??r.validation_loss??r.cross_entropy,'loss');
      const perplexity=num(r.perplexity,'perplexity');
      const fraction=num(r.accuracy??r.top1_accuracy,'accuracy',1);
      const acc=fraction==null?num(r.accuracy_percent,'accuracy',100):Number((fraction*100).toFixed(6));
      if(loss==null&&acc==null&&perplexity==null)throw Error('No evaluation metrics found.');
      const epoch=num(r.epoch??report.epochs_completed,'epoch',1e9,true);
      const version=text(r.version||report.version,40);
      return {name:text(r.name||report.name,100)||[version?'Nietzsche '+version:'Evaluation',epoch==null?'':'E'+epoch].filter(Boolean).join(' · '),
        epoch,loss,perplexity,accuracy:acc,rate:num(r.learning_rate??report.training?.lr,'learning rate'),
        checkpoint:text(r.weights||r.checkpoint,300),dataset:text(report.training?.dataset_sha256,80),
        benchmark:text(r.benchmark||report.benchmark,140),tokenizer:text(r.tokenizer||report.tokenizer,100)};
    });
  }
  function compatible(a,b){
    return !!(a&&b&&a.id!==b.id&&a.benchmark&&a.tokenizer&&a.benchmark===b.benchmark&&a.tokenizer===b.tokenizer);
  }
  function reset(){
    stopTraining();
    cancelDrag?.();project='';positions={};top=1;
  }
  function stopTraining(){
    if(!training)return;
    training.close();training=null;
    // Clear private options even if the OS kept the windows while hidden.
    const compare=get('body-compare');
    if(compare)compare.replaceChildren();
  }
  function syncTraining(){
    if(!window.StudioTraining||!window.MonitorPage?.connectStudio)return;
    const wanted=()=>visible()&&!document.hidden&&!get('shell').hidden&&
      ['runs','compare'].some(k=>get('lab-'+k)?.hidden===false);
    if(!wanted()){stopTraining();return}
    if(training)return;
    const account=session,area=get('labArea');
    try{
      training=StudioTraining.connect(area,()=>session===account&&wanted(),
        ()=>refresh('compare'),row=>run('',row));
      if(get('studioLive'))training.mount(get('studioLive'));
      refresh('compare');
    }catch{
      stopTraining();
      if(get('studioLive'))get('studioLive').textContent='Training Monitor unavailable. Reload Studio to reconnect.';
      refresh('compare');
    }
  }
  function switchProject(id){
    if(!visible())return;
    project=id;positions={};desktop();
  }
  function desktop(){
    if(!visible())return;
    stopTraining();
    if(project&&!viewProject(project))project='';
    content.innerHTML=`<div class="lab">
    <div class="labTop"><div><strong>ML Studio</strong><select id="labProject" aria-label="Active project" onchange="Studio.switchProject(this.value)"><option value="">Personal lab</option>${state.projects.map(p=>`<option value="${esc(p.id)}" ${p.id===project?'selected':''}>${esc(p.name)}</option>`).join('')}</select><button title="New project" aria-label="New project" onclick="Studio.newProject()">＋</button></div>
    <div><button onclick="Studio.tile()">Arrange</button><button title="Allowed sites" onclick="Sites.settings()">Sites</button></div></div>
    <div class="labArea" id="labArea"><div class="wall"><b>Nietzsche</b><span>Open a tool from the dock</span></div></div>
    <div class="labDock">${Object.entries(apps).map(([k,[icon,label]])=>`<button id="dock-${k}" onclick="Studio.open('${k}')"><i>${icon}</i>${label}</button>`).join('')}</div>
    </div>`;
    if(!Object.keys(positions).length)positions.runs={};
    for(const k of Object.keys(positions))mount(k);
    tile(false);
    syncTraining();
  }
  function newProject(){
    form('New ML project',field('Project name','labName','','text','required maxlength="120"')+field('Objective','labPurpose','','text','maxlength="350"'),'Create project',()=>{
      const name=required('labName');
      if(state.projects.some(p=>p.name.toLowerCase()===name.toLowerCase()))throw Error('This project already exists.');
      const id=uid('p');
      state.projects.unshift({id,name,description:value('labPurpose'),progress:0,status:'Active',updated:'just now'});
      logChange('Project created · '+name);switchProject(id);
    });
  }
  function focus(k){
    const win=get('lab-'+k);if(!win)return;
    for(const n of Object.keys(positions)){
      get('lab-'+n)?.classList.toggle('front',n===k);
      get('dock-'+n)?.classList.toggle('active',n===k);
    }
    win.style.zIndex=String(++top);win.hidden=false;
    get('dock-'+k).classList.add('open');
  }
  function open(k){
    if(!visible()||!Object.hasOwn(apps,k))return;
    // A cached 2.12 shell routes this page back to Studio.open('monitor').
    // Delegate only when the OS has its own monitor renderer.
    if(k==='monitor' && typeof trainingMonitorPage==='function'){
      show('Training Monitor');
      return;
    }
    let win=get('lab-'+k);
    if(!win){positions[k]={};mount(k);size(k,Math.min(685,get('labArea').clientWidth*.84),get('labArea').clientHeight*.91,(top*25)%115,(top*12)%50)}
    if(k==='monitor')get('lab-monitor').classList.add('full');
    focus(k);
    syncTraining();
  }
  function hide(k,close){
    const win=get('lab-'+k);
    win.hidden=true;
    get('dock-'+k).classList.remove('active','open');
    if(close){win.remove();delete positions[k]}
    const next=[...get('labArea').querySelectorAll('.labWin:not([hidden])')].sort((a,b)=>b.style.zIndex-a.style.zIndex)[0];
    if(next)focus(next.dataset.app);
    syncTraining();
  }
  function max(k){get('lab-'+k).classList.toggle('full');focus(k)}
  function size(k,w,h,x,y){
    const el=get('lab-'+k),area=get('labArea');
    w=Math.min(area.clientWidth,Math.max(305,w));h=Math.min(area.clientHeight,Math.max(235,h));
    Object.assign(el.style,{width:w+'px',height:h+'px',left:Math.max(0,Math.min(x,area.clientWidth-w))+'px',top:Math.max(0,Math.min(y,area.clientHeight-h))+'px'});
  }
  function tile(all=true){
    const area=get('labArea');if(!visible()||!area)return;
    const keys=Object.keys(positions).filter(k=>all||!get('lab-'+k).hidden);
    const count=keys.length,w=area.clientWidth,h=area.clientHeight,cols=count<2||w<665?1:count>4&&w>1040?3:2;
    const rows=h>=520&&cols>1?Math.min(2,Math.ceil(count/cols)):1;
    const primary=count===2&&w>850;
    keys.forEach((k,i)=>{
      const el=get('lab-'+k);el.classList.remove('full');
      const width=(w-12*(cols-1))/cols,height=(h-12*(rows-1))/rows;
      size(k,primary?(i===0?w*.61:w*.39-12):width,height,primary?(i===0?0:w*.61+12):i%cols*(width+12),Math.floor(i/cols)%rows*(height+12));focus(k);
    });
    if(keys.length)focus(keys[0]);
    if(all)syncTraining();
  }
  function drag(ev,k,resize){
    const el=get('lab-'+k);
    if(ev.button!==0||ev.target.closest('button')||el.classList.contains('full')||get('labArea').clientWidth<665)return;
    ev.preventDefault();cancelDrag?.();get('labArea').classList.add('dragging');
    const {offsetLeft:x,offsetTop:y,offsetWidth:w,offsetHeight:h}=el;
    const move=e=>{
      const dx=e.clientX-ev.clientX,dy=e.clientY-ev.clientY;
      if(resize)size(k,w+dx,h+dy,x,y);else size(k,w,h,x+dx,y+dy);
    };
    cancelDrag=()=>{get('labArea')?.classList.remove('dragging');window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',cancelDrag);window.removeEventListener('pointercancel',cancelDrag);cancelDrag=null};
    window.addEventListener('pointermove',move);window.addEventListener('pointerup',cancelDrag);window.addEventListener('pointercancel',cancelDrag);
  }
  function mount(k){
    const el=document.createElement('section');el.className='labWin';el.id='lab-'+k;el.dataset.app=k;
    el.setAttribute('aria-label',apps[k][1]);
    el.innerHTML=`<header><b>${apps[k].join('　')}</b><button aria-label="Minimize" title="Minimize" onclick="Studio.hide('${k}')">−</button><button aria-label="Maximize" title="Maximize or restore" onclick="Studio.max('${k}')">□</button><button aria-label="Close" title="Close" onclick="Studio.hide('${k}',true)">×</button></header><div class="labBody" id="body-${k}"></div><div class="labHandle"></div>`;
    el.onpointerdown=()=>focus(k);
    el.firstChild.onpointerdown=e=>drag(e,k,false);
    el.firstChild.ondblclick=e=>{if(!e.target.closest('button'))max(k)};
    el.lastChild.onpointerdown=e=>drag(e,k,true);
    get('labArea').append(el);refresh(k);
  }
  window.addEventListener('resize',()=>{
    if(!visible()||!get('labArea'))return;
    for(const k of Object.keys(positions)){const el=get('lab-'+k);if(el&&!el.hidden)size(k,el.offsetWidth,el.offsetHeight,el.offsetLeft,el.offsetTop)}
  });
  function refresh(k){
    const body=get('body-'+k);if(!body)return;
    if(k==='runs')runs(body);
    if(k==='compare')comparison(body);
    if(k==='notes'||k==='data')records(k,body);
    if(k==='web')comingSoon(body,apps.web[1]);
    if(k==='monitor')legacyMonitor(body);
  }
  const cta=(label,cmd)=>`<button class="gold" onclick="Studio.${cmd}">${label}</button>`;
  const empty=(title,detail)=>`<div class="labEmpty"><strong>${title}</strong><p>${detail}</p></div>`;
  function runs(el){
    const list=items('mlRuns');
    el.innerHTML=`<section id="studioLive" aria-label="Private training results"></section>
    <div class="labRow"><small>PROJECT RUNS　/　${list.length}</small>${cta('＋ Log run','run()')}</div>
    <div class="labRow"><label class="importBtn">Import evaluation JSON<input type="file" accept=".json,application/json" id="labReport"></label><button onclick="Studio.open('compare')">Compare ⇄</button></div>
    <div id="labImport" role="status"></div>
    ${list.map(r=>`<button class="runItem" onclick="Studio.run('${r.id}')"><span><strong>${esc(r.name)}</strong><small>${esc(r.status)} · ${r.epoch==null?'No epoch':'Epoch '+esc(r.epoch)} · ${esc(date(r))}</small></span>
    <span><small>Loss</small>${fmt(r.loss)}</span><span><small>Top-1</small>${r.accuracy==null?'—':fmt(r.accuracy,2)+'%'}</span><span><small>PPL</small>${fmt(r.perplexity,2)}</span></button>`).join('')||empty('No saved project runs','Save an evaluation from Training Monitor, log a run or import a JSON report.')}`;
    get('labReport').onchange=e=>importReport(e.target.files[0]);
    training?.mount(get('studioLive'));
  }
  async function importReport(file){
    if(!file)return;
    const box=get('labImport'),s=session;
    try{
      if(file.size>8*1024*1024)throw Error('Choose a JSON report smaller than 8 MB.');
      const entries=parse(JSON.parse(await file.text()));
      if(!visible()||session!==s||!box.isConnected)return;
      box.innerHTML=`<p>${entries.length} evaluation(s). Only fields you review and save will sync.</p><div class="labRow"><select id="labEpoch" aria-label="Select epoch">${entries.map((r,i)=>`<option value="${i}">${esc(r.name)} · loss ${fmt(r.loss)}</option>`).join('')}</select><button id="labReview" class="gold">Review</button></div>`;
      get('labEpoch').selectedIndex=entries.length-1;
      get('labReview').onclick=()=>run('',entries[get('labEpoch').selectedIndex]);
    }catch(e){if(s===session&&box.isConnected)box.textContent=e instanceof SyntaxError?'Invalid evaluation JSON.':e.message}
    finally{if(box.isConnected)get('labReport').value=''}
  }
  function run(id='',seed={}){
    const old=items('mlRuns').find(r=>r.id===id),r=old||seed;
    const metric=(label,id,v,opts='')=>field(label,id,v??'','number','step="any" min="0" '+opts);
    form(old?'Edit run':'Log experiment',field('Model / run name','runName',r.name,'text','required maxlength="100" placeholder="Nietzsche 0.10 · E10"')+
      '<div class="labGrid">'+selectField('Status','runStatus',['Planned','Running','Evaluated','Paused'],r.status||(seed.name?'Evaluated':'Planned'))+
      metric('Epoch','runEpoch',r.epoch)+metric('Learning rate','runRate',r.rate)+metric('Validation loss','runLoss',r.loss)+metric('Top-1 accuracy (%)','runAcc',r.accuracy,'max="100"')+metric('Perplexity','runPpl',r.perplexity)+'</div>'+
      field('Training dataset / revision','runDataset',r.dataset,'text','list="labSets" maxlength="160"')+
      `<datalist id="labSets">${items('mlData').map(b=>`<option value="${esc(b.name)}"></option>`).join('')}</datalist>`+
      field('Evaluation set / split ID','runBench',r.benchmark,'text','maxlength="140" placeholder="Same fixed test set for comparisons"')+
      field('Tokenizer / revision','runTokenizer',r.tokenizer,'text','maxlength="100"')+
      field('Checkpoint reference','runCheckpoint',r.checkpoint,'text','maxlength="300"')+
      `<div class="field"><label for="runNote">Hypothesis and result</label><textarea id="runNote" maxlength="4000">${esc(r.note)}</textarea></div>`,
      'Save run',()=>{
        const next={id:old?.id||uid('run'),projectId:project,name:required('runName'),status:value('runStatus'),epoch:num(value('runEpoch'),'epoch',1e9,true),
        rate:num(value('runRate'),'learning rate'),loss:num(value('runLoss'),'loss'),accuracy:num(value('runAcc'),'accuracy',100),perplexity:num(value('runPpl'),'perplexity'),
        dataset:value('runDataset'),benchmark:value('runBench'),tokenizer:value('runTokenizer'),checkpoint:value('runCheckpoint'),note:value('runNote'),updated:new Date().toISOString()};
        if(old)Object.assign(old,next);else (state.mlRuns??=[]).unshift(next);
        logChange('Saved experiment · '+next.name);refresh('runs');refresh('compare');
      });
  }
  function comparison(el){
    const local=items('mlRuns'),list=[...local,...(training?.results()||[])];
    if(list.length<2){el.innerHTML=empty('Compare two runs','Choose two project runs or saved monitor evaluations. Use the same evaluation set and tokenizer.')+cta('Open runs',"open('runs')");return}
    const picker=(label,id,ix)=>{
      const selected=list.findIndex(r=>r.id===get(id)?.value);
      return `<label>${label}<select id="${id}">${list.map((r,i)=>`<option ${(selected<0?ix:selected)===i?'selected':''} value="${esc(r.id)}">${i>=local.length?'Monitor · ':''}${esc(r.name)}</option>`).join('')}</select></label>`;
    };
    el.innerHTML=`<div class="labGrid">${picker('Baseline','baseRun',1)}${picker('Candidate','testRun',0)}</div><div id="diff"></div>`;
    function draw(){
      const a=list.find(r=>r.id===value('baseRun')),b=list.find(r=>r.id===value('testRun')),ok=compatible(a,b);
      get('diff').innerHTML=(ok?`<p>Matched identifiers · ${esc(a.benchmark)} / ${esc(a.tokenizer)}</p>`:
        '<p class="caution">Deltas hidden. Choose different runs with identical nonempty evaluation set and tokenizer IDs. Check the test examples and scoring protocol before drawing conclusions.</p>')+
        '<div class="diffLine"><b>Metric</b><b>Base</b><b>New</b><b>Change</b></div>'+
        [['loss','Loss ↓'],['accuracy','Top-1 % ↑'],['perplexity','PPL ↓']].map(([key,label])=>{
          const delta=ok&&a[key]!=null&&b[key]!=null?b[key]-a[key]:null;
          return `<div class="diffLine"><span>${label}</span><span>${fmt(a[key])}</span><span>${fmt(b[key])}</span><span>${delta==null?'—':(delta>0?'+':'')+fmt(delta)+(key==='accuracy'?' pp':'')}</span></div>`;
        }).join('');
    }
    get('baseRun').onchange=get('testRun').onchange=draw;draw();
  }
  function records(k,el){
    const data=k==='data',list=items(data?'mlData':'mlNotes');
    el.innerHTML=`<div class="labRow"><small>${data?'DATASETS':'LAB BOOK'}　/　${list.length}</small>${cta(data?'＋ Dataset':'＋ Entry',"record('"+k+"')")}</div>`+
    (list.map(b=>`<button class="labRec" onclick="Studio.record('${k}','${b.id}')"><b>${esc(b.name)}</b><small>${esc(data?b.ref:date(b))}</small><p>${esc(b.note)}</p></button>`).join('')||
      empty(data?'Register a dataset':'Keep a research log',data?'Save a versioned path or dataset ID. Dataset contents stay in their original location.':'Record what changed, what happened and what to test next.'));
  }
  function record(k,id){
    const data=k==='data',key=data?'mlData':'mlNotes',old=items(key).find(b=>b.id===id);
    form(data?'Dataset reference':'Lab entry',field(data?'Dataset name and version':'Title','recName',old?.name,'text','maxlength="140" required')+
      (data?field('Source path, URL or digest','recRef',old?.ref,'text','maxlength="600" required'):'')+
      `<div class="field"><label for="recNote">${data?'Split, provenance and license':'Hypothesis, observations and next steps'}</label><textarea id="recNote" rows="7" maxlength="12000">${esc(old?.note)}</textarea></div>`,'Save',()=>{
        const next={id:old?.id||uid('lab'),projectId:project,name:required('recName'),ref:data?required('recRef'):'',note:value('recNote'),updated:new Date().toISOString()};
        if(old)Object.assign(old,next);else(state[key]??=[]).unshift(next);
        logChange((data?'Dataset · ':'Lab note · ')+next.name);refresh(k);
      });
  }
  // Serve the previous window in older shells without routing back to show().
  function legacyMonitor(el){
    if(!window.Sites?.monitorURL){
      el.textContent='Reload Nietzsche OS to update the Training Monitor.';
      return;
    }
    if(Sites.native){
      const link=document.createElement('a');
      link.href=Sites.monitorURL;link.target='_blank';link.rel='noopener noreferrer';
      link.className='gold';link.textContent='Open training monitor';
      el.replaceChildren(link);
      return;
    }
    const frame=document.createElement('iframe');
    frame.id='monitorBrowser';frame.title='Nietzsche private training monitor';
    frame.src='browser/?studio=1&tool=monitor&v=212';
    frame.referrerPolicy='no-referrer';
    el.classList.add('tabbedResearch');
    el.replaceChildren(frame);
  }
  // Parked while Research shows its placeholder. The monitor uses its own launcher.
  function research(el){
    if(!window.Sites){el.textContent='Site controls unavailable. Reload and try again.';return}
    if(!Sites.native){
      const frame=document.createElement('iframe');
      frame.title='Nietzsche research browser';
      frame.id='researchBrowser';
      frame.src='browser/?studio=1&v=212';
      // Keep this frame mounted while using the dock or minimizing Research.
      // The same-origin browser UI creates a separate sandbox for each site.
      frame.onVisit=()=>{
        if(!visible()||!frame.isConnected)return;
        focus('web');
        if(frame.clientWidth<600)get('lab-web').classList.add('full');
      };
      frame.onfocus=()=>{if(visible()&&frame.isConnected)focus('web')};
      el.classList.add('tabbedResearch');
      el.replaceChildren(frame);
      return;
    }
    const tools=[['Colab','colab.research.google.com'],['Hugging Face','huggingface.co'],['Kaggle','www.kaggle.com'],['GitHub','github.com'],['arXiv','arxiv.org']];
    el.innerHTML=`<form id="labSearch"><input id="researchUrl" aria-label="Research URL or search" placeholder="Search or enter a URL" required><button class="gold">Go</button></form><p>Open tools in a Nietzsche tab</p><div class="labLinks">${tools.map(([title,host])=>`<button data-link="https://${host}/">${title} ↗︎</button>`).join('')}</div><p>Nietzsche asks before opening new sites.</p><button id="visitStart">Bookmarks & search ↗︎</button>`;
    const launch=url=>{
      if(!visible())return;
      if(!window.Sites)return notify('Site controls unavailable','Reload and try again.');
      if(!Sites.go(url,href=>{
        if(!visible())return;
        const a=document.createElement('a');a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.click();
      }))notify('Use a valid HTTP or HTTPS address');
    };
    el.querySelectorAll('[data-link]').forEach(b=>b.onclick=()=>launch(b.dataset.link));
    get('visitStart').onclick=()=>launch('https://nietzscheproductions.github.io/Nietzsche-OS/browser/');
    get('labSearch').onsubmit=e=>{
      e.preventDefault();const q=value('researchUrl');if(!q)return;
      if(/^[a-z][\w+.-]*:/i.test(q))launch(q);
      else if(!/\s/.test(q)&&q.includes('.'))launch('https://'+q);
      else launch('https://www.google.com/search?q='+encodeURIComponent(q));
    };
  }
  return {desktop,reset,syncTraining,stopTraining,switchProject,newProject,open,hide,max,tile,run,record,compatible,parse};
})();
