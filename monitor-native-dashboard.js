"use strict";
// The monitor interface is native DOM and CSS within the Nietzsche OS page.
// Shadow DOM scopes presentation and IDs; it is not an iframe or another site.
window.NietzscheMonitorDashboard=(()=>{
const template="<div class=\"monitor-toolbar\"><div class=\"sync\"><span id=\"connection\" class=\"state\"><i></i> Connecting</span><button id=\"refresh\" type=\"button\">Refresh</button></div></div><main><div id=\"criticalBanner\" class=\"criticalBanner\" role=\"alert\" hidden></div><div class=\"hero\"><div><p class=\"eyebrow\">RESEARCH & DEVELOPMENT</p><h1>Training intelligence</h1><p class=\"muted\">Live trainer activity plus saved checkpoint and evaluation metrics.</p><button class=\"comparisonJump\" id=\"jumpComparison\" type=\"button\">Jump to model comparison</button></div><div class=\"last\"><span class=\"muted\">LAST SUCCESSFUL SYNC</span><strong id=\"lastSync\">Not yet synced</strong><small>Refreshes every 5 seconds while open</small></div></div><div id=\"notice\" class=\"notice\" role=\"status\">Connecting to your Google Drive. No metrics are estimated.</div><section id=\"livePanel\" class=\"panel full livepanel\" aria-label=\"Live trainer status\"><div class=\"panelhead\"><div><p class=\"eyebrow\">RUNNING TRAINER</p><h2>Live telemetry</h2></div><span id=\"liveBadge\" class=\"tag\">Waiting for heartbeat</span></div><p class=\"muted\" id=\"liveDetail\" role=\"status\">Waiting for the active trainer to publish its heartbeat. Saved evaluation metrics remain separate.</p><div id=\"liveProgress\" class=\"bar\"><b id=\"liveBar\" style=\"width:0%\"></b></div><div class=\"liveStats\" id=\"liveStats\"></div><p class=\"muted foot\" id=\"liveUpdated\">Checks every 5 seconds while this page is visible.</p></section><nav id=\"versions\" aria-label=\"Model versions\" class=\"versions\"></nav><section class=\"ribbon\"><div><p class=\"eyebrow\">SELECTED MODEL</p><h2 id=\"modelTitle\">Nietzsche</h2><span id=\"modelNote\" class=\"muted\">Waiting for training records</span><div class=\"model-follow\"><small id=\"modelFollowState\">Following active saved model</small><button id=\"followModel\" type=\"button\" hidden>Follow active model</button></div></div><div class=\"right\"><label for=\"epochSelect\">Checkpoint</label><select id=\"epochSelect\" disabled><option>Waiting for data</option></select><label class=\"follow-check\"><input type=\"checkbox\" id=\"followLatest\" checked> Follow latest checkpoint</label><small id=\"followState\" role=\"status\">Following latest saved checkpoint</small></div></section><section id=\"metrics\" class=\"metrics\" aria-label=\"Checkpoint metrics\"></section><div class=\"historyChartHeading\"><p class=\"eyebrow\">COMPLETE EPOCH HISTORY</p><label id=\"timelineControl\" class=\"follow-check\" hidden><input type=\"checkbox\" id=\"fullTimeline\" checked> Full training timeline (0.10 + 0.11)</label><p id=\"chartHistoryInfo\" class=\"muted\" role=\"status\">Loading saved epoch history\u2026</p></div><div class=\"grid\"><section class=\"panel\"><div class=\"panelhead\"><div><p class=\"eyebrow\">LEARNING CURVES</p><h2>Loss over epochs</h2></div><small>Lower is better</small></div><div id=\"lossChart\" class=\"chart\"></div></section><section class=\"panel\"><div class=\"panelhead\"><div><p class=\"eyebrow\">VALIDATION</p><h2>Next-token accuracy</h2></div><small>Higher is better</small></div><div id=\"accuracyChart\" class=\"chart\"></div></section></div><div class=\"grid\"><section class=\"panel\"><div class=\"panelhead\"><div><p class=\"eyebrow\">QUALITY GATE</p><h2>Target progress</h2></div><span id=\"gateBadge\" class=\"tag\">Not evaluated</span></div><div id=\"gate\"></div><p class=\"muted foot\">All five thresholds must pass on the same checkpoint. Training accuracy alone is not acceptance.</p></section><section class=\"panel\"><div class=\"panelhead\"><div><p class=\"eyebrow\">CHECKPOINT DETAILS</p><h2>Run information</h2></div></div><dl id=\"details\" class=\"details\"></dl><div id=\"runNote\" class=\"callout\"></div></section></div><section id=\"modelComparison\" class=\"panel full comparison\" aria-label=\"Model comparison\"><div class=\"panelhead\"><div><p class=\"eyebrow\">SAVED MODEL ANALYSIS</p><h2>Model comparison</h2></div><small>Independent of live telemetry</small></div><p class=\"muted comparisonIntro\">Choose any two saved model versions or checkpoints, including two epochs of the same model.</p><div class=\"compareControls\"><fieldset><legend>Baseline (A)</legend><label for=\"compareVersionA\">Model version</label><select id=\"compareVersionA\" disabled><option>Waiting for records</option></select><label for=\"compareEpochA\">Checkpoint</label><select id=\"compareEpochA\" disabled><option>Waiting for records</option></select></fieldset><fieldset><legend>Comparison (B)</legend><label for=\"compareVersionB\">Model version</label><select id=\"compareVersionB\" disabled><option>Waiting for records</option></select><label for=\"compareEpochB\">Checkpoint</label><select id=\"compareEpochB\" disabled><option>Waiting for records</option></select></fieldset></div><div class=\"comparisonActions\"><button type=\"button\" id=\"swapComparison\">Swap A and B</button><button type=\"button\" id=\"resetComparison\">Reset comparison</button></div><p id=\"compareSummary\" class=\"comparisonSummary\" role=\"status\">Waiting for saved metrics.</p><div class=\"tableWrap\"><table aria-label=\"Selected checkpoint comparison\"><thead><tr><th scope=\"col\">Metric</th><th scope=\"col\" id=\"compareHeaderA\">Baseline (A)</th><th scope=\"col\" id=\"compareHeaderB\">Comparison (B)</th><th scope=\"col\">Change (B \u2212 A)</th></tr></thead><tbody id=\"comparisonMetrics\"><tr><td colspan=\"4\">Waiting for saved metrics.</td></tr></tbody></table></div><p class=\"muted foot\" id=\"compareCaution\">Changes are descriptive, not a controlled benchmark. Validation datasets and scoring may differ between versions; an identical held-out test is needed for a fair ranking.</p><div class=\"historyHeading\"><h3>All model versions</h3><small>Best saved validation loss per version</small></div><div class=\"tableWrap\"><table><thead><tr><th>Version</th><th>Epoch</th><th>Validation loss</th><th>Accuracy</th><th>Perplexity</th><th>Paired</th><th>Written</th><th>Status</th></tr></thead><tbody id=\"compareBody\"></tbody></table></div></section><section class=\"panel full\"><div class=\"panelhead\"><div><p class=\"eyebrow\">SAVED EPOCHS</p><h2>Checkpoint history</h2></div><small>Click an epoch to inspect</small></div><div class=\"tableWrap checkpointTable\"><table><thead><tr><th>Epoch</th><th>Train loss</th><th>Val loss</th><th>Accuracy</th><th>Perplexity</th><th>Paired</th><th>Written</th><th>Time</th></tr></thead><tbody id=\"epochBody\"></tbody></table></div></section><section class=\"panel full\"><div class=\"panelhead\"><div><p class=\"eyebrow\">EVALUATION DETAIL</p><h2>Question responses</h2></div><span id=\"testLabel\" class=\"tag\">No test recorded</span></div><div id=\"tests\"></div></section><footer>NIETZSCHE / MODEL RESEARCH <span id=\"sourceLinks\"></span><span>Read-only monitor \u00b7 no model weights downloaded \u00b7 training runs elsewhere</span></footer></main>";
const style=".stable-connect{margin-left:10px;font-size:13px;padding:.35rem .6rem} :host{display:block;--bg:#0a0e15;--panel:#101721;--line:#253248;--muted:#92a2b8;--text:#f1f5fa;--accent:#42dbbc;--blue:#79a7ff;--amber:#f0bd6b;--red:#f28b94;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,\"Segoe UI\",sans-serif;color:var(--text);background:var(--bg);font-size:16px}*{box-sizing:border-box}button,select{font:inherit;color:inherit;background:#172131;border:1px solid #31425b;border-radius:8px;padding:.65rem 1rem;cursor:pointer}button:hover,select:hover{border-color:var(--accent)}button:focus-visible,select:focus-visible,a:focus-visible{outline:2px solid var(--accent);outline-offset:3px}button:disabled{opacity:.5;cursor:wait}a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}.top{display:flex;justify-content:space-between;align-items:center;padding:16px 5%;border-bottom:1px solid var(--line);background:#0d131d;position:sticky;top:0;z-index:2}.brand{display:flex;align-items:center;gap:12px}.mark{display:grid;place-items:center;background:linear-gradient(140deg,#7ef0d2,#1b887e);width:40px;height:40px;border-radius:10px;color:#062a25;font-weight:900;font-size:26px}.brand strong{letter-spacing:.17em;font-size:14px}.brand small{display:block;color:var(--muted);letter-spacing:.18em;font-size:11px;margin-top:3px}.sync{display:flex;align-items:center;gap:16px}.state{display:flex;align-items:center;gap:7px;font-size:14px;color:var(--muted)}.state i{width:8px;height:8px;border-radius:50%;background:var(--amber)}.state.live i{background:var(--accent);box-shadow:0 0 10px #42dbbc66}.state.error i{background:var(--red)}main{max-width:1400px;padding:36px 5% 20px;margin:auto}.hero{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;margin-bottom:24px}.eyebrow{font:600 12px ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.14em;color:var(--accent);margin:0 0 8px}h1{font-size:clamp(33px,5vw,52px);letter-spacing:-.05em;line-height:1.1;margin:0}h2{font-size:20px;margin:0;letter-spacing:-.025em}.muted,small{color:var(--muted)}.hero p.muted{margin:9px 0 0}.last{padding-left:22px;border-left:1px solid var(--line);text-align:right;min-width:230px}.last span,.last small{font-size:12px;display:block;margin:3px 0}.last strong{display:block;font-variant-numeric:tabular-nums}.notice{background:#182336;border:1px solid #334964;border-radius:10px;padding:12px 16px;margin:0 0 18px;font-size:14px;color:#d7e5fb}.notice.good{background:#102923;border-color:#235749;color:#a1e8d7}.notice.warning{background:#2b2218;border-color:#60492d;color:#f1d5aa}.versions{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:20px}.versions button{padding:.55rem .85rem;font-size:14px}.versions .active{background:#133d35;color:#9df4df;border-color:#42dbbc}.ribbon{display:flex;justify-content:space-between;align-items:center;padding:16px 0 19px}.ribbon h2{font-size:27px}.ribbon .right{display:flex;flex-direction:column;gap:6px}.ribbon label{font-size:13px;color:var(--muted)}.metrics{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-bottom:18px}.metric,.panel{background:var(--panel);border:1px solid var(--line);border-radius:13px}.metric{padding:18px;min-height:130px}.metric .label{color:var(--muted);font-size:13px;margin:0 0 13px}.metric strong{font-size:clamp(21px,3vw,34px);letter-spacing:-.045em;font-variant-numeric:tabular-nums}.metric .hint{color:var(--muted);font-size:12px;margin:8px 0 0}.metric.pass strong{color:var(--accent)}.grid{display:grid;grid-template-columns:1.08fr .92fr;gap:16px;margin-bottom:16px}.panel{padding:22px;min-width:0}.full{margin:0 0 16px}.panelhead{display:flex;align-items:flex-start;justify-content:space-between;gap:15px;margin-bottom:20px}.panelhead small{font-size:12px;text-align:right}.chart{min-height:225px;display:flex;align-items:center}.chart svg{width:100%;height:auto;overflow:visible}.empty{color:var(--muted);padding:32px 10px;text-align:center;width:100%}.tag{font-size:12px;border:1px solid #394a63;border-radius:20px;padding:5px 9px;color:var(--muted);white-space:nowrap}.tag.good{color:var(--accent);border-color:#246e60}.tag.warn{color:var(--amber);border-color:#6a5636}.gate-row{display:grid;grid-template-columns:1fr auto;gap:6px 15px;margin:16px 0}.gate-row span{font-size:14px;color:#d1dbea}.gate-row strong{font-size:14px;font-variant-numeric:tabular-nums}.bar{grid-column:1/-1;background:#263247;height:7px;border-radius:12px;overflow:hidden}.bar b{display:block;height:100%;background:var(--blue);border-radius:12px}.bar b.ok{background:var(--accent)}.foot{font-size:13px;margin:22px 0 0;line-height:1.5}.details{display:grid;grid-template-columns:1fr 1fr;gap:15px;margin:0}.details dt{font-size:12px;color:var(--muted);margin-bottom:5px}.details dd{margin:0;font-size:15px;overflow-wrap:anywhere}.callout{padding:14px;border:1px solid var(--line);border-radius:9px;background:#141e2c;font-size:14px;line-height:1.55;color:#c6d2e3;margin-top:20px}.tableWrap{overflow-x:auto}.checkpointTable{max-height:480px;overflow:auto}table{border-collapse:collapse;width:100%;white-space:nowrap;text-align:left;font-size:14px}th{font-weight:500;color:var(--muted);border-bottom:1px solid var(--line);padding:11px 10px}td{padding:12px 10px;border-bottom:1px solid #1c293b;font-variant-numeric:tabular-nums}tr:last-child td{border-bottom:0}tr[data-epoch],tr[data-model]{cursor:pointer}tr[data-epoch]:hover,tr[data-model]:hover,tr.selected{background:#1a2c3c}.answer{padding:14px 0;border-bottom:1px solid var(--line)}.answer:last-child{border:0}.answer strong{font-size:15px}.answer p{line-height:1.6;margin:6px 0;color:#c8d4e4;font-size:14px}.answer .badge{color:var(--muted);font-size:12px}.yes{color:var(--accent)}.no{color:var(--red)}footer{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:16px 0 28px;font-size:12px;color:var(--muted);letter-spacing:.02em}@media(max-width:900px){.metrics{grid-template-columns:repeat(3,minmax(0,1fr))}.grid{grid-template-columns:1fr}.hero{align-items:flex-start}.last{min-width:170px}.panel{padding:17px}}@media(max-width:550px){main{padding:24px 4%}.top{padding:12px 4%}.brand strong{font-size:12px}.brand small{font-size:9px}.sync{gap:7px}.state{font-size:12px}.sync button{font-size:13px;padding:.5rem}.hero{flex-direction:column;gap:12px}.last{text-align:left;border-left:0;padding:0}.last strong{font-size:14px}.metrics{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.metric{padding:12px;min-height:105px}.ribbon{gap:12px}.ribbon h2{font-size:23px}.panelhead{flex-wrap:wrap;margin-bottom:12px}.panelhead small{text-align:left}.chart{min-height:180px}.details{gap:10px}.ribbon select{max-width:140px}.tag{white-space:normal}}\n\n.livepanel{margin-bottom:18px}.liveStats{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:12px;margin-top:16px}.liveStats div{border:1px solid #2a3a4d;background:#0c1320;border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:7px}.liveStats span{font-size:.88rem;color:#9db0c6}.liveStats strong{font-size:1.2rem;font-variant-numeric:tabular-nums}.livepanel .bar{height:9px;margin-top:12px}.livepanel .bar b{display:block;height:100%;background:#42dbbc;transition:width .2s}.livepanel .foot{margin-bottom:0}\n\n/* Error presentation is local unless the trainer reports a critical stop. */\n[hidden]{display:none!important}\n.livepanel.liveError{background:linear-gradient(135deg,#450f19,#260b11);border:2px solid #ff6574;box-shadow:0 0 0 1px #ff657433}\n.livepanel.liveError .eyebrow,.livepanel.liveError h2{color:#fff0f1}\n.livepanel.liveError #liveDetail{font-size:1.08rem;line-height:1.6;color:#ffe8ea;margin:16px 0 3px;overflow-wrap:anywhere;font-weight:600}\n.tag.error{background:#9f1d32;border:1px solid #ff8390;color:white;font-weight:800;letter-spacing:.055em}\n.criticalBanner{padding:16px 18px;background:#b71930;border:2px solid #ff96a1;color:#fff;font-weight:800;font-size:1rem;border-radius:12px;margin-bottom:22px;line-height:1.5;overflow-wrap:anywhere}\n:host(.criticalMode){--bg:#310910;--panel:#410d16;--line:#a13a48;--muted:#f7bfc5;--text:#fff4f5;--accent:#ff9ca8;--blue:#ffc7ce;--amber:#ffcbcf;--red:#ff8996;background:#310910;color:var(--text);min-height:100vh;box-shadow:inset 0 0 0 4px #f3465c}\n:host(.criticalMode) .top{background:#790f20;border-color:#f04b60}\n:host(.criticalMode) .mark{background:linear-gradient(140deg,#ffc4cc,#ef4358);color:#530613}\n:host(.criticalMode) .panel,:host(.criticalMode) .metric,:host(.criticalMode) .notice,:host(.criticalMode) .ribbon,:host(.criticalMode) .callout,:host(.criticalMode) .answer{background:#480f19;border-color:#9f3444;color:var(--text)}\n:host(.criticalMode) .livepanel.liveCritical{background:#8e1024;border-color:#ffb4bd}\n:host(.criticalMode) button,:host(.criticalMode) select,:host(.criticalMode) .tag,:host(.criticalMode) .badge{background:#5a1220;border-color:#b54051;color:#fff2f3}\n:host(.criticalMode) .tag.error{background:#cf1f38;border-color:#ff9aaa}\n:host(.criticalMode) .tableWrap,:host(.criticalMode) th,:host(.criticalMode) td,:host(.criticalMode) .empty{background-color:#3e0d16;border-color:#943343;color:#fff1f2}\n:host(.criticalMode) tr.selected td,:host(.criticalMode) .versions button.active{background:#8e1c30;color:white}\n:host(.criticalMode) .bar{background:#6c1726}\n:host(.criticalMode) .bar b,:host(.criticalMode) .state.live i{background:#ff9ba6}\n:host(.criticalMode) .chart svg{background:#351017;border-radius:8px}\n:host(.criticalMode) .metric.pass{border-color:#d97480}\n\n.follow-check{display:flex;align-items:center;gap:8px;line-height:1.35;font-size:.875rem;cursor:pointer}.follow-check input{accent-color:var(--accent);width:18px;height:18px;margin:0;flex-shrink:0}.model-follow{display:flex;gap:10px;align-items:center;margin-top:9px;flex-wrap:wrap}.model-follow button{font-size:.875rem;padding:.4rem .7rem}.model-follow small,#followState{font-size:.875rem;color:var(--muted)}\n\n/* Saved checkpoint comparison, separate from live telemetry. */\n.comparison{scroll-margin-top:92px}\n.comparisonIntro{margin:0 0 18px;line-height:1.5}\n.compareControls{display:grid;grid-template-columns:1fr 1fr;gap:16px}\n.compareControls fieldset{min-width:0;display:grid;gap:9px;padding:15px;border:1px solid var(--line);border-radius:10px;background:var(--bg)}\n.compareControls legend{font-size:14px;font-weight:650;color:var(--accent);padding:0 6px}\n.compareControls label{font-size:14px;color:var(--muted)}\n.compareControls select{width:100%;min-width:0;max-width:100%}\n.comparisonActions{display:flex;gap:10px;margin-top:15px;flex-wrap:wrap}\n.comparisonActions button{font-size:14px}\n.comparisonSummary{font-size:15px;font-weight:650;margin:20px 0 8px;color:var(--text)}\n.comparison table th[scope=\"row\"]{color:var(--text);font-weight:600}\n.metricDirection{display:block;font-size:12px;font-weight:400;margin-top:4px}\n.comparisonDelta{font-weight:650}\n.historyHeading{display:flex;justify-content:space-between;align-items:baseline;gap:12px;border-top:1px solid var(--line);padding-top:20px;margin:22px 0 8px;flex-wrap:wrap}\n.historyHeading h3{font-size:17px;margin:0}\n.comparisonJump{display:inline-block;font-size:14px;margin-top:10px}\n@media(max-width:550px){.compareControls{grid-template-columns:1fr;gap:10px}.comparisonActions button{flex:1}.comparison{scroll-margin-top:75px}}\n\n.historyChartHeading{margin:18px 0 12px}.historyChartHeading p.muted{margin:0;font-size:14px;line-height:1.5}\n\n:host{min-width:0;background:transparent;font-size:16px}main{max-width:none;padding:0;margin:0}.monitor-toolbar{display:flex;justify-content:flex-end;align-items:center;margin-bottom:12px}.comparisonJump{font-size:14px} :host(.criticalMode){padding:14px;border-radius:12px} @media(max-width:710px){.grid{grid-template-columns:1fr}.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.hero{flex-direction:column}.last{text-align:left;border-left:0;padding:0}}";
function mount(host,request,onCritical=()=>{},monitorUrl,onRefresh=()=>{},onConnectWindow=()=>{}){
 const root=host.attachShadow({mode:"open"});
 root.innerHTML='<style>'+style+'</style>'+template;
 let disposed=false;const alive=()=>!disposed&&host.isConnected;
 const timers=[],listeners=[];
 const interval=(fn,ms)=>{const id=setInterval(()=>{if(alive())fn()},ms);timers.push([id,clearInterval]);return id};
 const later=(fn,ms)=>{const id=setTimeout(()=>{if(alive())fn()},ms);timers.push([id,clearTimeout]);return id};
 const onVisible=fn=>{const f=()=>{if(alive())fn()};document.addEventListener("visibilitychange",f);listeners.push(f)};
 const fetch=(path,options)=>request(path,options);
 function clearPrivateData(){
   models.clear();chartHistoryCache.clear();historyTestsCache.clear();historyMetaCache.clear();selected=null;epoch=null;reportFolder=null;lastSync=null;snapshotRevision=null;liveRecord=null;liveReservation=null;liveReservationListingPartial=false;comparisonState={a:null,b:null,epochA:"latest",epochB:"latest"};versionPinned=false;followLatest=true;
   if(alive()){root.getElementById("lastSync").textContent="Not yet synced";render();paintLive();}
 }
let reportFolder = null;
const $=s=>root.getElementById(s), esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])), num=x=>typeof x==="number"&&Number.isFinite(x), fmt=(v,n=3)=>num(v)?v.toFixed(n):"—", pct=v=>num(v)?(v*100).toFixed(2)+"%":"—", int=v=>num(v)?v.toLocaleString():"—", pair=v=>num(v)?v+"/16":"—";
const safeUrl=u=>typeof u==="string"&&/^https:\/\/drive\.google\.com\/(?:drive\/folders\/|file\/d\/)[\w-]+(?:\/view(?:\?[^\s]*)?)?$/.test(u)?u:null;
let models=new Map(), selected=null,epoch=null,followLatest=true,versionPinned=false,inflight=false,lastSync=null,errors=[];
const vnum=v=>Number(String(v).split(".")[1]), sortVersions=(a,b)=>vnum(a)-vnum(b);
function chooseDefaultVersion(all,heartbeat,reservation,now=Date.now()){
 const versions=[...all.keys()].sort(sortVersions);
 const hasSaved=v=>all.has(v)&&Array.isArray(all.get(v).rows)&&all.get(v).rows.length>0;
 const active=heartbeat&&["training","evaluating","saving","awaiting_review"].includes(heartbeat.status)&&Number.isFinite(Date.parse(heartbeat.updated_at))&&now-Date.parse(heartbeat.updated_at)<=22000&&now-Date.parse(heartbeat.updated_at)>=-5000;
 if(active&&hasSaved(heartbeat.version))return heartbeat.version;
 if(reservation&&hasSaved(reservation.version))return reservation.version;
 return versions.filter(v=>hasSaved(v)&&num(all.get(v).latestWeight)&&all.get(v).latestWeight>0).at(-1)??versions.filter(hasSaved).at(-1)??versions.at(-1)??null;
}
function latestEpochSelection(rows,current,follow){
 const latest=rows.reduce((max,r)=>num(r.epoch)&&(max===null||r.epoch>max)?r.epoch:max,null);
 if(follow||current===null||!rows.some(r=>r.epoch===current))return {epoch:latest,follow:true};
 return {epoch:current,follow:false};
}
function selectDefaultModel(){
 if(versionPinned&&models.has(selected))return false;
 versionPinned=false;
 const next=chooseDefaultVersion(models,liveRecord,liveReservation);
 if(next===selected)return false;
 selected=next;epoch=null;followLatest=true;return true;
}
function testFor(m,e){return m?.tests?.[String(e)]||null}
function counts(m,r){const t=testFor(m,r?.epoch);return {paired:t?.counts?.both_correct??r?.both_correct,written:t?.good_written??(Array.isArray(t?.items)&&t.items.some(i=>typeof i.good_written==="boolean")?t.items.filter(i=>i.good_written===true).length:undefined),original:t?.counts?.original,reverse:t?.counts?.reverse}}
const thresholds={accuracy_min:.6,loss_max:2,perplexity_max:7.4,both_correct:16,good_written:16};
function metricsFor(m,r){const c=counts(m,r);return [{label:"Validation accuracy",value:r?.accuracy,display:pct(r?.accuracy),target:"≥ 60%",pass:num(r?.accuracy)&&r.accuracy>=.6,progress:(r?.accuracy||0)/.6},{label:"Validation loss",value:r?.loss,display:fmt(r?.loss),target:"≤ 2.0",pass:num(r?.loss)&&r.loss<=2,progress:num(r?.loss)&&r.loss>0?2/r.loss:0},{label:"Perplexity",value:r?.perplexity,display:fmt(r?.perplexity,2),target:"≤ 7.4",pass:num(r?.perplexity)&&r.perplexity<=7.4,progress:num(r?.perplexity)&&r.perplexity>0?7.4/r.perplexity:0},{label:"Paired answers",value:c.paired,display:pair(c.paired),target:"16/16",pass:c.paired===16,progress:(c.paired||0)/16},{label:"Good written answers",value:c.written,display:pair(c.written),target:"16/16",pass:c.written===16,progress:(c.written||0)/16}]}
function best(m){return m.rows.filter(r=>num(r.loss)).reduce((a,r)=>!a||r.loss<a.loss?r:a,null)}
function status(m){return m.report?.training_status?.replaceAll("_"," ")|| (m.rows.length&&m.report?.end>=m.rows.at(-1).epoch?"Evaluation saved":m.latestWeight?"Checkpoint saved; evaluation pending":"Waiting for results")}
function detail(label,value){return '<div><dt>'+esc(label)+'</dt><dd>'+esc(value??"—")+'</dd></div>'}
async function pool(items,limit,fn){let i=0;const workers=Array.from({length:Math.min(limit,items.length)},async()=>{while(i<items.length){const x=items[i++];try{await fn(x)}catch(e){errors.push(name(x)||String(x)+": "+e.message)}}});await Promise.all(workers)}
const REFRESH_MS=5000;let snapshotRevision=null,liveReservation=null,liveReservationListingPartial=false;
async function refresh(force=false){if(!alive()||inflight)return;inflight=true;$("refresh").disabled=true;$("connection").className="state";$("connection").innerHTML="<i></i> Syncing";try{
 const res=await fetch("/api/snapshot",{method:"POST",headers:{"Content-Type":"application/json",...(!force&&snapshotRevision?{"X-Snapshot-Revision":snapshotRevision}:{})},body:"{}"});
 const data=await res.json();if(!alive())return;
 if(!res.ok||data.status!=="success"){let err=new Error(data.message||"Drive unavailable.");err.connect=data.connect;err.needsWindow=data.needsWindow===true;throw err}
 snapshotRevision=typeof data.revision==="string"?data.revision:null;
 if(!data.unchanged){liveReservation=data.reservation||null;liveReservationListingPartial=data.reservationListingPartial===true;}
 for(const m of data.models||[]){let old=models.get(m.version);if(!m.rows?.length&&old?.rows?.length){m.rows=old.rows;m.tests=old.tests;m.report=old.report;m.reportUrl=old.reportUrl;m.reportModified=old.reportModified;}if(m.historyListingPartial&&old?.historyReports){const seen=new Set((m.historyReports||[]).map(r=>r.end));m.historyReports=[...(m.historyReports||[]),...old.historyReports.filter(r=>!seen.has(r.end)&&chartHistoryCache.has(r.key))].sort((a,b)=>b.end-a.end)}models.set(m.version,m)}
 reportFolder=data.reportFolder||reportFolder; errors=data.errors||[];lastSync=new Date(data.checkedAt);$("lastSync").textContent=lastSync.toLocaleString();
 const switched=selectDefaultModel();if(!data.unchanged||switched)render();else advanceChartHistory();
 $("connection").className=errors.length?"state error":"state live";$("connection").innerHTML="<i></i> "+(errors.length?"Partial sync":"Drive connected");
 $("notice").className="notice "+(errors.length?"warning":"good");$("notice").textContent=errors.length?"Some sources could not be refreshed. Available records are shown; missing or older data is not estimated. "+errors.slice(0,3).join(" / "):"Showing latest saved reports and checkpoint metrics. Live trainer activity appears separately above.";
 }catch(e){if(!alive())return;if(e.connect)clearPrivateData();$("connection").className="state error";$("connection").innerHTML="<i></i> Sync unavailable";$("notice").className="notice warning";$("notice").textContent="Unable to refresh Google Drive. "+(lastSync?"Previously loaded results are stale. ":"")+e.message;if(e.connect){const a=document.createElement("a");a.href=monitorUrl;a.target="_blank";a.rel="noopener noreferrer";a.textContent=" Sign in to private monitor";$("notice").append(a)}if(e.connect||e.needsWindow){const action=document.createElement("button");action.type="button";action.className="stable-connect";action.textContent="Connect data window";action.onclick=()=>{onConnectWindow();later(()=>{refresh(true);pollLive()},100)};$("notice").append(action)}render()}finally{inflight=false;if(alive())$("refresh").disabled=false}}
function selectVersion(v){if(!models.has(v))return;selected=v;versionPinned=true;epoch=null;followLatest=true;render()}
function selectEpoch(e){const value=Number(e);if(!models.get(selected)?.rows?.some(r=>r.epoch===value))return;epoch=value;followLatest=false;versionPinned=true;render()}
function chart(target,rows,series,options={}){const el=$(target),points=rows.filter(r=>series.some(s=>num(r[s.key])));if(!points.length){el.innerHTML='<div class="empty">No saved metrics for this version yet.</div>';return}const vals=points.flatMap(r=>series.filter(s=>num(r[s.key])).map(s=>r[s.key]));if(num(options.target))vals.push(options.target);let min=Math.min(...vals),max=Math.max(...vals);if(min===max){min-=.1;max+=.1}const pad=(max-min)*.12;min=Math.max(0,min-pad);max+=pad;const left=53,right=574,top=19,bottom=216,e0=0,e1=Math.max(1,options.latestEpoch||0,points.at(-1).epoch);const X=e=>e1===e0?(left+right)/2:left+(e-e0)/(e1-e0)*(right-left),Y=v=>bottom-(v-min)/(max-min)*(bottom-top);let svg='<svg viewBox="0 0 610 '+(series.length>2?282:260)+'" role="img" aria-label="'+esc(target)+'">';for(let i=0;i<5;i++){let v=min+(max-min)*i/4,y=Y(v);svg+='<line x1="'+left+'" x2="'+right+'" y1="'+y+'" y2="'+y+'" stroke="#28364b" stroke-dasharray="3 4"/><text x="43" y="'+(y+4)+'" fill="#92a2b8" font-size="12" text-anchor="end">'+esc(options.percentage?pct(v):fmt(v,2))+'</text>'}const ticks=[...new Set(Array.from({length:7},(_,i)=>Math.round(e1*i/6)))];for(const e of ticks){svg+='<text x="'+X(e)+'" y="237" fill="#92a2b8" font-size="12" text-anchor="middle">'+e+'</text>'}

 if(num(options.target))svg+='<line x1="'+left+'" x2="'+right+'" y1="'+Y(options.target)+'" y2="'+Y(options.target)+'" stroke="#f0bd6b" stroke-dasharray="6 4"/><text x="'+right+'" y="'+(Y(options.target)-6)+'" fill="#f0bd6b" font-size="11" text-anchor="end">Target</text>';
 for(const [i,s] of series.entries()){const p=points.filter(r=>num(r[s.key]));if(!p.length)continue;let segment=[];const draw=()=>{if(segment.length>1)svg+='<polyline fill="none" stroke="'+s.color+'" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="'+segment.map(r=>X(r.epoch)+","+Y(r[s.key])).join(" ")+'"/>';segment=[]};for(const r of p){if(segment.length&&r.epoch!==segment.at(-1).epoch+1)draw();segment.push(r)}draw();for(const r of p){svg+='<circle cx="'+X(r.epoch)+'" cy="'+Y(r[s.key])+'" r="'+(r.epoch===epoch?5:2.5)+'" fill="'+s.color+'"><title>Epoch '+r.epoch+': '+esc(options.percentage?pct(r[s.key]):fmt(r[s.key]))+'</title></circle>'}svg+='<circle cx="'+(left+(i%2)*250)+'" cy="'+(254+Math.floor(i/2)*18)+'" r="4" fill="'+s.color+'"/><text x="'+(left+10+(i%2)*250)+'" y="'+(258+Math.floor(i/2)*18)+'" fill="#a5b6cb" font-size="11">'+esc(s.label)+'</text>'}svg+='</svg>';el.innerHTML=svg}


// Historical reports are loaded in small batches and retained in this browser tab.
const chartHistoryCache=new Map(),historyTestsCache=new Map(),historyMetaCache=new Map();let fullTimeline=true;let historyBusy=false,historyRetryAt=0;
function allChartRows(m,cache=chartHistoryCache){
 const map=new Map();
 for(const r of [...(m?.historyReports||[])].reverse()){
  for(const p of cache.get(r.key)||[])if(Number.isSafeInteger(p.epoch)&&p.epoch>=0)map.set(p.epoch,p);
 }
 for(const r of m?.rows||[])if(Number.isSafeInteger(r.epoch)&&r.epoch>=0)map.set(r.epoch,r);
 return [...map.values()].sort((a,b)=>a.epoch-b.epoch);
}
function missingHistory(m,cache=chartHistoryCache){
 return (m?.historyReports||[]).filter(r=>!cache.has(r.key)).sort((a,b)=>a.end-b.end);
}
function seedHistory(m){
 const latest=m?.historyReports?.find(r=>r.end===m.report?.end);
 if(latest&&!chartHistoryCache.has(latest.key)){
  const rows=(m.rows||[]).filter(r=>r.epoch<=latest.end);
  if(rows.some(r=>r.epoch===latest.end)){chartHistoryCache.set(latest.key,rows);historyTestsCache.set(latest.key,m.tests||{});historyMetaCache.set(latest.key,m.report||{});}
 }
}
function timelineModels(){
 const m=models.get(selected);
 const a=models.get("0.10"),b=models.get("0.11");
 // The experimental 0.11 folder used restarting epoch numbering. Only merge
 // chronology when saved 0.11 records have global epoch numbers beyond E260.
 const continuation=!!a?.rows?.length&&b?.rows?.some(r=>r.epoch>260);
 return {models:continuation&&fullTimeline&&["0.10","0.11"].includes(selected)?[a,b]:m?[m]:[],showControl:continuation&&["0.10","0.11"].includes(selected)};
}
function timelineRows(items){
 const combined=new Map();
 for(const m of items)for(const r of allChartRows(m)){
  if(m.version==="0.11"&&r.epoch<=260)continue; // pre-upgrade experimental epochs are not part of the global chronology
  const row=combined.get(r.epoch)||{epoch:r.epoch};
  for(const k of ["loss","train_loss","accuracy"])if(num(r[k]))row[k+"_"+m.version]=r[k];
  combined.set(r.epoch,row);
 }
 return [...combined.values()].sort((a,b)=>a.epoch-b.epoch);
}
function renderHistoryCharts(){
 const {models:scope,showControl}=timelineModels();
 $("timelineControl").hidden=!showControl;$("fullTimeline").checked=fullTimeline;
 for(const m of scope)seedHistory(m);
 const multi=scope.length>1,m=scope[0];
 const single=allChartRows(m),rows=multi?timelineRows(scope):single,last=rows.at(-1)?.epoch??0,remaining=scope.reduce((n,v)=>n+missingHistory(v).length,0);
 const colors=[["#42dbbc","#79a7ff"],["#f0bd6b","#c99aff"]];
 const loss=multi?scope.flatMap((v,i)=>[{key:"loss_"+v.version,color:colors[i][0],label:"v"+v.version+" validation"},{key:"train_loss_"+v.version,color:colors[i][1],label:"v"+v.version+" training"}]):[{key:"loss",color:"#42dbbc",label:"Validation loss"},{key:"train_loss",color:"#79a7ff",label:"Training loss"}];
 const accuracy=multi?scope.map((v,i)=>({key:"accuracy_"+v.version,color:colors[i][0],label:"Nietzsche "+v.version})): [{key:"accuracy",color:"#42dbbc",label:"Validation accuracy"}];
 chart("lossChart",rows,loss,{target:2,latestEpoch:last});chart("accuracyChart",rows,accuracy,{target:.6,percentage:true,latestEpoch:last});
 const first=rows[0]?.epoch,missing=rows.length?last-first+1-rows.length:0;
 let note=multi?" · separate series by version":" · selected version only";
 if(multi){
  const b=scope[1],meta=[...(b.historyReports||[])].sort((x,y)=>x.end-y.end).map(r=>historyMetaCache.get(r.key)).filter(Boolean);
  const start=meta.find(r=>r.parent?.version==="0.10"&&num(r.parent.epoch)&&num(r.start));
  if(start)note+=" · v0.11 starts E"+start.start+" from v0.10 E"+start.parent.epoch+" (not the latest epoch)";
  const expansion=meta.find(r=>num(r.expansionFirstEpoch))?.expansionFirstEpoch;if(num(expansion))note+=" · reasoning/conversation material added E"+expansion;
 }
 $("chartHistoryInfo").textContent=rows.length?"Epoch 0–"+last+" · "+rows.length+" recorded epochs"+(first>0?(first===1?" · no epoch 0 measurement":" · first loaded record E"+first):"")+note+(remaining?" · loading "+remaining+" older reports":"")+(missing>0?" · "+missing+" missing epochs within loaded range":"")+(scope.some(v=>v.historyListingPartial)?" · report inventory may be incomplete":"")+(Date.now()<historyRetryAt&&remaining?" · retrying unavailable reports shortly":""):"Waiting for saved training metrics.";
}
async function advanceChartHistory(){
 if(!alive()||historyBusy||document.hidden||Date.now()<historyRetryAt)return;
 const wanted=[...new Set([...timelineModels().models.map(m=>m.version),selected,comparisonState.a,comparisonState.b])].map(v=>models.get(v)).filter(Boolean);
 for(const m of wanted)seedHistory(m);
 const m=wanted.find(n=>missingHistory(n).length);
 const pending=missingHistory(m).slice(0,4);
 if(!m||!pending.length)return;
 historyBusy=true;let failed=false;
 try{
  const q=await fetch("/api/history",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({version:m.version,ends:pending.map(r=>r.end)})});
  const j=await q.json();if(!alive())return;if(j.connect)clearPrivateData();if(!q.ok||j.status!=="success"||j.version!==m.version)throw Error("History unavailable");
  for(const result of j.batches||[]){
   if(pending.some(r=>r.end===result.end&&r.key===result.key)&&Array.isArray(result.rows)&&result.rows.length){chartHistoryCache.set(result.key,result.rows);historyTestsCache.set(result.key,result.tests||{});historyMetaCache.set(result.key,result.meta||{});}
  }
  failed=pending.some(r=>!chartHistoryCache.has(r.key));
 }catch{failed=true}finally{
  historyBusy=false;if(!alive())return;if(failed)historyRetryAt=Date.now()+30000;
  renderHistoryCharts();renderComparison();
  if(!failed&&!document.hidden)later(advanceChartHistory,100);
 }
}

// Checkpoint comparison is independent of the active model, checkpoint, and live telemetry.
let comparisonState={a:null,b:null,epochA:"latest",epochB:"latest"};
function comparisonModel(m){
 if(!m)return null;
 seedHistory(m);
 const tests={};
 for(const r of [...(m.historyReports||[])].reverse())Object.assign(tests,historyTestsCache.get(r.key)||{});
 Object.assign(tests,m.tests||{});
 return {...m,rows:allChartRows(m),tests};
}
function comparisonDefaults(all,active){
 const available=[...all.keys()].sort(sortVersions).filter(v=>all.get(v)?.rows?.some(r=>num(r.epoch)));
 const b=available.includes(active)?active:available.at(-1)??null;
 const a=available.filter(v=>sortVersions(v,b)<0).at(-1)??available.find(v=>v!==b)??b;
 return {a,b,epochA:a===b?"best":"latest",epochB:"latest"};
}
function comparisonRow(m,choice){
 const rows=(m?.rows||[]).filter(r=>num(r.epoch));
 if(choice==="best")return best({rows})??null;
 if(choice==="latest")return rows.reduce((a,r)=>!a||r.epoch>a.epoch?r:a,null);
 return rows.find(r=>String(r.epoch)===String(choice))??null;
}
function comparisonMeasurements(a,ra,b,rb){
 const ca=counts(a,ra),cb=counts(b,rb);
 const fields=[
 ["Validation accuracy",ra?.accuracy,rb?.accuracy,pct,d=>(d*100).toFixed(2)+" pp","higher"],
 ["Validation loss",ra?.loss,rb?.loss,v=>fmt(v),d=>d.toFixed(3),"lower"],
 ["Perplexity",ra?.perplexity,rb?.perplexity,v=>fmt(v,2),d=>d.toFixed(2),"lower"],
 ["Paired answers",ca.paired,cb.paired,pair,d=>String(d),"higher"],
 ["Good written answers",ca.written,cb.written,pair,d=>String(d),"higher"],
 ["Training loss",ra?.train_loss,rb?.train_loss,v=>fmt(v),d=>d.toFixed(3),"lower"],
 ["Validation tokens",ra?.targets,rb?.targets,int,d=>d.toLocaleString(),"context"],
 ["Training tokens",ra?.train_targets,rb?.train_targets,int,d=>d.toLocaleString(),"context"],
 ];
 return fields.map(([label,x,y,display,deltaFormat,direction])=>{
  const comparable=num(x)&&num(y),d=comparable?y-x:null;
  // Deltas are raw measurements, never a cross-dataset winner classification.
  const magnitude=comparable?deltaFormat(Math.abs(d)):"";
  return {label,a:display(x),b:display(y),delta:comparable?(d>0?"+":d<0?"−":"")+magnitude:"—",direction};
 });
}
function renderComparison(){
 const versions=[...models.keys()].sort(sortVersions).filter(v=>models.get(v)?.rows?.some(r=>num(r.epoch)));
 if(!versions.length){
  for(const key of ["compareVersionA","compareVersionB","compareEpochA","compareEpochB","swapComparison","resetComparison"])$(key).disabled=true;
  $("compareSummary").textContent="No saved checkpoint metrics available yet.";return;
 }
 const defaults=comparisonDefaults(models,selected);
 if(!versions.includes(comparisonState.a)){comparisonState.a=defaults.a;comparisonState.epochA=defaults.epochA;}
 if(!versions.includes(comparisonState.b)){comparisonState.b=defaults.b;comparisonState.epochB=defaults.epochB;}
 const option=(value,label,current)=>'<option value="'+esc(value)+'"'+(String(value)===String(current)?' selected':'')+'>'+esc(label)+'</option>';
 for(const side of ["A","B"]){
  const vk=side.toLowerCase(),ek="epoch"+side,v=comparisonState[vk],m=comparisonModel(models.get(v));
  const vSelect=$("compareVersion"+side),eSelect=$("compareEpoch"+side);
  vSelect.disabled=false;vSelect.innerHTML=versions.map(n=>option(n,"Nietzsche "+n,v)).join("");
  const latest=comparisonRow(m,"latest"),bestRow=comparisonRow(m,"best");
  const unavailable=!comparisonRow(m,comparisonState[ek])&&comparisonState[ek]!=="latest"&&comparisonState[ek]!=="best";
  eSelect.disabled=false;eSelect.innerHTML=option("latest","Latest saved · E"+latest.epoch,comparisonState[ek])+(bestRow?option("best",(missingHistory(models.get(v)).length?"Best loaded loss · E":"Best validation loss · E")+bestRow.epoch,comparisonState[ek]):"")+(unavailable?option(comparisonState[ek],"Epoch "+comparisonState[ek]+" · unavailable",comparisonState[ek]):"")+[...m.rows].filter(r=>num(r.epoch)).sort((a,b)=>b.epoch-a.epoch).map(r=>option(r.epoch,"Epoch "+r.epoch,comparisonState[ek])).join("");
 }
 const a=comparisonModel(models.get(comparisonState.a)),b=comparisonModel(models.get(comparisonState.b)),ra=comparisonRow(a,comparisonState.epochA),rb=comparisonRow(b,comparisonState.epochB);
 $("swapComparison").disabled=false;$("resetComparison").disabled=false;
 $("compareHeaderA").textContent="Nietzsche "+a.version+" · E"+(ra?.epoch??"—");
 $("compareHeaderB").textContent="Nietzsche "+b.version+" · E"+(rb?.epoch??"—");
 $("compareSummary").textContent=ra&&rb?"Nietzsche "+a.version+" E"+ra.epoch+" vs Nietzsche "+b.version+" E"+rb.epoch+(a.version===b.version&&ra.epoch===rb.epoch?" · same checkpoint":""):"Choose two saved checkpoints.";
 const remaining=[...new Set([comparisonState.a,comparisonState.b])].reduce((n,v)=>n+missingHistory(models.get(v)).length,0);if(remaining)$("compareSummary").textContent+=" · Loading older checkpoints ("+remaining+" reports remaining).";
 $("comparisonMetrics").innerHTML=comparisonMeasurements(a,ra,b,rb).map(r=>'<tr><th scope="row">'+esc(r.label)+(r.direction==="context"?"":'<small class="metricDirection">'+esc(r.direction==="higher"?"Higher is better":"Lower is better")+'</small>')+'</th><td>'+esc(r.a)+'</td><td>'+esc(r.b)+'</td><td class="comparisonDelta">'+esc(r.delta)+'</td></tr>').join("");
 $("compareCaution").textContent=(a.version===b.version?"Within-version changes are descriptive; confirm the validation dataset and scoring remained unchanged.":"Cross-version changes are descriptive, not a controlled benchmark. Validation datasets and scoring may differ; an identical held-out test is needed for a fair ranking.")+(num(ra?.targets)&&num(rb?.targets)&&ra.targets!==rb.targets?" These checkpoints report different validation-token counts.":"")+" A dash means the measurement is not available.";
}
function bindComparison(){
 for(const side of ["A","B"]){
  $("compareVersion"+side).onchange=e=>{comparisonState[side.toLowerCase()]=e.target.value;comparisonState["epoch"+side]="latest";renderComparison();advanceChartHistory()};
  $("compareEpoch"+side).onchange=e=>{comparisonState["epoch"+side]=e.target.value;renderComparison()};
 }
 $("swapComparison").onclick=()=>{const {a,b,epochA,epochB}=comparisonState;comparisonState={a:b,b:a,epochA:epochB,epochB:epochA};renderComparison()};
 $("resetComparison").onclick=()=>{comparisonState=comparisonDefaults(models,selected);renderComparison()};
}

function render(){if(!alive())return;const versions=[...models.keys()].sort(sortVersions);$("versions").innerHTML=versions.map(v=>'<button data-version="'+esc(v)+'" class="'+(v===selected?"active":"")+'">Nietzsche '+esc(v)+'</button>').join("");for(const b of $("versions").querySelectorAll("button"))b.onclick=()=>selectVersion(b.dataset.version);
 const m=models.get(selected)||{version:selected,rows:[],tests:{}};const rows=m.rows||[];const resolved=latestEpochSelection(rows,epoch,followLatest);epoch=resolved.epoch;followLatest=resolved.follow;$("followLatest").checked=followLatest;$("followLatest").disabled=!rows.length;$("followState").textContent=followLatest?"Following latest saved checkpoint":"Pinned to epoch "+epoch;$("followModel").hidden=!versionPinned;$("modelFollowState").textContent=versionPinned?"Model selected manually":"Following active saved model";const r=rows.find(r=>r.epoch===epoch)||null;const b=best(m);
 $("modelTitle").textContent=selected?"Nietzsche "+selected:"Nietzsche";$("modelNote").textContent=status(m)+(m.latestWeight?(m.inventoryPartial?" · latest observed weight E":" · latest saved weight E")+m.latestWeight:"");
 $("epochSelect").disabled=!rows.length;$("epochSelect").innerHTML=rows.length?rows.map(p=>'<option value="'+p.epoch+'" '+(p.epoch===epoch?"selected":"")+' >Epoch '+p.epoch+(p.epoch===b?.epoch?" · best loss":"")+'</option>').reverse().join(""):'<option>No saved metrics</option>';
 const mm=metricsFor(m,r),passed=mm.filter(x=>x.pass).length,measured=mm.filter(x=>num(x.value)).length;$("metrics").innerHTML=mm.map(x=>'<article class="metric '+(x.pass?"pass":"")+'"><p class="label">'+esc(x.label)+'</p><strong>'+esc(x.display)+'</strong><p class="hint">Target '+esc(x.target)+'</p></article>').join("");
 $("gateBadge").className="tag "+(passed===5?"good":measured?"warn":"");$("gateBadge").textContent=measured?passed+"/5 targets passed":"Not evaluated";$("gate").innerHTML=mm.map(x=>'<div class="gate-row"><span>'+esc(x.label)+'</span><strong>'+esc(x.display)+' / '+esc(x.target)+'</strong><div class="bar"><b class="'+(x.pass?"ok":"")+'" style="width:'+Math.round(Math.max(0,Math.min(1,x.progress))*100)+'%"></b></div></div>').join("");
 renderHistoryCharts();
 const cfg=m.run||m.report?.training||{};const c=counts(m,r);$("details").innerHTML=[detail("Saved metric epochs",int(rows.length)),detail("Weight files in Drive",(m.inventoryPartial?"At least ":"")+int(m.weights)),detail("Best validation epoch",b?"E"+b.epoch:"—"),detail("Training loss",fmt(r?.train_loss)),detail("Validation tokens",int(r?.targets)),detail("Training tokens",int(r?.train_targets)),detail("Epoch duration",num(r?.seconds)?fmt(r.seconds,1)+" s":"—"),detail("Factual answers",pair(r?.factual)),detail("Original / reverse",pair(c.original)+" · "+pair(c.reverse)),detail("Training algorithm",cfg.algorithm||"—"),detail("Learning rate",cfg.lr??"—"),detail("Batch size",cfg.batch??"—"),detail("Parent",cfg.parent_version?"v"+cfg.parent_version+" E"+cfg.parent_epoch:m.report?.parent?.version?"v"+m.report.parent.version+" E"+m.report.parent.epoch:"—"),detail("Report updated",m.reportModified?new Date(m.reportModified).toLocaleString():"—")].join("");
 $("runNote").textContent=[m.report?.possible_overfitting?"Overfitting flagged.":null,m.report?.summary,m.report?.reason,m.report?.validation_trend].filter(Boolean).join(" ")||"No saved review yet. Metrics appear once the trainer writes JSON to Google Drive.";if(m.inventoryPartial)$("runNote").textContent+=" Folder listing is bounded; observed checkpoint counts may be incomplete. The evaluation report is shown independently.";
 renderComparison();advanceChartHistory();
 $("compareBody").innerHTML=versions.map(v=>{const n=models.get(v),p=best(n),c=counts(n,p);return '<tr data-model="'+esc(v)+'" tabindex="0" class="'+(v===selected?"selected":"")+'"><td>Nietzsche '+esc(v)+'</td><td>'+esc(p?.epoch??"—")+'</td><td>'+fmt(p?.loss)+'</td><td>'+pct(p?.accuracy)+'</td><td>'+fmt(p?.perplexity,2)+'</td><td>'+pair(c.paired)+'</td><td>'+pair(c.written)+'</td><td>'+esc(status(n))+'</td></tr>'}).join("")||'<tr><td colspan="8">Waiting for Drive connection.</td></tr>';for(const a of $("compareBody").querySelectorAll("tr[data-model]")){a.onclick=()=>selectVersion(a.dataset.model);a.onkeydown=e=>{if(e.key==="Enter")selectVersion(a.dataset.model)}}
 $("epochBody").innerHTML=[...rows].reverse().map(p=>{const c=counts(m,p);return '<tr data-epoch="'+p.epoch+'" tabindex="0" class="'+(p.epoch===epoch?"selected":"")+'"><td>E'+p.epoch+(p.epoch===b?.epoch?" · best":"")+'</td><td>'+fmt(p.train_loss)+'</td><td>'+fmt(p.loss)+'</td><td>'+pct(p.accuracy)+'</td><td>'+fmt(p.perplexity,2)+'</td><td>'+pair(c.paired)+'</td><td>'+pair(c.written)+'</td><td>'+ (num(p.seconds)?fmt(p.seconds,1)+" s":"—")+'</td></tr>'}).join("")||'<tr><td colspan="8">No saved epoch metrics available.</td></tr>';for(const a of $("epochBody").querySelectorAll("tr[data-epoch]")){a.onclick=()=>selectEpoch(a.dataset.epoch);a.onkeydown=e=>{if(e.key==="Enter")selectEpoch(a.dataset.epoch)}}
 const t=testFor(m,epoch);$("testLabel").textContent=t?"Epoch "+epoch:"No test recorded";$("tests").innerHTML=Array.isArray(t?.items)?t.items.map(i=>'<div class="answer"><strong>'+esc(i.question||"Question")+'</strong><p>Expected: '+esc(i.key||"—")+' · response: '+esc(i.generated||"—")+'</p><span class="badge">Original margin '+fmt(i.original_margin)+' · Reverse margin '+fmt(i.reverse_margin)+' · Written: <b class="'+(i.good_written===true?"yes":i.good_written===false?"no":"")+'">'+(i.good_written===true?"Pass":i.good_written===false?"Fail":"Not scored")+'</b></span></div>').join(""):'<div class="empty">No detailed question evaluation saved for this checkpoint.</div>';
 $("sourceLinks").innerHTML=[m.reportUrl?['Evaluation report',m.reportUrl]:null,m.url?['Checkpoint folder',m.url]:null,reportFolder?['All evaluation reports',reportFolder]:null].filter(Boolean).map(([label,url])=>safeUrl(url)?'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(label)+'</a>':"").join(" · ");
}
$("jumpComparison").onclick=()=>$("modelComparison").scrollIntoView({behavior:"smooth",block:"start"});$("refresh").onclick=()=>{onRefresh();refresh(true);pollLive()};$("epochSelect").onchange=e=>selectEpoch(e.target.value);$("followLatest").onchange=e=>{followLatest=e.target.checked;if(!followLatest)versionPinned=true;render()};$("followModel").onclick=()=>{versionPinned=false;followLatest=true;epoch=null;selectDefaultModel();render()};$("fullTimeline").onchange=e=>{fullTimeline=e.target.checked;renderHistoryCharts();advanceChartHistory()};bindComparison();render();refresh();interval(()=>{if(!document.hidden)refresh()},REFRESH_MS);onVisible(()=>{if(!document.hidden&&(!lastSync||Date.now()-lastSync>=REFRESH_MS))refresh()});

let liveRecord=null, liveBusy=false, liveError=null;
 let stepObservation=null,observedStepRate=null;
 function observeStepRate(x){
  if(!x?.run_key||!num(x.epoch)||!num(x.step)||!num(x.steps)||x.step<0||x.step>x.steps){stepObservation=null;observedStepRate=null;return}
  const time=Date.parse(x.updated_at);if(!Number.isFinite(time))return;
  const key=x.run_key+":"+x.epoch;
  if(!stepObservation||stepObservation.key!==key||x.step<stepObservation.step){stepObservation={key,step:x.step,time};observedStepRate=num(x.steps_per_second)?x.steps_per_second:null;return}
  if(num(x.steps_per_second))observedStepRate=x.steps_per_second;
  else if(x.status==="training"&&x.step>stepObservation.step&&time>stepObservation.time)observedStepRate=(x.step-stepObservation.step)/((time-stepObservation.time)/1000);
  if(x.step>stepObservation.step&&time>stepObservation.time)stepObservation={key,step:x.step,time};
 }

const liveLabels={idle:"Waiting for trainer",training:"Training",evaluating:"Evaluating",saving:"Saving for review",awaiting_review:"Awaiting review",stopped:"Stopped"};
function classifyLive(x,connectionError,now=Date.now(),reservation=null){
 const age=x?.updated_at?(now-Date.parse(x.updated_at))/1000:null;
 const active=!!x&&["training","evaluating","saving"].includes(x.status);
 const fresh=age!==null&&Number.isFinite(age)&&age>=-5&&age<=22;
 // Keep a confirmed critical stop visible even if the next poll fails.
 if(x?.status==="stopped"||x?.severity==="critical")return {severity:"critical",message:x.error_message||"Training stopped before completing. Check the trainer's error and review the existing reservation before restarting.",age,active,fresh};
 const reserved=reservation&&Number.isInteger(reservation.start)&&Number.isInteger(reservation.end)&&reservation.end>=reservation.start&&reservation.start>0;
 const matchingHeartbeat=x&&(!reservation?.version||x.version===reservation.version)&&x.epoch_start===reservation?.start&&(x.epoch_end===reservation?.end||(reservation?.version==="0.11"&&num(x.epoch_end)&&x.epoch_end>=reservation.start&&x.epoch_end<=reservation.end))&&fresh;
 const reserveNotice=reserved?"Training block E"+reservation.start+"–E"+reservation.end+" is reserved, but an active process is not independently confirmed. ":"";
 if(connectionError)return {severity:"error",message:reserveNotice+"Live telemetry unavailable: "+connectionError,age,active,fresh};
 if(reserved&&!matchingHeartbeat&&(!x||x.status==="idle"||active))return {severity:"error",message:reserveNotice+"No fresh heartbeat from this block. Live step, loss and resource usage are unavailable; check the existing trainer, not a second run.",age,active,fresh};
 if(x?.status==="error"||x?.severity==="error")return {severity:"error",message:x.error_message||"The trainer reported an error. Check the current run.",age,active,fresh};
 if(active&&!fresh)return {severity:"error",message:"Heartbeat lost. No fresh trainer data has arrived within 22 seconds. Check the automatic trainer or its connection.",age,active,fresh};
 return {severity:"normal",message:"",age,active,fresh};
}
function paintLive(){if(!alive())return;
 const x=liveRecord,{severity,message,age,active,fresh}=classifyLive(x,liveError,Date.now(),liveReservation);
 const error=severity!=="normal",critical=severity==="critical";
 $("livePanel").classList.toggle("liveError",error);
 $("livePanel").classList.toggle("liveCritical",critical);
 host.classList.toggle("criticalMode",critical);onCritical(critical);
 $("criticalBanner").hidden=!critical;
 $("criticalBanner").textContent=critical?"CRITICAL TRAINER ERROR — "+message:"";
 $("liveBadge").className="tag "+(error?"error":active&&fresh?"good":"");
 $("liveBadge").textContent=critical?"CRITICAL ERROR":error?"ERROR":!x?"Waiting for heartbeat":x.status==="idle"&&x.updated_at?(liveReservationListingPartial&&!fresh?"Reservation status unknown":"Between training blocks"):liveLabels[x.status]||"Unknown";
 $("liveProgress").hidden=error;
 $("liveStats").hidden=error;
 $("liveUpdated").hidden=error;
 if(error){
  $("liveDetail").textContent=message;
  $("liveStats").replaceChildren();
  $("liveBar").style.width="0%";
  $("liveUpdated").textContent="";
  return;
 }
 $("liveDetail").textContent=!x||x.status==="idle"?(x?.updated_at?(liveReservationListingPartial&&!fresh?"Last heartbeat reported idle, but the reservation listing is incomplete. Current trainer status is not confirmed.":"Between training blocks. Last reported trainer measurements are below."):"Waiting for the automatic trainer to publish its first heartbeat. No second training session is needed."):"Nietzsche "+x.version+" · "+(x.device||"Device not reported")+" · "+(liveLabels[x.status]||"Unknown");
 const progress=x&&num(x.step)&&num(x.steps)&&x.steps>0?100*Math.min(1,x.step/x.steps):0;
 $("liveBar").style.width=progress.toFixed(1)+"%";$("liveProgress").setAttribute("aria-label","Current epoch progress "+progress.toFixed(0)+" percent");
 const rate=num(x?.steps_per_second)?x.steps_per_second:observedStepRate;
 const savedModel=typeof models!=="undefined"&&x?models.get(x.version):null;
 const savedEpoch=num(x?.last_saved_epoch)?x.last_saved_epoch:savedModel?.latestWeight;
 const scoredEpoch=num(x?.last_evaluated_epoch)?x.last_evaluated_epoch:savedModel?.report?.end;
 const fields=x?[["Epoch",num(x.epoch)?x.epoch+" / "+(x.epoch_end??"—"):"Waiting for run"],["Step",num(x.step)?int(x.step)+" / "+int(x.steps):"Waiting for steps"],["Mean training loss",num(x.train_loss)?fmt(x.train_loss,4):"Not reported"],["Observed steps/sec",num(rate)?fmt(rate,2):x.status==="training"?"Collecting samples":"Not reported"],["CPU usage",num(x.cpu_percent)?fmt(x.cpu_percent,1)+"%":"Not reported"],["RAM usage",num(x.ram_percent)?fmt(x.ram_percent,1)+"%":"Not reported"],["Elapsed",num(x.elapsed_seconds)?Math.floor(x.elapsed_seconds/60)+"m "+Math.floor(x.elapsed_seconds%60)+"s":"Not reported"],[num(x.last_saved_epoch)?"Last saved epoch":"Last observed saved epoch",num(savedEpoch)?int(savedEpoch):"Not reported"],[num(x.last_evaluated_epoch)?"Last scored epoch":"Last verified report epoch",num(scoredEpoch)?int(scoredEpoch):"Awaiting evaluation"]]:[];
 $("liveStats").innerHTML=fields.map(([k,v])=>'<div><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join("");
 $("liveUpdated").textContent=age===null?"No heartbeat yet · checks every 5 seconds":'Last heartbeat '+Math.max(0,Math.floor(age))+'s ago · actual trainer measurements, not validation results';
}
async function pollLive(){
 if(!alive()||liveBusy||document.hidden)return;liveBusy=true;
 try{const r=await fetch("/api/live",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
 const j=await r.json();if(!alive())return;if(j.connect)clearPrivateData();if(!r.ok||j.status!=="success")throw Error(j.message||"Live telemetry unavailable.");liveRecord=j.heartbeat;observeStepRate(liveRecord);liveError=null;if(selectDefaultModel())render();
 }catch(e){if(alive())liveError=e.message||"No connection";}finally{liveBusy=false;if(alive())paintLive()}
}
pollLive();interval(pollLive,REFRESH_MS);interval(paintLive,1000);onVisible(()=>{if(!document.hidden)pollLive()});

 return {refresh(){if(alive()){refresh(true);pollLive()}},dispose(){
  disposed=true;for(const [id,clear] of timers)clear(id);for(const f of listeners)document.removeEventListener("visibilitychange",f);
  root.replaceChildren();host.classList.remove("criticalMode");onCritical(false);
 }};
}
return {mount};
})();
