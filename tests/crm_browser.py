"""Offline CRM acceptance tests. Run with Python Playwright and Chromium."""
from pathlib import Path
from urllib.parse import urlsplit
import os

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = 'https://workspace.test/'
STUB = """
(() => {
  const user=()=>({$id:'owner',name:'Demo',email:'demo@example.test',emailVerification:true,
    prefs:JSON.parse(sessionStorage.getItem('prefs')||'{}')});
  function write({data}){
    const row={...data,$id:'owner',$updatedAt:data.updatedAt,$permissions:['read:user:owner','update:user:owner']};
    sessionStorage.setItem('row',JSON.stringify(row));return row;
  }
  window.Appwrite={
    Client:class{setEndpoint(){return this}setProject(){return this}},
    Account:class{
      async get(){return user()}
      async updatePrefs({prefs}){sessionStorage.setItem('prefs',JSON.stringify(prefs));return user()}
    },
    TablesDB:class{
      async getRow(){const r=sessionStorage.getItem('row');if(r)return JSON.parse(r);
        throw Object.assign(Error('Missing'),{code:404,type:'row_not_found'})}
      async updateRow(p){return write(p)}
      async createRow(p){return write(p)}
    },
    Role:{user:x=>'user:'+x},Permission:{read:x=>'read:'+x,update:x=>'update:'+x,delete:x=>'delete:'+x}
  };
})();
"""

def page(browser,width=1440):
    c=browser.new_context(viewport={'width':width,'height':940})
    c.add_init_script(STUB)
    def respond(route):
        if not route.request.url.startswith(URL):
            route.abort()
            return
        path = urlsplit(route.request.url).path[1:] or 'index.html'
        if path not in ('index.html','studio.js','studio.css','crm.js','crm.css','automations.js','automations.css','studio-training.js',
                        'monitor-native-dashboard.js','monitor-page.js','monitor-page.css','browser/policy.js','browser/policy.css'):
            route.abort()
            return
        route.fulfill(path=ROOT/path)
    c.route('**/*',respond)
    p=c.new_page()
    p.set_default_timeout(4000)
    errors=[]
    p.on('pageerror',lambda err: errors.append(str(err)))
    p.goto(URL+'#crm')
    p.wait_for_function('window.ready !== undefined')
    p.evaluate('window.ready')
    assert not errors, errors
    assert p.locator('#crmRoot').is_visible(),p.inner_text('body')
    return p,errors

def capture(p,name):
    if os.environ.get('CRM_SHOTS'):
        p.screenshot(path=os.path.join(os.environ['CRM_SHOTS'],name+'.png'),full_page=True)

def check(browser):
    p,errors=page(browser)
    state=lambda expr:p.evaluate('() => '+expr)
    def click(label,selector='#crmRoot'):
        p.locator(selector).get_by_role('button',name=label,exact=True).first.click()
    def submit(**fields):
        for name,val in fields.items():
            el=p.locator('#'+name)
            if el.evaluate("e=>e.tagName==='SELECT'"):
                el.select_option(label=val)
            else:
                el.fill(val)
        p.locator('#editorForm [type=submit]').click()
        assert not p.locator('#editDialog').is_visible(), p.inner_text('#formError') if p.locator('#formError').count() else ''
    def nav(name):
        p.locator('#nav [data-page="'+name+'"]').click()
    capture(p,'start')
    assert state("state.contacts.length") == 0
    click('New contact')
    submit(crmName='Avery Cole',crmEmail='avery@example.test',crmCompany='Cobalt Labs',crmJob='Founder',
           crmPhone='+1 555 0123',crmStatus='Prospect',crmNotes='Quoted <b>text</b>')
    assert p.locator('.cr-notes').inner_text()=='Quoted <b>text</b>'
    click('Edit')
    submit(crmTags='North, Spring',crmSource='Conference')
    click('Log activity')
    submit(crmKind='Call',crmDetails='Discussed pricing and scope.')
    click('Deal')
    submit(crmName='Annual service',crmValue='4500.50',crmStage='Proposal',crmProb='65',crmClose=state('dateOffset(8)'))
    assert state('state.crmDeals[0].probability')==65
    click('Follow-up')
    submit(taskName='Send quote',taskPriority='High')
    assert state("state.tasks[0].crmRef==='deal:'+state.crmDeals[0].id")
    click('Avery Cole','.cr-detail dl')
    assert 'Send quote' in p.inner_text('#crmRoot')
    capture(p,'contact')
    click('Cobalt Labs','.cr-detail dl')
    assert 'Discussed pricing' in p.inner_text('#crmRoot')
    click('Edit')
    submit(crmName='Cobalt Group',crmIndustry='Software')
    assert state('state.contacts[0].company')=='Cobalt Group'
    nav('Calendar')
    assert p.locator('.cr-cal').count()==1
    p.locator('.cr-cal').click()
    submit(taskName='Email quote')
    assert state("currentPage")=='Calendar'
    nav('Tasks')
    assert p.locator('.cr-tasklink').count()==1
    click('Complete','#content')
    assert state('state.tasks[0].done')
    p.locator('.cr-tasklink').click()
    assert 'Completed · Email quote' in p.inner_text('#crmRoot')
    p.locator('.cr-tick').click()
    assert not state('state.tasks[0].done')
    nav('Calendar')
    assert p.locator('.cr-cal').count()==1
    p.evaluate('flush()')
    p.reload()
    p.wait_for_selector('#crmRoot')
    assert state('state.crmDeals[0].cents')==450050
    assert state('state.crmLog.some(a=>a.kind==="Call")')
    assert state('!JSON.stringify(localStorage).includes("Avery")')
    click('Pipeline')
    p.locator('.cr-lane article').drag_to(p.locator('[data-lane="Negotiation"]'))
    assert state('state.crmDeals[0].stage')=='Negotiation'
    p.locator('.cr-stage').select_option('Won')
    assert state('state.crmDeals[0].probability')==100
    assert state('state.crmDeals[0].closedOn')==state('isoDay()')
    p.locator('[data-cr="metric"][data-key="won"]').click()
    assert 'Annual service' in p.inner_text('#crmResults')
    p.locator('.cr-stage').select_option('Discovery')
    assert state('state.crmDeals[0].closedOn')==''
    click('Contacts')
    click('Import CSV')
    p.locator('#crmFile').set_input_files({'name':'clients.csv','mimeType':'text/csv',
        'buffer':b'Name,Company,Email,Status,Phone,Notes\nAvery,Cobalt,AVERY@example.test,Client,,\n"Miller, Jamie",Aspen,j@example.test,Client,123,"One, two"\nAlex Ross,aspen,alex@example.test,Lead,,\nBad,,bad address,,,\n'})
    p.wait_for_selector("#crmPreview b")
    assert '2 to add' in p.inner_text('#crmPreview') and state('state.contacts.length')==1
    submit()
    assert state('state.contacts.length')==3 and state('state.crmCompanies.length')==2
    p.fill('#crmQuery','Jamie')
    assert p.locator('tbody tr').count()==1
    with p.expect_download() as result:
        click('Export CSV')
    raw=Path(result.value.path()).read_text()
    assert 'Miller, Jamie' in raw and 'Avery' not in raw
    p.fill('#crmQuery','')
    p.select_option('#crmFilter',label='Client')
    assert p.locator('tbody tr').count()==1
    p.select_option('#crmFilter',label='All statuses')
    capture(p,'contacts')
    p.keyboard.press('Control+k')
    p.fill('#searchInput','Avery')
    p.locator('.palrow[data-cmd=crm]').first.click()
    assert 'Annual service' in p.inner_text('#crmRoot')
    click('Contacts','#crmRoot')
    click('Follow-ups')
    p.select_option('#crmFilter',label='Today')
    assert 'Email quote' in p.inner_text('#crmResults')
    p.locator('.cr-tick').click()
    click('Activity')
    assert 'Completed · Email quote' in p.inner_text('#crmRoot')
    click('Pipeline')
    for stage,deal,value in [('Qualified','Spring order','12000'),('Proposal','Product design','8400'),('Negotiation','Support plan','2950')]:
        click('Add deal in '+stage)
        p.locator('#crmLink').select_option(index=2)
        submit(crmName=deal,crmValue=value,crmClose=state('dateOffset(10)'))
        click('Pipeline')
    assert p.locator('.cr-lane article').count()==4
    capture(p,'pipeline')
    for width in (1024,768,390,320):
        p.set_viewport_size({'width':width,'height':800})
        for tab in ('Contacts','Pipeline','Companies','Activity','Follow-ups'):
            click(tab)
            assert state('document.documentElement.scrollWidth <= innerWidth'), (width,tab)
            if width==390 and tab=='Contacts':capture(p,'mobile')
    assert not errors,errors
    p.context.close()


def first_deal(browser):
    p,errors=page(browser,390)
    p.locator('.cr-top [data-key=deal]').click()
    p.select_option('#crmFirst',label='Company')
    submit=p.locator('#editorForm [type=submit]')
    submit.click()
    p.fill('#crmName','Westwind')
    submit.click()
    p.wait_for_selector('#crmValue')
    assert p.locator('#crmLink :checked').inner_text()=='Westwind'
    p.fill('#crmName','Renewal')
    p.fill('#crmValue','-1.22')
    submit.click()
    assert p.inner_text('#formError') and p.evaluate('state.crmDeals.length')==0
    p.fill('#crmValue','3500')
    p.select_option('#crmStage',label='Lost')
    p.fill('#crmOutcome','Timing')
    submit.click()
    assert p.evaluate('state.crmDeals[0].probability')==0
    assert 'Timing' in p.inner_text('#crmRoot')
    assert p.locator('.cr-back').inner_text()=='Westwind'
    p.locator('.cr-back').click()
    assert 'Renewal' in p.inner_text('#crmRoot')
    p.locator('.cr-back').click()
    p.locator('.cr-nav [data-key=Pipeline]').click()
    p.locator('.cr-switch [data-key=List]').click()
    assert p.locator('.cr-tablewrap .cr-stage').input_value()=='Lost'
    p.locator('.cr-tablewrap .cr-stage').select_option('Proposal')
    p.locator('.cr-switch [data-key=Board]').click()
    p.locator('.cr-next-step button').click()
    p.fill('#taskName','Revisit offer')
    p.fill('#taskDue',p.evaluate('dateOffset(-1)'))
    submit.click()
    p.locator('[data-key=due]').click()
    assert 'Revisit offer' in p.inner_text('#crmResults')
    assert p.locator('#crmResults .cr-overdue').count()==1
    assert not errors,errors
    p.context.close()

if __name__=='__main__':
    with sync_playwright() as playwright:
        b=playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        first_deal(b)
        check(b)
        print('CRM workflows passed')
        b.close()

