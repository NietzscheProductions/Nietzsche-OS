'use strict';
// A session-only view of the private monitor. No local cache or workspace writes.
window.StudioTraining=(()=>{
  const period=5000;
  const validVersion=v=>typeof v==='string'&&/^0\.\d{1,5}$/.test(v);
  const epoch=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9;
  const metric=n=>Number.isFinite(n)&&n>=0?n:null;
  const drive=url=>typeof url==='string'&&/^https:\/\/drive\.google\.com\/(?:drive\/folders\/|file\/d\/)[\w-]+(?:\/view(?:\?[^\s]*)?)?$/.test(url)?url:'';
  const fmt=(v,d=4)=>v==null?'—':v.toLocaleString('en-US',{maximumFractionDigits:d});
  const fresh=h=>{const age=Date.now()-Date.parse(h?.updated_at);return age>=-5000&&age<=22000};
  const active=h=>fresh(h)&&['training','evaluating','saving','awaiting_review'].includes(h.status);

  // Whitelist numeric fields. Keep training loss distinct from validation loss.
  // A saved evaluation by itself is not proof that weight files still exist.
  function records(version,rows,config,weight){
    const found=new Map();
    for(const r of Array.isArray(rows)?rows:[]){
      if(!epoch(r?.epoch)||(r.version!=null&&r.version!==version))continue;
      const loss=metric(r.loss),perplexity=metric(r.perplexity);
      const accuracy=metric(r.accuracy)!=null&&r.accuracy<=1?Number((100*r.accuracy).toFixed(6)):null;
      if(loss==null&&perplexity==null&&accuracy==null)continue;
      const name='Nietzsche '+version+' · E'+r.epoch;
      found.set(r.epoch,{id:'monitor:'+version+':'+r.epoch,name,epoch:r.epoch,loss,accuracy,perplexity,
        trainLoss:metric(r.train_loss),rate:metric(config?.lr),checkpoint:weight>0&&weight===r.epoch?name:''});
    }
    return found;
  }
  function project(models,previous=[]){
    const byVersion=new Map();
    for(const m of models){
      if(!validVersion(m?.version))continue;
      const weight=epoch(m.latestWeight)&&m.latestWeight>0?m.latestWeight:null;
      const rows=records(m.version,m.rows,m.run||m.report?.training,weight);
      // The monitor returns a moving window of recent evaluations. Keep the
      // previous window when training advances, without merging a rollback.
      const old=previous.find(x=>x.version===m.version);
      const latest=[...rows.keys()].reduce((a,b)=>Math.max(a,b),-1);
      const retained=new Map();
      if(old&&latest>=0&&latest>=old.latest){
        const prior=latest>old.latest?old.rows:old.retained;
        for(const [e,r] of prior)if(!rows.has(e)&&rows.size<5000){
          rows.set(e,r);retained.set(e,r);
        }
      }
      const history=(Array.isArray(m.historyReports)?m.historyReports:[])
        .filter(r=>epoch(r?.end)&&typeof r.key==='string'&&r.key.length&&!(r.end===m.report?.end&&rows.has(r.end)))
        .map(({end,key})=>({end,key})).sort((a,b)=>b.end-a.end);
      byVersion.set(m.version,{version:m.version,weight,count:epoch(m.weights)?m.weights:null,partial:!!m.inventoryPartial,
        rows,retained,latest,history,folder:drive(m.url),report:drive(m.reportUrl)});
    }
    return [...byVersion.values()].sort((a,b)=>b.version.localeCompare(a.version,'en',{numeric:true}));
  }
  function preferred(models,h,reservation){
    const have=m=>m.rows.size||m.weight;
    return (active(h)&&models.find(m=>m.version===h.version))||
      models.find(m=>m.version===reservation&&have(m))||models.find(have)||models[0];
  }
  function liveText(h){
    if(!h)return 'Waiting for a trainer update';
    if(h.severity==='critical'||h.status==='stopped')return 'Training stopped · Check Training Monitor';
    if(h.status==='error')return 'Trainer error · Check Training Monitor';
    if(!fresh(h))return 'No recent trainer update';
    if(h.status==='idle')return 'Between training blocks';
    if(!active(h))return 'Trainer status unavailable';
    const labels={training:'Training',saving:'Saving',evaluating:'Evaluating',awaiting_review:'Awaiting review'};
    const parts=['Nietzsche '+h.version,labels[h.status]];
    if(epoch(h.epoch))parts.push('Epoch '+h.epoch);
    if(epoch(h.step)&&epoch(h.steps)&&h.steps>0)parts.push('Step '+fmt(h.step)+' / '+fmt(h.steps));
    if(metric(h.train_loss)!=null)parts.push('Training loss '+fmt(h.train_loss));
    if(epoch(h.last_saved_epoch)&&h.last_saved_epoch>0)parts.push('Trainer saved E'+h.last_saved_epoch);
    return parts.join(' · ');
  }
  function connect(area,valid,changed,review){
    let channel,clock,closed=false,needsLogin=false,models=[],heartbeat=null,reservation=null;
    let revision=null,checked=null,partial=false,failed=false,liveFailed=false;
    let selected='',pinned='',host=null,historyError=false;
    const history=new Map(),busy=new Set();
    const alive=()=>!closed&&area.isConnected&&valid();
    const current=()=>models.find(m=>m.version===selected)||preferred(models,heartbeat,reservation);
    const missing=m=>m.history.filter(r=>!history.has(r.key));
    function rows(m){
      if(m.sorted)return m.sorted;
      const all=new Map();
      for(const item of [...m.history].reverse())for(const [e,r] of history.get(item.key)||[])all.set(e,r);
      for(const [e,r] of m.rows)all.set(e,r);
      return m.sorted=[...all.values()].sort((a,b)=>b.epoch-a.epoch);
    }
    function clear(){
      models=[];heartbeat=reservation=revision=checked=null;history.clear();busy.clear();
      failed=liveFailed=partial=historyError=false;selected=pinned='';
    }
    function signIn(){
      if(!alive()||needsLogin)return;
      needsLogin=true;channel?.close();clear();draw();changed();
    }
    async function read(path,body={},force=false){
      if(!alive()||needsLogin||busy.has(path))return;
      const source=channel;
      const headers=path==='/api/snapshot'&&revision&&!force?{'X-Snapshot-Revision':revision}:{};
      let update=false;
      busy.add(path);
      try{
        const response=await source.request(path,{headers,body:JSON.stringify(body)});
        const data=await response.json();
        if(!alive()||needsLogin||source!==channel)return;
        if(response.status===401||response.status===403||data.connect||data.status==='reauthentication_required'){signIn();return}
        if(!response.ok||data.status!=='success')throw Error('Unavailable');
        if(path==='/api/live'){
          heartbeat=validVersion(data.heartbeat?.version)?data.heartbeat:null;
          liveFailed=false;
        }else if(path==='/api/snapshot'){
          if(!data.unchanged){
            if(!Array.isArray(data.models))throw Error('Invalid snapshot');
            models=project(data.models,models);reservation=data.reservation?.version;
            const keep=new Set(models.flatMap(m=>m.history.map(r=>r.key)));
            for(const key of history.keys())if(!keep.has(key))history.delete(key);
            update=true;
          }else if(!checked||!revision||revision!==data.revision)throw Error('Missing snapshot');
          partial=!!data.errors?.length;
          revision=!partial&&typeof data.revision==='string'?data.revision:null;
          checked=new Date();failed=false;
        }else{
          const m=models.find(m=>m.version===body.version);
          if(!m||data.version!==m.version||!Array.isArray(data.batches))throw Error('Invalid history');
          for(const b of data.batches){
            if(!m.history.some(r=>r.end===b?.end&&r.key===b.key)||!body.ends.includes(b.end))continue;
            const items=records(m.version,b.rows,b.meta?.training,m.weight);
            if(items.size){history.set(b.key,items);m.sorted=null;update=true}
          }
          historyError=missing(m).some(r=>body.ends.includes(r.end));
        }
      }catch{
        if(path==='/api/snapshot'){failed=true;revision=null}
        else if(path==='/api/live'){heartbeat=null;liveFailed=true}
        else historyError=true;
      }finally{
        if(alive()&&!needsLogin&&source===channel){
          busy.delete(path);draw();if(update)changed();
        }
      }
    }
    function poll(force=false){
      if(!alive()||needsLogin)return;
      if(!busy.size&&failed&&liveFailed)channel.reconnectIfNeeded();
      read('/api/snapshot',{},force);read('/api/live');
    }
    function retry(){
      if(!alive())return;
      if(needsLogin||(failed&&liveFailed)){
        channel.close();busy.clear();needsLogin=failed=liveFailed=false;
        channel=MonitorPage.connectStudio(area,signIn);
      }
      poll(true);draw();
    }
    const get=id=>host.querySelector('#'+id);
    function options(el,items,value){
      const key=JSON.stringify(items);
      if(el._keys!==key){
        el.replaceChildren(...items.map(([val,label])=>new Option(label,val)));
        el._keys=key;
      }
      if(el.value!==value)el.value=value;
    }
    function draw(){
      if(!alive()||!host?.isConnected)return;
      const auto=preferred(models,heartbeat,reservation),m=current(),list=m?rows(m):[];
      if(m?.version!==selected)selected='';
      if(m?.version!==selected||!list.some(r=>String(r.epoch)===pinned))pinned='';
      const r=list.find(x=>String(x.epoch)===pinned)||list[0];
      const stamp=checked?.toLocaleTimeString();
      const state=needsLogin?'Sign in to the private monitor, then refresh.':
        failed?(checked?'Offline · Last checked '+stamp:'Monitor unavailable · Sign in or retry'):
        !checked?'Connecting…':(partial?'Partial sync':'Synced')+' · '+stamp;
      get('tmState').textContent=state;
      get('tmState').classList.toggle('caution',failed||partial||needsLogin);
      get('tmSign').hidden=!needsLogin&&!failed;
      get('tmRefresh').disabled=!needsLogin&&busy.has('/api/snapshot');
      get('tmLive').hidden=needsLogin||(!checked&&!heartbeat);
      get('tmLive').textContent=liveFailed?'Live progress unavailable':liveText(heartbeat);
      get('tmLive').classList.toggle('active',!!active(heartbeat)&&!['critical','error'].includes(heartbeat?.severity));
      get('tmEmpty').hidden=!checked||!!m;
      get('tmData').hidden=!m;
      if(!m){
        get('tmModel').replaceChildren();get('tmEpoch').replaceChildren();
        get('tmModel')._keys=get('tmEpoch')._keys=null;
        get('tmMetrics').replaceChildren();get('tmWeights').textContent='';get('tmReview').onclick=null;
        return;
      }
      options(get('tmModel'),[['','Auto · Nietzsche '+auto.version],...models.map(x=>[x.version,'Nietzsche '+x.version])],selected);
      options(get('tmEpoch'),[['',r?'Latest evaluation · E'+list[0].epoch:'No evaluation yet'],...list.map(x=>[String(x.epoch),'Epoch '+x.epoch])],pinned);
      get('tmEpoch').disabled=!r;
      const weight=m.weight?(m.partial?'Observed checkpoint':'Latest checkpoint')+' · E'+m.weight:
        m.count===0&&!m.partial?'No checkpoint yet':'Checkpoint unavailable';
      get('tmWeights').textContent=weight+(m.count?' · '+(m.partial?'at least ':'')+fmt(m.count)+' weight file'+(m.count===1?'':'s'):'');
      const stats=[['Validation loss',fmt(r?.loss)],['Top-1',r?.accuracy==null?'—':fmt(r.accuracy,2)+'%'],['Perplexity',fmt(r?.perplexity,2)]];
      get('tmMetrics').innerHTML=stats.map(([label,n])=>'<span><small>'+label+'</small><b>'+n+'</b></span>').join('');
      get('tmFolder').hidden=!m.folder;get('tmReport').hidden=!m.report;
      get('tmOlder').hidden=!missing(m).length;get('tmOlder').disabled=busy.has('/api/history');
      get('tmOlder').textContent=busy.has('/api/history')?'Loading…':historyError?'Retry earlier results':'Earlier results';
      get('tmReview').disabled=!r;
      get('tmReview').onclick=()=>{if(alive()&&!needsLogin&&r)review(r)};
    }
    function mount(el){
      host=el;
      host.innerHTML=`<div class="labRow"><strong>Training Monitor</strong><span id="tmState" role="status"></span><button id="tmSign" hidden>Sign in</button><button id="tmRefresh">Refresh</button></div>
        <div id="tmLive" hidden></div><p id="tmEmpty" hidden>Waiting for the first saved result.</p>
        <div id="tmData" hidden>
          <div class="labRow"><select id="tmModel" aria-label="Monitor model"></select><select id="tmEpoch" aria-label="Saved evaluation"></select></div>
          <div id="tmMetrics"></div><div id="tmWeights"></div>
          <div class="labRow"><button id="tmReview">Review &amp; save</button><button id="tmOlder">Earlier results</button><button id="tmFolder">Checkpoint folder ↗︎</button><button id="tmReport">Latest report ↗︎</button></div>
          <small>Private feed · Only runs you save are added to this project.</small>
        </div>`;
      get('tmRefresh').onclick=retry;
      get('tmSign').onclick=()=>Sites.go(MonitorPage.monitor);
      get('tmModel').onchange=e=>{selected=e.target.value;pinned='';historyError=false;draw()};
      get('tmEpoch').onchange=e=>{pinned=e.target.value;if(pinned)selected=current().version;draw()};
      get('tmOlder').onclick=()=>{
        const m=current();if(m)read('/api/history',{version:m.version,ends:missing(m).slice(0,4).map(r=>r.end)});
        draw();
      };
      get('tmFolder').onclick=()=>{if(current()?.folder)Sites.go(current().folder)};
      get('tmReport').onclick=()=>{if(current()?.report)Sites.go(current().report)};
      draw();
    }
    channel=MonitorPage.connectStudio(area,signIn);
    poll();
    clock=setInterval(()=>{if(!alive()){close();return}poll();draw()},period);
    function close(){
      closed=true;clearInterval(clock);channel.close();clear();
      host?.replaceChildren();host=null;
    }
    return {mount,close,results:()=>models.flatMap(rows)};
  }
  return {connect,project,preferred,liveText};
})();
