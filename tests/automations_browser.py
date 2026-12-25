"""Offline UI coverage for rules, preview, CRM, scheduling and account storage."""
import os
from playwright.sync_api import sync_playwright
from crm_browser import page, capture, URL

def check(browser):
    p,errors=page(browser,1440)
    p.goto(URL+'#automations')
    p.wait_for_selector('#flowRoot')
    p.on('dialog',lambda dialog: dialog.accept())
    query=p.locator
    def click(text,scope='#flowRoot'):
        query(scope).get_by_role('button',name=text,exact=True).first.click()
    def save_form():
        query('#editorForm [type=submit]').click()
        p.wait_for_selector('#editDialog',state='hidden')
    def nav(name):
        query('#nav [data-page="'+name+'"]').click()
    def template(i):
        click('Templates')
        query('[data-flow=use][data-id="'+str(i)+'"]').click()
    def state(expr):
        return p.evaluate('() => '+expr)
    capture(p,'flow-templates')
    template(0)
    assert '0 matching' in p.inner_text('#wfLive')
    save_form()
    assert state('state.rules.length')==1
    nav('CRM')
    click('New contact','#crmRoot')
    p.fill('#crmName','Ada Brooks')
    p.fill('#crmCompany','Aster Labs')
    save_form()
    click('Deal','#crmRoot')
    p.fill('#crmName','Expansion')
    p.fill('#crmValue','8200')
    save_form()
    assert state('state.tasks.length')==0
    p.select_option('.cr-stage',label='Proposal')
    assert state('state.tasks.length')==1
    assert state("state.tasks[0].crmRef==='deal:'+state.crmDeals[0].id")
    assert state('state.tasks[0].due===dateOffset(2)')
    assert 'Follow up on Expansion' in p.inner_text('#crmRoot')
    nav('Automations')
    click('Preview')
    assert 'Already ran' in p.inner_text('#editorForm')
    save_form()
    click('Check now')
    assert state('state.tasks.length')==1
    query('[data-flow=toggle]').click()
    assert not state('state.rules[0].enabled')
    query('[data-flow=toggle]').click()
    save_form()
    assert state('state.rules[0].enabled') and state('state.tasks.length')==1
    template(2)
    p.select_option('#wfInterval',label='Daily')
    p.fill('#wfStart','00:00')
    p.fill('#wfPattern','Focus {date}')
    assert '1 action ready' in p.inner_text('#wfLive')
    p.uncheck('#wfEnabled')
    save_form()
    assert state('state.events.length')==0
    click('Preview')
    assert 'Focus ' in p.inner_text('#editorForm')
    save_form()
    assert state("state.events[0].title==='Focus '+isoDay()")
    assert not state("state.rules[0].enabled")
    click('New automation')
    p.fill('#ruleTitle','Check agenda')
    p.select_option('#ruleType',label='Events today')
    assert '1 matching' in p.inner_text('#wfLive')
    save_form()
    nav('Dashboard')
    assert 'Check agenda' in p.inner_text('.reminder')
    query('.reminder button').click()
    assert 'Focus' in p.inner_text('#editorForm')
    query('.wf-item [data-flow=event]').click()
    p.wait_for_selector('#eventTitle')
    click('Cancel','#editDialog')
    nav('Automations')
    click('Edit')
    p.fill('#ruleTitle','Today’s meetings')
    save_form()
    assert state('state.rules[0].title')=='Today’s meetings'
    template(1)
    save_form()
    p.evaluate("""()=>{
      state.mlRuns=[{id:'run01',name:'Trial A',status:'Evaluated',projectId:'',epoch:12}];
      return save();
    }""")
    assert state("state.tasks[0].title==='Review Trial A · epoch 12'")
    p.evaluate('flush()')
    p.reload()
    p.wait_for_selector('#flowRoot')
    assert state('state.automationRuns.length')==3
    assert state('state.tasks.length')==2 and state('state.events.length')==1
    capture(p,'flow-rules')
    p.select_option('#wfFilter',label='Paused')
    assert query('.wf-rule').count()==1
    p.fill('#wfSearch','nonsense')
    click('Reset filters')
    assert query('.wf-rule').count()==4
    click('Run history')
    assert query('.wf-entry').count()==3
    click('Open task')
    assert p.input_value('#taskName')=='Review Trial A · epoch 12'
    click('Cancel','#editDialog')
    p.fill('#wfSearch','Expansion')
    assert query('.wf-entry').count()==1
    for width in (1050,768,390,320):
        p.set_viewport_size({'width':width,'height':770})
        for tab in ['Rules','Run history','Templates']:
            click(tab)
            assert state('document.documentElement.scrollWidth <= innerWidth'), (tab,width)
            if width==390 and tab=='Rules':capture(p,'flow-mobile')
        query('[data-flow=use]').first.click()
        assert state('document.getElementById("editorForm").scrollWidth<=document.getElementById("editorForm").clientWidth+1')
        click('Cancel','#editDialog')
    p.evaluate('flush()')
    p.evaluate('exclusive(()=>replaceWorkspace(clone(state),true))')
    assert state('state.rules.filter(r=>r.action!=="Show reminder").every(r=>!r.enabled)')
    assert state('state.rules.some(r=>r.action==="Show reminder" && r.enabled)')
    assert state('state.automationRuns.length')==3
    assert not errors, errors
    p.context.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None)
        check(b)
        print('Automation browser workflows passed')
        b.close()

