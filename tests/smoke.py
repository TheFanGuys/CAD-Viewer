"""CAD viewer at phone size. Serve the repo folder, then:  python tests/smoke.py [url] [folder for pictures]"""
import os,sys
from playwright.sync_api import sync_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8771/'
OUT=sys.argv[2] if len(sys.argv)>2 else ''
HERE=os.path.dirname(os.path.abspath(__file__));bad=[]
def ok(name,v,info=''):
    print(('PASS ' if v else 'FAIL ')+name,info if not v else '');v or bad.append(name)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True,accept_downloads=True);pg=c.new_page();pg.set_default_timeout(30000);errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('requestfailed',lambda r:errs.append('failed '+r.url) );pg.on('response',lambda r:errs.append(f'{r.status} {r.url}') if r.status>=400 else None)
    shot=lambda n,**k:OUT and pg.screenshot(path=f'{OUT}/{n}.png',**k)
    pg.goto(URL);pg.wait_for_function("window.cadTest&&document.querySelector('#fname').textContent.startsWith('Sample')");pg.wait_for_timeout(600);shot('cad')
    pg.click('#tab-cut');pg.click('[data-a=x]');pg.wait_for_timeout(500);shot('cad-cut')
    def tap(x,y,z):
        pg.evaluate("([x,y,z])=>{const s=cadTest.state(),v=s.parts[0].mesh.position.clone().set(x,y,z).project(s.cam),e=document.getElementById('stage');return cadTest.tap((v.x+1)*e.clientWidth/2,(1-v.y)*e.clientHeight/2)}",[x,y,z]);pg.wait_for_timeout(200);return pg.inner_text('#mbig')
    for f in('plate-and-pin.step','plate.stl'):
        pg.set_input_files('#file',os.path.join(HERE,f));pg.wait_for_function("n=>document.querySelector('#fname').textContent===n&&document.querySelector('#msg').hidden",arg=f);pg.click('#tab-measure')
        v=pg.wait_for_timeout(300) or tap(-32.3,17.3,4);ok(f+' hole',v.startswith('⌀ 6.50 mm'),v);v=tap(27.7,17.3,4);ok(f+' center to center',v.startswith('60.00 mm'),v)
        if 'step' in f:shot('cad-measure')
    pg.click('#tab-info');ok('size','80.00 mm' in pg.inner_text('#facts') and 'no gaps' in pg.inner_text('#facts'),pg.inner_text('#facts'));shot('cad-info')
    with pg.expect_download() as d:pg.click('#stl')
    ok('saves an STL',os.path.getsize(d.value.path())==84+50*3064)
    # offline, after the saved copy is ready
    pg.goto(URL);pg.evaluate('navigator.serviceWorker.ready.then(()=>1)');pg.wait_for_timeout(1500);pg.reload();pg.wait_for_timeout(1500)
    step=lambda:(pg.set_input_files('#file',os.path.join(HERE,'plate-and-pin.step')),pg.wait_for_function("document.querySelector('#fname').textContent==='plate-and-pin.step'&&document.querySelector('#msg').hidden"))
    step();pg.wait_for_timeout(1500);c.set_offline(True);n=len(errs);pg.goto(URL);pg.wait_for_function("window.cadTest");step();ok('opens a STEP file offline',True);del errs[n:]
    ok('no page errors',not errs,errs);print('\n%d failed'%len(bad));sys.exit(bool(bad))
