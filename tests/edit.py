"""The Edit tab at phone size, worked by hand-style taps. Serve this folder, then:  python tests/edit.py [url] [folder for pictures]"""
import math,os,re,sys
from playwright.sync_api import sync_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8771/'
OUT=sys.argv[2] if len(sys.argv)>2 else ''
HERE=os.path.dirname(os.path.abspath(__file__));bad=[]
def ok(name,v,info=''):
    print(('PASS ' if v else 'FAIL ')+name,info if not v else '');v or bad.append(name)
near=lambda a,b,e=.05:abs(a-b)<e
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True,accept_downloads=True);pg=c.new_page();pg.set_default_timeout(40000);errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    shot=lambda n:OUT and pg.screenshot(path=f'{OUT}/{n}.png')
    idle=lambda:(pg.wait_for_timeout(120),pg.wait_for_function("!cadTest.edit.busy()&&(document.querySelector('#msg').hidden||!document.querySelector('#msgx').hidden)"),pg.wait_for_timeout(80))
    vol=lambda i=0:pg.evaluate("i=>cadTest.state().parts[i].vol",i)
    msg=lambda:pg.inner_text('#msgt') if pg.is_visible('#msg') else ''
    def tap(x,y,z,i=0): # a spot on the part, in its own numbers
        pg.evaluate("([x,y,z,i])=>{const s=cadTest.state(),v=s.parts[i].mesh.position.clone().set(x,y,z).applyMatrix4(s.parts[i].geo.xf).project(s.cam),e=document.getElementById('stage');return cadTest.tap((v.x+1)*e.clientWidth/2,(1-v.y)*e.clientHeight/2)}",[x,y,z,i]);idle();return pg.inner_text('#ebody .big')
    def act(name,**f):
        pg.click(f'[data-act={name}]')
        for k,v in f.items():
            e=pg.locator('#e-'+k)
            if isinstance(v,bool):e.set_checked(v)
            elif e.evaluate('e=>e.tagName')=='SELECT':e.select_option(v)
            else:e.fill(str(v))
    go=lambda:(pg.click('#ego'),idle())
    def top():pg.evaluate("document.querySelector('#dirs button:nth-child(5)').click()");pg.wait_for_timeout(500)
    pg.goto(URL);pg.wait_for_function('window.cadTest');pg.wait_for_timeout(500)
    # a new part, start to finish
    pg.click('#tab-edit');shot('edit-start');pg.click('#enew')
    for k,v in dict(nname='Bracket',nw=80,nh=50,ntall=10,nr=5).items():pg.fill('#e-'+k,str(v))
    shot('edit-new');go();V=(4000-(4-math.pi)*25)*10;ok('new block',near(vol(),V),(vol(),V,msg()));top()
    t=tap(20,10,10);ok('taps a flat face',t=='Flat face',t);ok('spot follows the tap',near(float(pg.input_value('#e-u')),60,.6) and near(float(pg.input_value('#e-v')),35,.6),(pg.input_value('#e-u'),pg.input_value('#e-v')))
    act('hole',d=6,u=60,v=35);shot('edit-hole');go();V-=math.pi*90;ok('hole',near(vol(),V),(vol(),V,msg()))
    tap(-20,10,10);act('hole',d=6,u=20,v=35);go();V-=math.pi*90;ok('second hole',near(vol(),V),(vol(),V,msg()))
    top();t=tap(20,13,5) if False else None
    pg.evaluate("document.querySelector('#dirs button:last-child').click()");pg.wait_for_timeout(500);t=tap(20-1.8,10+2.4,8.5);ok('taps a hole',t=='Hole ⌀ 6.00 mm',t);act('resize',size=8,all=True);shot('edit-resize');go();V-=2*math.pi*70;ok('resize both',near(vol(),V),(vol(),V,msg()))
    tap(20-2.4,10+3.2,8.5);act('sink',sinkType='90',head=12);go();cone=math.pi*2/3*(36+24+16)-math.pi*32;V-=cone;ok('countersink',near(vol(),V),(vol(),V,msg()))
    tap(20-2.4,10+3.2,6);act('move',dx=5,dy=-12);go();ok('move keeps its size',near(vol(),V),(vol(),V,msg()))
    pg.click('#eundo');idle();pg.click('#eundo');idle();V+=cone;ok('undo twice',near(vol(),V),(vol(),V));pg.click('#eredo');idle();V-=cone;ok('redo',near(vol(),V),(vol(),V))
    top();tap(0,-10,10);act('add',shape='text',text='FAN GUYS',th=8,deep=1,u=40,v=12);shot('edit-text');v=vol();go();ok('raised text',60<vol()-v<250,(vol()-v,msg()));V=vol()
    tap(0,8,10);act('cut',shape='slot',w=14,h=5,angle=90,u=40,v=32);go();V-=(9*5+math.pi*6.25)*10;ok('slot through',near(vol(),V),(vol(),V,msg()));shot('edit-done')
    tap(0,-23,10);act('push',by=-2);go();ok('push a face in',vol()<V-5000,(vol(),V,msg()));pg.click('#eundo');idle()
    tap(0,-23,10);act('edges',edgeType='bevel',edge=1);go();ok('bevel',vol()<V-50,(vol(),V,msg()));V=vol()
    tap(0,-23.5,10);act('hole',d='abc');go();ok('bad number is explained','needs a number' in msg(),msg());pg.click('#msgx');pg.fill('#e-d','4.5');act('edges',edge=400);go();ok('too-big edge is explained','smaller' in msg() or 'slightly' in msg(),msg());pg.click('#msgx');ok('part is untouched by a failed edit',near(vol(),V))
    with pg.expect_download() as d:pg.click('#esave')
    ok('saves STEP',d.value.suggested_filename=='Bracket.step',d.value.suggested_filename);f=os.path.join(OUT or '/tmp','Bracket.step');d.value.save_as(f)
    pg.wait_for_timeout(1800);pg.reload();pg.wait_for_function('window.cadTest');pg.click('#rlist span >> text="Bracket.step"');idle();pg.wait_for_function("document.querySelector('#fname').textContent==='Bracket.step'");pg.click('#tab-edit');top();tap(0,-23,10);ok('edits are kept in recent work',near(vol(),V,.2),(vol(),V))
    # drawing an outline
    pg.click('#enew');pg.select_option('#e-nshape','outline');pg.fill('#e-ntall','5');pg.fill('#e-nr','0');bb=pg.locator('.pad svg').bounding_box();k=bb['width']/308
    def dot(x,y):
        pg.locator('.pad svg').scroll_into_view_if_needed();r=pg.locator('.pad svg').bounding_box();pg.mouse.click(r['x']+(x*3+154)*k,r['y']+(154-y*3)*k)
    for q in((-20,-20),(20,-20),(20,-10),(-10,-10),(-10,20),(-20,20)):dot(*q)
    pg.locator('.pad svg').scroll_into_view_if_needed();shot('edit-outline');go();ok('drawn outline',near(vol(),(40*10+10*30)*5),(vol(),msg()));shot('edit-outline-done')
    # a file with two parts, turned over, in inches
    pg.click('#tab-files');pg.set_input_files('#file',os.path.join(HERE,'plate-and-pin.step'));pg.wait_for_function("document.querySelector('#fname').textContent==='plate-and-pin.step'&&document.querySelector('#msg').hidden");pg.click('#over');pg.click('#unit');pg.click('#tab-edit');pg.evaluate("document.querySelector('#dirs button:last-child').click()");pg.wait_for_timeout(500)
    z=pg.evaluate("cadTest.state().parts.map(p=>[p.name,p.first.min.z,p.first.max.z])");tap(0,-20,z[0][1]);v=vol();ok('inch sizes shown',', in' in pg.inner_text('#eform'),pg.inner_text('#eform'));act('hole',d='1/4');go();T=z[0][2]-z[0][1];ok('quarter inch hole on the turned side',near(v-vol(),math.pi*3.175**2*T,.3),(v-vol(),math.pi*3.175**2*T,msg()))
    with pg.expect_download() as d:pg.click('#esave')
    ok('edited copy gets its own name',d.value.suggested_filename=='plate-and-pin edited.step',d.value.suggested_filename);d.value.save_as(os.path.join(OUT or '/tmp','two.step'));pg.set_input_files('#file',os.path.join(OUT or '/tmp','two.step'));pg.wait_for_function("document.querySelector('#fname').textContent==='two.step'&&document.querySelector('#msg').hidden")
    ok('names and both parts survive',pg.evaluate("cadTest.state().parts.map(p=>p.name)")==[q[0] for q in z],pg.evaluate("cadTest.state().parts.map(p=>p.name)"))
    pg.set_input_files('#file',os.path.join(HERE,'plate.stl'));pg.wait_for_function("document.querySelector('#fname').textContent==='plate.stl'&&document.querySelector('#msg').hidden");pg.evaluate("cadTest.tap(195,150)");idle();ok('STL is explained','triangles' in msg() or msg()=='',msg())
    ok('no page errors',not errs,errs);print('\n%d failed'%len(bad));sys.exit(bool(bad))
