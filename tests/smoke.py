import argparse, json, os, urllib.request, urllib.error
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
parser=argparse.ArgumentParser()
parser.add_argument('url',nargs='?',default='http://127.0.0.1:4178')
parser.add_argument('--capture',action='store_true')
args=parser.parse_args()
if args.url.startswith('http://127.0.0.1:'):
    for path in ('/.git/config','/package.json','/README.md'):
        try:
            urllib.request.urlopen(args.url+path)
            raise AssertionError('Unexpectedly served private or irrelevant repository file: '+path)
        except urllib.error.HTTPError as e:
            assert e.code == 404,e.code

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
    assert page.evaluate("() => { document.querySelector('#solve').click(); const b=document.querySelector('#cancel'); if(b.hidden)return false; b.click();return document.querySelector('#export').disabled; }")
    expect(page.locator('#dirty')).to_contain_text('Search cancelled')
    page.locator('#solve').click()
    expect(page.locator('#export')).to_be_enabled()
    if args.capture: page.screenshot(path='docs/campus.png',full_page=True)
    page.get_by_role('spinbutton',name='North 101 capacity').fill('1000')
    expect(page.locator('#export')).to_be_disabled()
    expect(page.locator('#export-csv')).to_be_disabled()
    page.locator('#solve').click()
    expect(page.locator('#dirty')).to_contain_text('Invalid constraints')
    expect(page.locator('#status')).to_contain_text('Previous result')
    page.locator('#scenario').select_option('trap')
    expect(page.locator('#export')).to_be_enabled()
    expect(page.locator('#status')).to_contain_text('3/3 placed')
    with page.expect_download() as csv_download: page.locator('#export-csv').click()
    assert csv_download.value.suggested_filename=='timeweave-exact-schedule.csv'
    csv_text=Path(csv_download.value.path()).read_text()
    assert len(csv_text.splitlines())==4 and 'exact,optimal' in csv_text

    expect(page.locator('#status')).to_contain_text('1 preference miss')
    page.locator('#greedy-tab').click()
    expect(page.locator('#status')).to_contain_text('2/3 placed')
    expect(page.locator('#export-csv')).to_be_disabled()
    expect(page.locator('#comparison')).to_contain_text('Unplaced: Networks')
    page.locator('#inspection select').focus()
    page.locator('#inspection select').select_option('CN')
    expect(page.locator('#inspection select')).to_be_focused()
    expect(page.locator('#inspection')).to_contain_text('Cohort overlap')
    if args.capture: page.screenshot(path='docs/greedy-trap.png',full_page=True)
    page.locator('#exact-tab').click()
    page.locator('#closed').select_option('18')
    page.locator('#closed').select_option('19')
    expect(page.locator('#closure-summary')).to_contain_text('Friday 13:00; Friday 15:00')
    page.locator('#closed').select_option('0')
    expect(page.locator('#closure-summary')).to_contain_text('Monday 09:00; Friday 13:00; Friday 15:00')
    expect(page.locator('#status')).to_contain_text('Previous result (draft not applied)')
    expect(page.locator('#export')).to_be_disabled()
    page.locator('#solve').click()
    expect(page.locator('#status')).to_contain_text('Proven infeasible')
    page.locator('#closed').select_option('0')
    page.locator('#solve').click()
    expect(page.locator('#status')).to_contain_text('Optimal schedule')
    with page.expect_download() as closure_export: page.locator('#export').click()
    assert json.loads(Path(closure_export.value.path()).read_text())['problem']['blocked']==[18,19]
    page.locator('#closed').select_option('clear')
    expect(page.locator('#closure-summary')).to_have_text('No closed slots.')
    page.locator('#reset').click()
    page.locator('#budget').select_option('1')
    page.locator('#solve').click()
    expect(page.locator('#export')).to_be_enabled()
    expect(page.locator('#status')).to_contain_text('Budget reached')
    page.locator('#budget').select_option('50000')
    page.locator('#scenario').select_option('campus')
    page.locator('#course').select_option('AL')
    page.locator('#lock').select_option('19')
    page.locator('#solve').click()
    expect(page.locator('#export')).to_be_enabled()
    expect(page.get_by_role('button',name='Algorithms Friday 15:00')).to_be_visible()
    with page.expect_download() as info: page.locator('#export').click()
    data=json.loads(Path(info.value.path()).read_text())
    assert data['schemaVersion']==1 and data['exactNodeBudget']==50000
    assert data['results']['exact']['status']=='optimal'
    assert data['results']['exact']['penalty']>=1
    page.locator('#import-file').set_input_files({'name':'saved.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
    expect(page.locator('#import-status')).to_contain_text('Imported and recomputed')
    expect(page.locator('#scenario')).to_have_value('custom')
    expect(page.get_by_role('button',name='Algorithms Friday 15:00')).to_be_visible()
    page.locator('#import-file').set_input_files({'name':'broken.json','mimeType':'application/json','buffer':b'{}'})
    expect(page.locator('#import-status')).to_contain_text('Expected a problem')
    expect(page.get_by_role('button',name='Algorithms Friday 15:00')).to_be_visible()
    page.evaluate("() => { window.originalFileText=File.prototype.text; File.prototype.text=function(){return new Promise(resolve=>window.finishImport=()=>window.originalFileText.call(this).then(resolve));}; }")
    page.locator('#import-file').set_input_files({'name':'saved.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
    expect(page.locator('#import-status')).to_contain_text('Reading problem')
    page.get_by_role('spinbutton',name='North 101 capacity').fill('40')
    expect(page.locator('#import-status')).to_contain_text('Import cancelled')
    page.evaluate("async () => { await window.finishImport(); File.prototype.text=window.originalFileText; }")
    expect(page.get_by_role('spinbutton',name='North 101 capacity')).to_have_value('40')
    expect(page.locator('#export')).to_be_disabled()
    page.locator('#solve').click()
    expect(page.locator('#export')).to_be_enabled()
    mobile=browser.new_page(viewport={'width':390,'height':844},is_mobile=True)
    mobile.goto(args.url)
    expect(mobile.locator('#status')).to_contain_text('Optimal schedule')
    assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
    # From the initial mobile screen, pin a complete result, rerun a closure, and
    # verify every visible difference against independent before/after JSON snapshots.
    def snapshot(page):
        with page.expect_download() as out: page.locator('#export').click()
        return json.loads(Path(out.value.path()).read_text())
    old=snapshot(mobile); slots={a['course']:(a['slot'],a['room']) for a in old['results']['exact']['assignments']}
    mobile.get_by_role('button',name='Pin current schedule').click()
    expect(mobile.locator('#impact-summary')).to_contain_text('0 moved · 9 unchanged')
    mobile.locator('#closed').select_option(str(next(iter(slots.values()))[0]))
    expect(mobile.locator('#impact-download')).to_be_disabled()
    expect(mobile.locator('#impact-changes li')).to_have_count(0)
    mobile.locator('#solve').click()
    expect(mobile.locator('#export')).to_be_enabled()
    new=snapshot(mobile); updated={a['course']:(a['slot'],a['room']) for a in new['results']['exact']['assignments']}
    changed={i for i in slots if slots[i]!=updated[i]}
    assert changed
    expect(mobile.locator('#impact-changes li')).to_have_count(len(changed))
    with mobile.expect_download() as out: mobile.get_by_role('button',name='Download change list').click()
    txt=Path(out.value.path()).read_text()
    assert out.value.suggested_filename=='timeweave-changes.txt'
    def place(assignment, problem):
        slot,room=assignment
        day=['Monday','Tuesday','Wednesday','Thursday','Friday'][slot//4]
        time=['09:00','11:00','13:00','15:00'][slot%4]
        return f"{day} {time} · {next(r['label'] for r in problem['rooms'] if r['id']==room)} [{room}]"
    for course in old['problem']['courses']:
        i=course['id']; label=f"{course['title']} [{i}]"
        assert (label in txt)==(i in changed)
        if i in changed:
            assert f'{place(slots[i],old["problem"])} → {place(updated[i],new["problem"])}' in txt
    mobile.locator('#budget').select_option('1')
    mobile.locator('#solve').click()
    expect(mobile.locator('#impact-summary')).to_contain_text('displayed result is incomplete')
    expect(mobile.locator('#impact-download')).to_be_disabled()
    mobile.locator('#greedy-tab').click()
    expect(mobile.locator('#impact-summary')).to_contain_text('→ Greedy')
    expect(mobile.locator('#impact-download')).to_be_enabled()
    mobile.locator('#scenario').select_option('impossible')
    expect(mobile.locator('#unpin')).to_be_disabled()
    expect(mobile.locator('#impact-download')).to_be_disabled()
    assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
    mobile.locator('#budget').select_option('50000')
    mobile.locator('#scenario').select_option('campus')
    expect(mobile.locator('#export')).to_be_enabled()
    if args.capture: mobile.screenshot(path='docs/mobile.png',full_page=True)
    assert not errors,errors
    assert not external,external
    print('PASS: desktop/mobile, optimal/greedy trap/infeasible/budget, inspector, constraint edit, JSON export, no external requests or page errors.')
    browser.close()
