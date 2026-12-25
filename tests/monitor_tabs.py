"""Integration test with a local intercepted private monitor; no credentials or real telemetry."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://nietzscheproductions.github.io/Nietzsche-OS/browser/'
MONITOR = 'https://nietzsche-training-monitor.usa-groups-9315.chatgpt.site/'
LOOKALIKE = 'https://other-monitor.test/'

def check(browser):
    context = browser.new_context(viewport={'width': 1100, 'height': 800})
    requests = []
    def respond(route):
        url = route.request.url
        if url.startswith(BASE):
            path = urlsplit(url).path.split('/browser/')[1] or 'index.html'
            route.fulfill(path=ROOT / 'browser' / path)
        elif url == MONITOR:
            requests.append(url)
            route.fulfill(content_type='text/html', body='<h1>Private monitor fixture</h1><output></output><script>fetch("/api/snapshot",{method:"POST"}).then(r=>r.json()).then(j=>document.querySelector("output").append(j.label))</script>')
        elif url == MONITOR+'api/snapshot':
            requests.append(url)
            assert route.request.headers.get('origin') == MONITOR.rstrip('/')
            route.fulfill(content_type='application/json', body='{"label":"Fixture telemetry received"}')
        else:
            requests.append(url)
            route.fulfill(content_type='text/html', body='<h1>Other site</h1>')
    context.route('**/*', respond)
    p = context.new_page()
    p.set_default_timeout(6000)
    p.goto(BASE+'?studio=1&tool=monitor')
    dialog=p.locator('.siteChoice')
    frame=p.frame_locator('.webSurface:visible').frame_locator('iframe')
    frame.get_by_text('Fixture telemetry received',exact=True).wait_for()
    assert dialog.count()==0
    assert len(context.pages)==1
    site=p.locator('.webSurface:visible').content_frame.locator('iframe')
    assert 'allow-same-origin' in site.get_attribute('sandbox')
    assert 'allow-popups' not in site.get_attribute('sandbox')
    assert 'allow-top-navigation' not in site.get_attribute('sandbox')
    assert p.locator('[role=tab]').inner_text()=='Training Monitor'
    assert p.locator('.outLink').get_attribute('href')==MONITOR
    p.get_by_text('Page not showing?',exact=True).click()
    assert 'sign in' in p.locator('.viewCard').inner_text()
    assert p.locator('.outLink').get_attribute('rel')=='noopener noreferrer'
    p.get_by_text('Reload inside Nietzsche',exact=True).click()
    frame.get_by_text('Fixture telemetry received',exact=True).wait_for()
    p.click('#newTab')
    p.fill('#address',LOOKALIKE)
    p.press('#address','Enter')
    dialog.get_by_text('Open once',exact=True).click()
    assert 'allow-same-origin' not in p.locator('.webSurface:visible').content_frame.locator('iframe').get_attribute('sandbox')
    assert len(context.pages)==1
    context.close()

if __name__=='__main__':
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None)
        try:
            check(browser)
            print('Training Monitor tab test passed')
        finally:
            browser.close()
