"""Offline end-to-end check of Studio against a synthetic private monitor."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
from crm_browser import STUB

ROOT = Path(__file__).resolve().parents[1]
SITE = 'https://nietzscheproductions.github.io/Nietzsche-OS/'
BRIDGE = 'https://nietzsche-training-monitor.usa-groups-9315.chatgpt.site/native-bridge'
# Synthetic account and measurements. The test does not reach a cloud service.
FRAME = """<script>
const reply=data=>parent.postMessage(data,'https://nietzscheproductions.github.io');
window.epoch=8;window.failed=false;window.requests=[];window.slow=false;
addEventListener('message',e=>{
  const m=e.data;
  if(m.type==='nietzsche-monitor-hello'){
    reply({type:'nietzsche-monitor-ready',protocol:1});return;
  }
  if(m.type!=='nietzsche-monitor-request')return;
  requests.push(m);
  const revision=epoch.toString(16).repeat(64);
  const row=n=>({epoch:n,loss:n/10,accuracy:0.3125,perplexity:5.79,train_loss:0.33,privateText:'do not persist'});
  const data=m.path==='/api/snapshot'?
   (m.revision===revision?{unchanged:true,revision}:{revision,models:[
      {version:'0.9',rows:[row(1)]},
      {version:'0.11',latestWeight:epoch+1,weights:3,url:'https://drive.google.com/drive/folders/example',
       reportUrl:'https://drive.google.com.example.org/file/d/unsafe/view',rows:[row(7),row(epoch),row(epoch)],
       historyReports:[{end:6,key:'earlier'}]}
    ]}):m.path==='/api/history'?
    {version:'0.11',batches:[{end:6,key:'earlier',rows:[row(6),row(7)]}]}:
    {heartbeat:{version:'0.11',updated_at:new Date().toISOString(),epoch:epoch+2,status:'training',step:12,steps:20,train_loss:0.23}};
  const send=()=>reply({type:'nietzsche-monitor-result',id:m.id,status:failed?502:200,ok:!failed,
    data:failed?{status:'upstream_error'}:{status:'success',...data}});
  if(slow)setTimeout(send,800);else send();
});
</script>"""

def check(browser):
    context = browser.new_context(viewport={'width':1280, 'height':820})
    context.add_init_script(STUB)
    def respond(route):
        u=route.request.url
        if u==BRIDGE:
            return route.fulfill(content_type='text/html',body=FRAME)
        if u.startswith(SITE):
            f=ROOT/(urlsplit(u).path[len('/Nietzsche-OS/'):] or 'index.html')
            if f.is_file():return route.fulfill(path=f)
        route.abort()
    context.route('**/*',respond)
    p=context.new_page()
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(11000)
    p.goto(SITE+'#studio')
    p.wait_for_selector('#tmMetrics b')
    frame=p.frame(url=BRIDGE)
    assert p.locator('iframe').count()==1
    assert 'E9' in p.inner_text('#tmWeights')
    assert 'Epoch 10' in p.inner_text('#tmLive')
    assert p.locator('#tmMetrics b').all_text_contents()==['0.8','31.25%','5.79']
    assert p.locator('#tmEpoch option').count()==3
    assert p.is_hidden('#tmReport')
    p.click('#tmFolder')
    p.get_by_role('button',name='Cancel',exact=True).click()
    p.click('#tmOlder')
    p.wait_for_selector('#tmEpoch option[value="6"]',state='attached')
    assert p.locator('#tmEpoch option').count()==4
    p.click('#dock-compare')
    assert p.locator('#baseRun option').count()==4
    assert 'Deltas hidden' in p.inner_text('#diff')
    p.select_option('#baseRun','monitor:0.11:7')
    p.select_option('#testRun','monitor:0.11:8')
    # No manual refresh. The snapshot changes while the comparison stays pinned.
    frame.evaluate('window.epoch=9')
    p.wait_for_function("document.querySelector('#tmWeights').textContent.includes('E10')")
    assert p.locator('#tmMetrics b').first.inner_text()=='0.9'
    assert p.input_value('#baseRun')=='monitor:0.11:7'
    assert p.input_value('#testRun')=='monitor:0.11:8'
    assert frame.evaluate("requests.some(m=>m.revision==='8'.repeat(64))")
    p.click('#lab-compare [aria-label="Close"]')
    assert p.evaluate("(state.mlRuns||[]).length===0 && !sessionStorage.getItem('row')")
    p.select_option('#tmEpoch','7')
    frame.evaluate('window.epoch=10')
    p.click('#tmRefresh')
    p.wait_for_function("document.querySelector('#tmWeights').textContent.includes('E11')")
    assert p.input_value('#tmEpoch')=='7'
    p.click('#tmReview')
    assert p.input_value('#runEpoch')=='7' and p.input_value('#runAcc')=='31.25'
    assert p.input_value('#runCheckpoint')==''
    p.click('#editorForm .secondary')
    p.select_option('#tmEpoch','')
    p.click('#tmReview')
    assert p.input_value('#runEpoch')=='10'
    p.click('#editorForm .primary')
    assert p.locator('.runItem').count()==1
    assert p.evaluate("state.mlRuns.length===1 && !JSON.stringify(state).includes('do not persist')")
    p.set_viewport_size({'width':390,'height':844})
    assert p.locator('#body-runs').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    frame.evaluate('window.failed=true')
    p.click('#tmRefresh')
    p.wait_for_function("document.querySelector('#tmState').textContent.includes('Offline')")
    assert 'E11' in p.inner_text('#tmWeights')
    frame.evaluate("reply({type:'openai-sites-login-required'})")
    p.wait_for_selector('#tmSign')
    assert p.is_hidden('#tmData') and not p.inner_text('#tmWeights')
    assert p.locator('iframe').count()==0
    p.click('#tmRefresh')
    p.wait_for_selector('#tmMetrics b')
    p.click('#lab-runs [aria-label="Minimize"]')
    assert p.locator('iframe').count()==0
    p.click('#dock-runs')
    p.wait_for_selector('#tmMetrics b')
    p.evaluate("show('Training Monitor')")
    p.wait_for_selector('.native-monitor-view')
    assert p.locator('iframe').count()==1 and not p.locator('#studioLive').count()
    p.evaluate("show('Studio')")
    p.wait_for_selector('#tmMetrics b')
    p.frame(url=BRIDGE).evaluate('window.slow=true')
    p.click('#tmRefresh')
    p.evaluate('clearWorkspace()')
    p.wait_for_timeout(900)
    assert not p.locator('iframe, #studioLive, #tmMetrics, #baseRun').count()
    assert not errors, errors
    context.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        for name,key in [('chromium','CHROMIUM_PATH'),('webkit','WEBKIT_PATH')]:
            if name=='webkit' and not os.getenv(key):continue
            browser=getattr(pw,name).launch(executable_path=os.getenv(key))
            try:
                check(browser)
                print(name,'Studio monitor checks passed')
            finally:
                browser.close()
