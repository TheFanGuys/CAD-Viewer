"""CAD viewer at phone size. Serve the repo folder, then:  python tests/smoke.py [url] [folder for pictures]"""
import os,struct,sys
from playwright.sync_api import sync_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8771/'
OUT=sys.argv[2] if len(sys.argv)>2 else ''
HERE=os.path.dirname(os.path.abspath(__file__));bad=[]
def ok(name,v,info=''):
    print(('PASS ' if v else 'FAIL ')+name,info if not v else '');v or bad.append(name)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True,accept_downloads=True);pg=c.new_page();pg.add_init_script("const mm=matchMedia.bind(window);window.matchMedia=q=>/coarse/.test(q)?{matches:false}:mm(q)");pg.set_default_timeout(30000);errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('requestfailed',lambda r:errs.append('failed '+r.url) );pg.on('response',lambda r:errs.append(f'{r.status} {r.url}') if r.status>=400 else None)
    shot=lambda n,**k:OUT and pg.screenshot(path=f'{OUT}/{n}.png',**k)
    pg.goto(URL);pg.wait_for_function("window.cadTest&&document.querySelector('#fname').textContent.startsWith('Sample')");pg.wait_for_timeout(600);shot('cad')
    pg.click('#tab-look');pg.click('[data-a=x]');pg.wait_for_timeout(500);shot('cad-cut')
    def tap(x,y,z):
        pg.evaluate("([x,y,z])=>{const s=cadTest.state(),v=s.parts[0].mesh.position.clone().set(x,y,z).project(s.cam),e=document.getElementById('stage');return cadTest.tap((v.x+1)*e.clientWidth/2,(1-v.y)*e.clientHeight/2)}",[x,y,z]);pg.wait_for_timeout(200);return pg.inner_text('#mbig')
    for f in('plate-and-pin.step','plate.stl'):
        pg.set_input_files('#file',os.path.join(HERE,f));pg.wait_for_function("n=>document.querySelector('#fname').textContent===n&&document.querySelector('#msg').hidden",arg=f);pg.click('#tab-measure')
        v=pg.wait_for_timeout(300) or tap(-32.3,17.3,4);ok(f+' hole',v.startswith('⌀ 6.50 mm'),v);v=tap(27.7,17.3,4);ok(f+' center to center',v.startswith('60.00 mm'),v)
        if 'step' in f:shot('cad-measure')
    # turning over is remembered, and does not mirror the part
    zs="(()=>{const p=cadTest.state().parts,b=p.at(-1).geo;return [p.length,p[0].name,[...b.attributes.position.array.slice(0,3)].map(v=>+v.toFixed(2))]})()"
    one=pg.evaluate(zs);pg.click('#over');two=pg.evaluate(zs);ok('turn over',two[2]==[-one[2][0],one[2][1],-one[2][2]] or all(abs(x-y)<.02 for x,y in zip(two[2],(-one[2][0],one[2][1],-one[2][2]))),(one,two))
    reopen=lambda:(pg.click('#demo') if pg.click('#tab-files') is None else 0,pg.set_input_files('#file',[]),pg.set_input_files('#file',os.path.join(HERE,'plate.stl')),pg.wait_for_function("document.querySelector('#fname').textContent==='plate.stl'&&document.querySelector('#msg').hidden"))
    reopen();ok('turn is remembered',pg.evaluate(zs)==two,(pg.evaluate(zs),two));pg.click('#over');reopen();ok('turning back is remembered',pg.evaluate(zs)==one)
    pg.click('#tab-parts');ok('size','80.00 mm' in pg.inner_text('#facts') and 'no gaps' in pg.inner_text('#facts'),pg.inner_text('#facts'));shot('cad-info')
    pg.click('#share')
    with pg.expect_download() as d:pg.click('#card button:has-text("STL")')
    ok('saves an STL',os.path.getsize(d.value.path())==84+50*3064)
    # separate files saved on the same spot are put together, can go back, and stay in recent work as a group
    def block(w,h):
        q=[(x*w/2,y*w/2,z*h) for z in(0,1) for x,y in((-1,-1),(1,-1),(1,1),(-1,1))];f=[(0,2,1),(0,3,2),(4,5,6),(4,6,7)]+[t for i in range(4) for t in((i,(i+1)%4,4+(i+1)%4),(i,4+(i+1)%4,4+i))]
        return struct.pack('<80xI',len(f))+b''.join(struct.pack('<12fH',0,0,0,*q[a],*q[b],*q[c],0) for a,b,c in f)
    low=lambda:pg.evaluate("cadTest.state().parts.map(p=>[p.name,+p.geo.boundingBox.min.z.toFixed(2)])");done=lambda:pg.wait_for_function("document.querySelector('#fname').textContent==='kit (2 files)'&&document.querySelector('#msg').hidden")
    pg.set_input_files('#file',[dict(name='kit-lid.stl',mimeType='model/stl',buffer=block(40,3)),dict(name='kit-body.stl',mimeType='model/stl',buffer=block(40,20))]);done()
    ok('puts files together',low()==[['kit-lid',20],['kit-body',0]],low());pg.click('#tab-parts');pg.click('#asm');pg.wait_for_timeout(500);ok('goes back to as saved',low()==[['kit-lid',0],['kit-body',0]],low())
    pg.reload();pg.wait_for_function("window.cadTest");pg.click('#tab-files');pg.click('#rlist span >> text="kit (2 files)"');done();shot('recent');ok('group reopens from recent work',sorted(low())==[['kit-body',0],['kit-lid',20]],low());ok('group is one line',pg.locator('#rlist span >> text=kit-lid').count()==0)
    # offline, after the saved copy is ready
    pg.goto(URL);pg.evaluate('navigator.serviceWorker.ready.then(()=>1)');pg.wait_for_timeout(1500);pg.reload();pg.wait_for_timeout(1500)
    step=lambda:(pg.set_input_files('#file',os.path.join(HERE,'plate-and-pin.step')),pg.wait_for_function("document.querySelector('#fname').textContent==='plate-and-pin.step'&&document.querySelector('#msg').hidden"))
    step();pg.wait_for_timeout(1500);c.set_offline(True);n=len(errs);pg.goto(URL);pg.wait_for_function("window.cadTest");step();ok('opens a STEP file offline',True);del errs[n:]
    ok('no page errors',not errs,errs);print('\n%d failed'%len(bad));sys.exit(bool(bad))
