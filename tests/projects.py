"""Builds every Learn project by hand, doing only what the coach says, then takes models apart and builds those too. python tests/projects.py [url] [folder for pictures] [name] [model file]"""
import json,os,sys
from playwright.sync_api import sync_playwright
A=sys.argv+['','','',''];URL=A[1] or 'http://localhost:8771/';OUT=A[2];ONLY=A[3];FILE=A[4];HERE=os.path.dirname(os.path.abspath(__file__));bad=[]
def ok(name,v,info=''):
    print(('PASS ' if v else 'FAIL ')+name,info,flush=True);v or bad.append(name)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,accept_downloads=True);pg=c.new_page();pg.add_init_script("const mm=matchMedia.bind(window);window.matchMedia=q=>/coarse/.test(q)?{matches:false}:mm(q)");pg.set_default_timeout(9000);errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e.stack)[:500]));pg.on('console',lambda m:errs.append(m.text[:300]) if m.type=='error' else None)
    shot=lambda n:OUT and pg.screenshot(path=f'{OUT}/{n}.png')
    idle=lambda t=90000:(pg.wait_for_timeout(130),pg.wait_for_function("!cadTest.build.busy()&&!cadTest.build.learn.where().pending&&(document.querySelector('#msg').hidden||!document.querySelector('#msgx').hidden)",timeout=t),pg.wait_for_timeout(110))
    now=lambda:pg.evaluate("(()=>{const p=cadTest.build.learn.now();return p&&{say:p.say,glow:p.glow,aim:p.aim,set:p.set,draw:!!p.draw,spot:p.spot,off:p.off,click:p.click,look:!!p.look}})()");where=lambda:pg.evaluate("cadTest.build.learn.where()")
    at=lambda v:pg.evaluate("v=>cadTest.at(cadTest.state().box.min.clone().set(...v))",v);unit=lambda:pg.inner_text('#unit')
    def show(v):return ('%.4f'%(v/25.4) if unit()=='in' else '%.3f'%v)
    def lift(p):
        s=pg.evaluate("cadTest.build.learn.plane()");n,x=s['n'],s['x'];y=[n[1]*x[2]-n[2]*x[1],n[2]*x[0]-n[0]*x[2],n[0]*x[1]-n[1]*x[0]];return [s['o'][i]+x[i]*p[0]+y[i]*p[1] for i in range(3)]
    def walk(name,most=400):
        last='';count=0;did=0;hand=pg.evaluate("0")
        for i in range(most):
            if errs:return False,'the page hit an error: '+errs[0],did
            w=where()
            if not w['live']:break
            q=now()
            if not q:pg.wait_for_timeout(200);continue
            key=q['say']+json.dumps(q['set']);count=count+1 if key==last else 0;last=key
            if count>3:shot('stuck-'+name);return False,q['say']+' '+str(w)+(pg.inner_text('#cerr') if pg.is_visible('#cerr') else '')+pg.evaluate("JSON.stringify([cadTest.build.tool()?.v,cadTest.build.steps().map(s=>s.op)])"),did
            if i<14:shot(f'{name}-{i:02d}')
            try:
                if q['spot']:pg.mouse.click(*at(lift(q['spot'])))if not (q['click'] and pg.locator(q['glow']).count()) else pg.click(q['click'])
                elif q['glow']=='#coachdo':did+=1;pg.click('#coachdo')
                elif q['aim']:pg.mouse.click(*at(q['aim']))
                elif q['off']:pg.mouse.click(20,600)
                elif q['set']:
                    lens=pg.evaluate("cadTest.build.learn.kit.state().fields.filter(f=>f.type==='len').map(f=>f.id)")
                    for k,v in q['set'].items():
                        e=pg.locator('#e-'+k)
                        if isinstance(v,bool):e.set_checked(v,force=True)
                        elif e.evaluate('e=>e.className').startswith('segs'):pg.click(f'#e-{k} [data-k="{v}"]')
                        else:e.fill(show(v) if k in lens else str(v))
                        pg.wait_for_timeout(30)
                else:pg.locator(q['glow']).first.click()
            except Exception as e:shot('stuck-'+name);return False,q['say']+' '+str(e)[:300],did
            idle()
            if q['look']:pg.wait_for_timeout(1300)
        pg.wait_for_timeout(1000);return pg.is_visible('text=You built it'),str(where()),did
    learn=lambda:pg.click('#dock [data-t=learn]') if pg.locator('#dock [data-t=learn]').count() and pg.is_visible('#dock [data-t=learn]') else None
    pg.goto(URL);pg.wait_for_function('window.cadTest');pg.wait_for_timeout(500);names=pg.evaluate("cadTest.build.learn.projects.map(p=>p.title)")
    if ONLY=='van':
        learn();pg.click('.les:has-text("Transit camper")');pg.wait_for_timeout(300);shot('v-home');stages=pg.evaluate("cadTest.build.learn.stages.map(s=>s[0])")
        for i,t in enumerate(stages):
            pg.locator(f'#card .les:has-text("{t}")').first.click();idle();done,info,did=walk(f'v{i}');ok('van: '+t,done,f'{pg.evaluate("cadTest.build.steps().length")} steps, {did} done for them. '+(info if not done else ''));shot(f'v{i}-made')
            if not done:pg.reload();pg.wait_for_function('window.cadTest');pg.wait_for_timeout(500);learn();pg.click('.les:has-text("Transit camper")');continue
            if i==0:ok('parts get their names',pg.evaluate("cadTest.state().parts.map(p=>p.name).join()").startswith('Floor,Passenger wall,Wheel well'),pg.evaluate("cadTest.state().parts.map(p=>p.name).join()"))
            if i==1:pg.click('#card button:has-text("Next: Garage and bed")');idle();ok('next stage opens',where()['live'] and where()['id']=='van-2',where());pg.click('#coach .dotsrow button');idle();learn();pg.click('.les:has-text("Transit camper")')
            else:pg.click('#cno');pg.wait_for_timeout(200)
        pg.locator('#card .les:has-text("The empty van")').first.click();idle();pg.click('#coachdo');idle();pg.wait_for_timeout(400);pg.click('#dock [data-t=block]');idle();pg.wait_for_timeout(900);b=pg.evaluate("[...document.querySelectorAll('#marks .goal')].map(l=>[+l.getAttribute('x1'),+l.getAttribute('y1')])");lo=pg.evaluate("document.querySelector('#dockwrap').getBoundingClientRect().top");ok('the spot for the wall is on the screen',len(b)==12 and all(0<x<390 and 60<y<lo for x,y in b),b[:3])
        pg.click('#coachwhy');ok('the numbers are explained','33.5' in pg.inner_text('.from') and pg.locator('#ask dt').count()==6);pg.click('.askx');pg.click('#cno');pg.click('#coach .dotsrow button');idle();learn();pg.click('.les:has-text("Transit camper")');pg.click('text=Just give me the whole van') if False else None;pg.locator('#card .les:has-text("Outside")').first.click();idle();[(pg.click('#coachdo'),idle(),pg.wait_for_timeout(250)) for _ in range(14)];pg.wait_for_timeout(900);pg.click('#cno');pg.wait_for_timeout(200)
        hand=pg.evaluate("cadTest.state().parts.reduce((t,p)=>t+p.vol,0)");pg.click('text=Just give me the whole van');idle();whole=pg.evaluate("cadTest.state().parts.reduce((t,p)=>t+p.vol,0)");ok('built by hand matches the plan',abs(hand-whole)<whole*1e-4,(hand,whole));shot('v-whole');pg.click('#tab-parts');pg.wait_for_timeout(200);shot('v-parts');pg.click('#tab-look');pg.click('#axes [data-a="y"]');pg.wait_for_timeout(500);shot('v-cut')
        learn() if pg.is_visible('#dock [data-t=learn]') else (pg.click('#tab-build'),learn());pg.click('.les:has-text("Transit camper")');pg.click('text=Change the van');idle();pg.wait_for_timeout(700);shot('v-numbers');pg.fill('#e-zentry','30');pg.wait_for_timeout(900);idle();pg.fill('#e-zentry','60');pg.wait_for_timeout(700);ok('numbers that cannot work are refused',pg.locator('#plango').is_disabled(),pg.inner_text('#plansay'));pg.fill('#e-zentry','28');pg.wait_for_timeout(700);idle();pg.click('#plango');pg.wait_for_timeout(200);pg.click('#cno') if False else None
        pg.click('.les:has-text("real cabinet")');idle();pg.wait_for_timeout(600);pg.click('#plango');idle();done,info,did=walk('vc');ok('plywood cabinet',done,info if not done else '');shot('vc-made');pg.click('#cno');pg.wait_for_timeout(200);pg.click('#cno');pg.click('#tab-parts');pg.click('#cutlist');pg.wait_for_timeout(300);shot('vc-cuts');print(pg.inner_text('.cuts').replace('\n',' '));ok('cut list',pg.locator('.cuts li').count()==8)
        ok('no page errors',not errs,errs[:4]);print('\n%d failed'%len(bad));sys.exit(bool(bad))
    if not FILE:
        for n,t in enumerate(names):
            if ONLY and ONLY not in t:continue
            if n%2 and unit()=='mm':pg.click('#unit')
            learn();n==0 and shot('p0-home');pg.click(f'.les:has-text("{t}")');idle();pg.wait_for_timeout(700);shot(f'p{n+1}-intro');vol=pg.evaluate("cadTest.state().parts.reduce((t,p)=>t+p.vol,0)")
            pg.click('#plango');idle();done,info,did=walk(f'p{n+1}');v2=pg.evaluate("cadTest.state().parts.reduce((t,p)=>t+p.vol,0)");ok(f'{t}, {unit()}',done and abs(vol-v2)<vol*.002,f'{pg.evaluate("cadTest.build.steps().length")} steps, {did} done for them. '+(info if not done else ''));shot(f'p{n+1}-made')
            if pg.is_visible('text=Learn more'):pg.click('text=Learn more')
            else:pg.reload();pg.wait_for_function('window.cadTest');pg.wait_for_timeout(500)
    if not ONLY or FILE:
        files=[FILE] if FILE else [os.path.join(HERE,f) for f in('plate.stl','plate-and-pin.step')]
        for f in files:
            n=os.path.basename(f);learn();pg.click('text=Take a model apart')
            with pg.expect_file_chooser() as fc:pg.click('#card button:has-text("file")')
            fc.value.set_files(f);pg.wait_for_function("document.querySelector('#card .head')?.innerText.includes('Take a model apart')&&document.querySelectorAll('#card .les').length>0",timeout=60000);idle();shot('r-parts-'+n);k=pg.locator('#card .les').count();pg.locator('#card .les').first.click();idle(200000);shot('r-found-'+n);g=pg.evaluate("(()=>{const g=cadTest.build.learn.found();return g&&[g.match,g.plan.steps.length]})()");ok(f'takes {n} apart',bool(g) and g[0]>.98,str(g)+' '+pg.inner_text('#msg'))
            if not g:continue
            pg.click('text=Walk me through it');idle();done,info,did=walk('r-'+n);ok(f'builds {n} from its lesson',done,f'{did} done for them. {info if not done else ""}');shot('r-made-'+n)
            if done and not FILE and f==files[0]:
                with pg.expect_download() as d:pg.click('text=Save this lesson to share')
                q='/tmp/'+d.value.suggested_filename;d.value.save_as(q);pg.click('#tab-files');pg.set_input_files('#file',q);idle();pg.wait_for_timeout(500);ok('a shared lesson opens',pg.is_visible('text=Walk me through it'));shot('r-shared')
            pg.reload();pg.wait_for_function('window.cadTest');pg.wait_for_timeout(500)
    if not ONLY and not FILE: # mistakes, the easy way out, and teaching a part made here
        learn();pg.click('.les:has-text("Conduit strap")');idle();pg.wait_for_timeout(600);pg.fill('#e-zdia','900' if unit()=='mm' else '40');pg.wait_for_timeout(700);ok('silly sizes are refused',pg.locator('#plango').is_disabled(),pg.inner_text('#plansay'));pg.fill('#e-zdia','25.4' if unit()=='mm' else '1');pg.wait_for_timeout(700);idle();pg.click('#plango');idle();pg.click('#dock [data-t=block]');idle();pg.click('#cyes');idle();ok('a wrong step is caught','not the same' in pg.inner_text('#coach'),pg.inner_text('#coach')[:60]);shot('m-wrong');pg.click('#undo');idle();ok('undo puts it right','Block' in pg.inner_text('#coach'))
        pg.click('#dock [data-t=cylinder]');idle();ok('the wrong tool is caught','different tool' in pg.inner_text('#coach'));pg.click('#cno');idle()
        for i in range(12):
            if not pg.is_visible('#coachdo'):break
            pg.click('#coachdo');idle();pg.wait_for_timeout(500)
        ok('do it for me goes all the way',pg.is_visible('text=You built it'));pg.click('text=Keep this part');pg.wait_for_timeout(1500);pg.click('#cno');pg.wait_for_timeout(300)
        learn();pg.click('text=Take a model apart');pg.click('text=Teach the steps already here');idle();ok('a part made here can be taught',pg.is_visible('text=Walk me through it') and pg.evaluate("cadTest.build.learn.found().plan.steps.length")==6,pg.inner_text('#msg'));pg.click('text=Walk me through it');idle();done,info,did=walk('own');ok('and built again from its lesson',done,info if not done else '')
        pg.click('#tab-files');ok('kept part is in Recent work',pg.locator('#rlist .n:has-text("Conduit strap")').count()==1)
    ok('no page errors',not errs,errs[:4]);print('\n%d failed'%len(bad));sys.exit(bool(bad))
