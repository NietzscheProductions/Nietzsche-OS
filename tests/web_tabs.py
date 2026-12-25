"""Optional Playwright regression test. All requests are intercepted locally."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://nietzscheproductions.github.io/Nietzsche-OS/browser/'


def check(browser):
    context = browser.new_context(viewport={'width': 1080, 'height': 770})
    requests, errors = [], []

    def respond(route):
        req = route.request
        if req.url.startswith(BASE):
            path = urlsplit(req.url).path.split('/browser/')[1] or 'index.html'
            route.fulfill(path=ROOT / 'browser' / path)
            return
        requests.append(req.url)
        if req.url.startswith('https://api.github.com/'):
            route.fulfill(content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                          body=json.dumps({'items': [{'full_name': 'study/model', 'description': '<i>text</i>', 'stargazers_count': 4}]}))
        elif req.url.startswith('https://huggingface.co/api/'):
            route.fulfill(content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                          body=json.dumps([{'id': 'studio/model', 'pipeline_tag': 'text-generation', 'downloads': 3}]))
        elif req.url == 'https://redirect.test/':
            if browser.browser_type.name == 'webkit':
                # WebKit's Playwright handler cannot synthesize a 302.
                route.fulfill(content_type='text/html', body='<meta http-equiv="refresh" content="0;url=https://other.test/redirected">')
            else:
                route.fulfill(status=302, headers={'location': 'https://other.test/redirected'})
        else:
            assert 'referer' not in req.headers
            route.fulfill(content_type='text/html', body="""<input id="draft">
              <a id="other" href="https://other.test/hidden">Other</a>
              <a href="https://new.test/" target="_blank" id="pop">Popup</a>
              <a href="https://new.test/" target="_top" id="top">Top</a>""")

    context.route('**/*', respond)
    p = context.new_page()
    p.set_default_timeout(6000)
    p.on('pageerror', lambda err: errors.append(str(err)))
    p.goto(BASE)
    p.wait_for_selector('#newTab')

    def enter(q):
        p.fill('#address', q)
        p.press('#address', 'Enter')

    def choice(name):
        p.locator('.siteChoice').get_by_text(name, exact=True).click()

    frame = p.frame_locator('.webSurface:visible').frame_locator('iframe')
    draft = frame.locator('#draft')
    assert p.locator('.tab').count() == 1
    for raw in ('file:///tmp/a', 'data:text/html,abc', 'javascript:alert(1)', 'https://a:b@example.org'):
        enter(raw)
        assert not p.locator('dialog.siteChoice').count()
    enter('first.test')
    assert p.inner_text('.siteChoice p') == 'https://first.test' and not requests
    choice('Cancel')
    assert not requests and not p.locator('.webSurface').count()
    enter('first.test')
    choice('Open once')
    draft.fill('retained')
    assert requests == ['https://first.test/']
    assert 'allow-same-origin' not in p.locator('.webSurface').content_frame.locator('iframe').get_attribute('sandbox')
    enter('second.test')
    choice('Cancel')
    assert draft.input_value() == 'retained'
    p.click('#newTab')
    enter('second.test')
    choice('Always allow')
    draft.fill('also retained')
    p.locator('[role=tab]').first.click()
    assert draft.input_value() == 'retained'
    p.locator('[role=tab]').last.click()
    assert draft.input_value() == 'also retained'
    p.click('#star')
    p.fill('#name', 'Saved link')
    p.click('#save')
    p.click('#library')
    p.click('#list a')
    draft.wait_for()
    assert p.locator('.tab').count() == 4
    p.click('.chosen .close')
    p.click('.chosen .close')
    enter('second.test/b')
    draft.wait_for()
    p.click('#back')
    assert p.input_value('#address') == 'https://second.test/'
    p.click('#forward')
    assert p.input_value('#address') == 'https://second.test/b'
    p.click('#reload')
    draft.wait_for()
    p.click('#newTab')
    p.click('#sites')
    choice('Forget')
    choice('Done')
    enter('second.test')
    choice('Cancel')
    for host in ('github.com', 'huggingface.co'):
        p.click('[data-link="https://' + host + '/"]')
        choice('Open once')
        assert p.locator('.webPanel:visible .outLink').get_attribute('href') == 'https://' + host + '/'
        assert 'https://' + host + '/' not in requests
        p.fill('.webPanel:visible .catalog input', 'test item')
        p.press('.webPanel:visible .catalog input', 'Enter')
        choice('Open once')
        p.wait_for_selector('.webPanel:visible .matches article')
        assert not p.locator('.matches article i').count()
        p.click('#newTab')
    p.select_option('#engine', 'wiki')
    p.fill('#query', 'test item')
    p.press('#query', 'Enter')
    choice('Open once')
    draft.wait_for()
    assert requests[-1] == 'https://en.wikipedia.org/w/index.php?search=test%20item'
    frame.locator('#pop').click()
    frame.locator('#top').click()
    assert len(context.pages) == 1 and p.url == BASE
    frame.locator('#other').click()
    p.wait_for_selector('.webPanel:visible .viewCard')
    assert not any('other.test' in url or 'new.test' in url for url in requests)
    enter('redirect.test')
    choice('Open once')
    p.wait_for_selector('.webPanel:visible .viewCard')
    assert not any('other.test' in url for url in requests)
    p.click('#newTab')
    enter('first.test')
    choice('Cancel')
    for width in (660, 390, 320):
        p.set_viewport_size({'width': width, 'height': 650})
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth && document.getElementById("page").scrollWidth<=innerWidth')
    p.reload()
    p.wait_for_selector('.tile:has-text("Saved link")')
    assert p.input_value('#engine') == 'wiki'
    assert p.locator('.tab').count() == 1
    p.click('.chosen .close')
    assert p.locator('.tab').count() == 1
    p.click('[data-link="https://www.kaggle.com/"]')
    choice('Open once')
    assert len(context.pages) == 1
    with context.expect_page() as opened:
        p.locator('.outLink').click()
    outside = opened.value
    outside.wait_for_load_state()
    assert outside.url == 'https://www.kaggle.com/'
    assert outside.evaluate('window.opener===null')
    outside.close()
    # WebKit reports the deliberate _top denial as a page error.
    for message in errors:
        assert browser.browser_type.name == 'webkit' and 'navigation of the top-level window is sandboxed' in message, message
    assert len(context.pages) == 1
    context.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        for name in ('chromium', 'webkit'):
            options = {}
            if os.getenv(name.upper() + '_PATH'):
                options['executable_path'] = os.environ[name.upper() + '_PATH']
            browser = getattr(playwright, name).launch(**options)
            try:
                check(browser)
                print(name, 'tab tests passed', flush=True)
            finally:
                browser.close()
