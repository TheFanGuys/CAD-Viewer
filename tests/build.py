"""The Build tab at phone size, worked with real taps, drags and typing. Serve this folder, then:  python tests/build.py [url] [folder for pictures]"""
import json,math,os,sys
from playwright.sync_api import sync_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8771/'
OUT=sys.argv[2] if len(sys.argv)>2 else '';TMP=OUT or '/tmp'
HERE=os.path.dirname(os.path.abspath(__file__));bad=[];P=math.pi
def ok(name,v,info=''):
    print(('PASS ' if v else 'FAIL ')+name,info if not v else '',flush=True);v or bad.append(name)
near=lambda a,b,e=.05:a is not None and abs(a-b)<e
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,accept_downloads=True,permissions=['clipboard-read','clipboard-write']);pg=c.new_page();pg.add_init_script("const mm=matchMedia.bind(window);window.matchMedia=q=>/coarse/.test(q)?{matches:false}:mm(q)");pg.set_default_timeout(20000);errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e.stack)[:400]));pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    shot=lambda n:OUT and pg.screenshot(path=f'{OUT}/{n}.png')
    idle=lambda:(pg.wait_for_timeout(90),pg.wait_for_function("!cadTest.build.busy()&&(document.querySelector('#msg').hidden||!document.querySelector('#msgx').hidden)",timeout=60000),pg.wait_for_timeout(60))
    vols=lambda:pg.evaluate("cadTest.state().parts.map(p=>p.vol)");vol=lambda:sum(vols());msg=lambda:(pg.inner_text('#msgt') if pg.is_visible('#msg') else '')+(pg.inner_text('#cerr') if pg.is_visible('#cerr') else '')
    hint=lambda:pg.inner_text('#hint');tool=lambda t:(pg.locator(f'#dock [data-t={t}]').scroll_into_view_if_needed(),pg.click(f'#dock [data-t={t}]'),idle())
    def put(**f):
        for k,v in f.items():
            if isinstance(v,bool):pg.locator('#e-'+k).set_checked(v,force=True)
            elif pg.locator('#e-'+k).evaluate('e=>e.className').startswith('segs'):pg.click(f'#e-{k} [data-k="{v}"]')
            else:pg.fill('#e-'+k,str(v))
            pg.wait_for_timeout(30)
        idle()
    yes=lambda:(pg.click('#cyes'),idle())
    def tap(x,y,z):
        pg.evaluate("([x,y,z])=>{const s=cadTest.state(),v=s.box.min.clone().set(x,y,z),q=cadTest.at(v);return cadTest.tap(...q)}",[x,y,z]);idle();return hint()
    def look(n):pg.evaluate("n=>document.querySelector(`#dirs button:nth-child(${n})`).click()",n);pg.wait_for_timeout(480)
    top=lambda:look(5);corner=lambda:look(7)
    def drag(i,dx,dy,steps=8):
        r=pg.locator('.grip').nth(i).bounding_box();x,y=r['x']+r['width']/2,r['y']+r['height']/2;pg.mouse.move(x,y);pg.mouse.down();pg.mouse.move(x+dx,y+dy,steps=steps);shot('drag');pg.mouse.up();idle()
    pg.goto(URL);pg.wait_for_function('window.cadTest');pg.wait_for_timeout(900);shot('1-home')
    # block, with live preview, handles and typing
    tool('block');shot('2-block');pg.wait_for_function('cadTest.state().parts.length===1');ok('sample steps aside',len(vols())==1);w0=float(pg.input_value('#e-w'));drag(0,60,20);w1=float(pg.input_value('#e-w'));ok('dragging the arrow makes it wider',w1>w0+5,(w0,w1));h0=float(pg.input_value('#e-h'));drag(2,0,-50);ok('dragging up makes it taller',float(pg.input_value('#e-h'))>h0+2,(h0,pg.input_value('#e-h')))
    pg.locator('#e-w').locator('xpath=following-sibling::button').click();idle();ok('plus button',float(pg.input_value('#e-w'))>w1)
    put(w=80,d=50,h=10,r=5);V=(4000-(4-P)*25)*10;yes();ok('block size',near(vol(),V),(vol(),V,msg()));corner()
    t=tap(20,10,10);ok('tap a face','Flat face, 80.00 mm × 50.00 mm' in t,t);shot('3-face');tool('hole');ok('hole starts where you tapped',near(float(pg.input_value('#e-u')),60,1.2) and near(float(pg.input_value('#e-v')),35,1.2),(pg.input_value('#e-u'),pg.input_value('#e-v')));put(u=60,v=35,dia=6);shot('4-hole');yes();V-=P*90;ok('hole',near(vol(),V),(vol(),V,msg()))
    tap(-20,10,10);tool('hole');put(u=20,v=35,dia=6);yes();V-=P*90;ok('second hole',near(vol(),V),(vol(),V,msg()))
    t=tap(18.5,12.6,8.6);ok('tap a hole','Hole ⌀ 6.00 mm' in t,t);tool('resize');put(dia=8,all=True);yes();V-=2*P*70;ok('resize both',near(vol(),V),(vol(),V,msg()))
    tap(17.9,13.4,8.6);tool('sink');put(kind='90',head=12);yes();V-=P*2/3*76-P*32;ok('countersink',near(vol(),V),(vol(),V,msg()))
    # go back and change an early step
    ok('steps are listed',pg.locator('#time button').count()==5,pg.locator('#time button').count());pg.locator('#time button').nth(0).click();idle();shot('5-step');put(h=20);yes();V2=(4000-(4-P)*25)*20-2*P*16*20-(P*2/3*76-P*32);ok('making step 1 taller redoes the rest',near(vol(),V2),(vol(),V2,msg()));pg.click('#undo');idle();ok('undo',near(vol(),V),(vol(),V));pg.click('#redo');idle();ok('redo',near(vol(),V2));pg.click('#undo');idle()
    pg.locator('#time button').nth(4).click();idle();pg.click('#dropstep');idle();V+=P*2/3*76-P*32;ok('take a step out',near(vol(),V),(vol(),V,msg()))
    # push and pull by hand, words, shape
    corner();tap(0,-25,5);tool('push');drag(0,-25,14);by=float(pg.input_value('#e-by'));ok('pull a face by hand',by>1,by);put(by=-10);yes();ok('push it in',vol()<V-3000,(vol(),V,msg()));pg.click('#undo');idle()
    top();tap(0,-10,10);v=vol();tool('words');put(text='FAN GUYS',l=8,h=1);shot('6-words');yes();ok('raised words',60<vol()-v<260,(vol()-v,msg()));pg.click('#undo');idle()
    tap(0,-5,10);tool('shape');put(t='hex',h=-4,w=10,u=40,v=20);yes();V-=100*math.sqrt(3)/2*4;ok('hex pocket',near(vol(),V),(vol(),V,msg()))
    # edges picked one at a time
    corner();t=tap(0,-25,10);ok('tap an edge','Edge, 70.00 mm' in t,t);t=tap(40,0,10);ok('add another edge','2 edges' in t,t);shot('7-edges');tool('round');put(r=2);yes();ok('round two edges',V-120*4<vol()<V-50,(vol(),V,msg()));shot('8-rounded');pg.click('#undo');idle()
    tap(0,-25,10);tool('bevel');put(r=900);ok('too big is explained','smaller' in msg(),msg());pg.click('#cno');idle();ok('cancel leaves it alone',near(vol(),V),(vol(),V))
    # sketch on a face, then pull
    top();tap(-30,-10,10);v=vol();tool('sketch');pg.wait_for_timeout(500);shot('9-sketch')
    def sk(u,v):return pg.evaluate("([u,v])=>{const p=cadTest.state().box.min.clone().set(u,v,10);return cadTest.at(p)}",[u,v])
    def draw(a,b2):x,y=sk(*a);pg.mouse.move(x,y);pg.mouse.down();x,y=sk(*b2);pg.mouse.move(x,y,steps=6);pg.mouse.up();pg.wait_for_timeout(60)
    pg.click('[data-sk=rect]');draw((-35,-20),(-15,-8));pg.click('[data-sk=circle]');draw((-25,-14),(-22,-14));shot('10-drawn');pg.fill('#e-d','6');q=pg.evaluate("cadTest.build.sketch?.shapes?.()||null");pg.click('#skyes');idle();pg.wait_for_timeout(500);put(h=5);shot('11-pull');yes();d=vol()-v;ok('sketch with an opening, pulled up',near(d,(20*12-P*9)*5,30),(d,(20*12-P*9)*5,msg()))
    n=pg.locator('#time button').count();pg.locator('#time button').nth(n-1).click();idle();pg.click('text=Change the drawing');idle();pg.wait_for_timeout(500);ok('a drawing can be reopened',pg.is_visible('#skyes'));pg.click('#skno');idle();pg.wait_for_timeout(500)
    # whole-part tools
    corner();tap(35,20,10);tool('move');put(x=0,z=30,angle=90,copy=True);shot('12-move');yes();ok('move a copy',len(vols())==2 and near(vols()[0],vols()[1],.5),(vols(),msg()));pg.click('#undo');idle()
    tap(35,20,10);tool('repeat');put(n=3,gap=90);shot('13-repeat');yes();ok('repeat',len(vols())==3,(vols(),msg()));tool('combine');ok('combine asks','Tap the parts' in pg.inner_text('#card'),pg.inner_text('#card'));pg.click('#cno');idle();pg.click('#undo');idle()
    tap(35,20,10);tool('mirror');put(join=True);yes();ok('mirror into one part',len(vols())==1 and near(vol(),2*(v+d),.6),(vols(),2*(v+d),msg()));pg.click('#undo');idle()
    tap(35,20,10);tool('split');put(at=4);yes();ok('split',len(vols())==2 and near(vol(),v+d,.1),(vols(),v+d,msg()));tool('combine');yes();ok('join them again',len(vols())==1 and near(vol(),v+d,.1),(vols(),msg()))
    tap(35,20,10);tool('scale');put(pct=200);yes();ok('scale',near(vol(),8*(v+d),1),(vol(),8*(v+d)));pg.click('#undo');idle();tap(35,20,10);tool('paint');pg.click('[aria-label="Color #2fc58b"]');idle();ok('color',pg.evaluate("cadTest.state().parts[0].mesh.material.color.getHexString()")=='2fc58b')
    # saving
    def save(name):
        pg.click('#share');idle()
        with pg.expect_download() as f:pg.click(f'#card button:has-text("{name}")')
        q=os.path.join(TMP,f.value.suggested_filename);f.value.save_as(q);idle();return q
    pg.click('#fname');pg.fill('#projname','Test bracket');shot('14-name');pg.click('#cyes');idle();pg.click('#share');shot('15-share');pg.click('#cno')
    files={k:save(k) for k in('STL','3MF','STEP','Drawing','Project')};ok('files are named',all('Test bracket' in f for f in files.values()),files);ok('PDF and 3MF look right',open(files['Drawing'],'rb').read(5)==b'%PDF-' and open(files['3MF'],'rb').read(2)==b'PK');now=vol()
    pg.wait_for_timeout(2300);pg.reload();pg.wait_for_function('window.cadTest');pg.click('#tab-files');pg.wait_for_timeout(300);shot('16-files');pg.click('#rlist .n >> nth=0');idle();ok('project comes back with its steps',near(vol(),now,.01) and pg.locator('#time button').count()>6,(vol(),now,pg.locator('#time button').count()))
    for k in('STEP','3MF'):
        pg.click('#tab-files');pg.set_input_files('#file',files[k]);idle();pg.wait_for_function("document.querySelector('#fname').textContent.startsWith('Test bracket.')");ok('reopens '+k,near(pg.evaluate("(()=>{const b=cadTest.state().box;return b.max.x-b.min.x})()"),80,.01) and pg.evaluate("cadTest.state().parts[0].mesh.material.color.getHexString()")=='2fc58b',pg.evaluate("cadTest.state().parts[0].mesh.material.color.getHexString()"))
    # plain words, and a recipe from an AI chat
    def tell(t):
        pg.click('#tab-build');pg.click('#dock [data-t=tell]') if pg.is_visible('#dock [data-t=tell]') else None;pg.fill('#tell',t);pg.click('#tellgo');idle()
    pg.click('#new') if pg.is_visible('#new') else (pg.click('#tab-files'),pg.click('#new'));idle();tell('plate 4 x 4 x 1/8 in, 4 corner holes 3/16, round the corners 1/4');I=25.4;E=(16-(4-P)/16)*.125-4*P*(3/32)**2*.125;ok('plain words',near(vol()/I**3,E,.0005),(vol()/I**3,E,msg()));shot('17-told')
    tell('make me a flying car');ok('says when it does not understand','could not work out' in pg.inner_text('#tellout'),pg.inner_text('#tellout'));shot('18-tell');pg.fill('#tell','a cup holder');pg.click('#tellask');pg.wait_for_timeout(200);clip=pg.evaluate('navigator.clipboard.readText()');ok('message for an AI chat','a cup holder' in clip and '"op":"block"' in clip and len(clip)<9000,len(clip))
    pg.fill('#tell','Sure! Here it is:\n```json\n{"name":"Cup","units":"mm","steps":[{"op":"cylinder","as":"cup","dia":80,"h":60},{"op":"hollow","b":"cup","t":3,"open":"top"},{"op":"cylinder","dia":110,"h":4,"at":[0,0,0],"mode":"add","b":"cup"},]}\n```');pg.click('#tellgo');idle();E=P*(1600*60-37**2*57)+P*(55**2-40**2)*4+P*37**2;ok('recipe from an AI chat',near(vol(),E,.5) and pg.inner_text('#fname')=='Cup',(vol(),E,msg(),pg.inner_text('#fname')));corner();shot('19-recipe')
    for i in range(6):
        pg.click('#dock [data-t=starters]');pg.locator('.tiles button').nth(i).click();idle();ok('starter '+pg.inner_text('#fname'),vol()>100 and not msg(),(vols(),msg()));pg.wait_for_timeout(300);shot(f'20-starter{i}')
    # older kinds of files
    pg.click('#tab-files');pg.set_input_files('#file',os.path.join(HERE,'plate.stl'));idle();pg.wait_for_function("document.querySelector('#fname').textContent.startsWith('plate')");pg.click('#tab-build');tap(0,-20,10);pg.click('[data-t=solid]');idle();ok('triangles become editable',pg.locator('#time button').count()==1,msg())
    pg.click('#tab-files');pg.set_input_files('#file',os.path.join(HERE,'plate-and-pin.step'));idle();pg.click('#over');pg.wait_for_timeout(200);pg.click('#tab-build');pg.click('#unit');corner();z=pg.evaluate("cadTest.state().box.max.z");zz=pg.evaluate("cadTest.state().parts.map(p=>[p.name,p.geo.boundingBox.max.z])");q=[a for n,a in zz if n=='plate'][0];tap(0,-20,q);v=vol();tool('hole');put(dia='1/4');yes();ok('quarter inch hole in an opened, turned file',near(v-vol(),P*3.175**2*10,.3),(v-vol(),P*3.175**2*10,msg()))
    ok('no page errors',not errs,errs[:4]);print('\n%d failed'%len(bad));sys.exit(bool(bad))
