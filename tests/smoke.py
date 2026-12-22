import argparse, json, os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
parser=argparse.ArgumentParser()
parser.add_argument('url',nargs='?',default='http://127.0.0.1:4178')
parser.add_argument('--capture',action='store_true')
args=parser.parse_args()
with sync_playwright() as p:
    kwargs={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_EXECUTABLE'): kwargs['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
    elif os.getenv('PLAYWRIGHT_CHANNEL'): kwargs['channel']=os.environ['PLAYWRIGHT_CHANNEL']
    browser=p.chromium.launch(**kwargs)
    page=browser.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
    errors=[]; external=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r: external.append(r.url) if not r.url.startswith(args.url) else None)
    page.goto(args.url)
    expect(page.locator('#status')).to_contain_text('Optimal schedule')
    expect(page.locator('.block')).to_have_count(9)
    if args.capture: page.screenshot(path='docs/campus.png',full_page=True)
    page.locator('#scenario').select_option('trap')
    expect(page.locator('#status')).to_contain_text('3/3 placed')
    expect(page.locator('#status')).to_contain_text('1 preference miss')
    page.locator('#greedy-tab').click()
    expect(page.locator('#status')).to_contain_text('2/3 placed')
    expect(page.locator('#comparison')).to_contain_text('Unplaced: Networks')
    page.locator('#inspection select').select_option('CN')
    expect(page.locator('#inspection')).to_contain_text('Cohort overlap')
    if args.capture: page.screenshot(path='docs/greedy-trap.png',full_page=True)
    page.locator('#exact-tab').click()
    page.locator('#closed').select_option('0')
    page.locator('#solve').click()
    expect(page.locator('#status')).to_contain_text('Proven infeasible')
    page.locator('#reset').click()
    page.locator('#budget').select_option('1')
    page.locator('#solve').click()
    expect(page.locator('#status')).to_contain_text('Budget reached')
    page.locator('#budget').select_option('50000')
    page.locator('#scenario').select_option('campus')
    page.locator('#course').select_option('AL')
    page.locator('#lock').select_option('19')
    page.locator('#solve').click()
    expect(page.get_by_role('button',name='Algorithms Friday 15:00')).to_be_visible()
    with page.expect_download() as info: page.locator('#export').click()
    data=json.loads(Path(info.value.path()).read_text())
    assert data['results']['exact']['status']=='optimal'
    assert data['results']['exact']['penalty']>=1
    page.locator('#import-file').set_input_files({'name':'saved.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
    expect(page.locator('#import-status')).to_contain_text('Imported and recomputed')
    expect(page.locator('#scenario')).to_have_value('custom')
    expect(page.get_by_role('button',name='Algorithms Friday 15:00')).to_be_visible()
    page.locator('#import-file').set_input_files({'name':'broken.json','mimeType':'application/json','buffer':b'{}'})
    expect(page.locator('#import-status')).to_contain_text('Expected a problem')
    expect(page.get_by_role('button',name='Algorithms Friday 15:00')).to_be_visible()
    mobile=browser.new_page(viewport={'width':390,'height':844},is_mobile=True)
    mobile.goto(args.url)
    expect(mobile.locator('#status')).to_contain_text('Optimal schedule')
    assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if args.capture: mobile.screenshot(path='docs/mobile.png',full_page=True)
    assert not errors,errors
    assert not external,external
    print('PASS: desktop/mobile, optimal/greedy trap/infeasible/budget, inspector, constraint edit, JSON export, no external requests or page errors.')
    browser.close()
