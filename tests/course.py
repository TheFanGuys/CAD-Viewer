"""Takes the whole CAD 101 course the way a student would, doing only what the coach says. Serve this folder, then:  python tests/course.py [url] [folder for pictures] [lesson id]"""
import os,sys
from playwright.sync_api import sync_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8771/'
OUT=sys.argv[2] if len(sys.argv)>2 else '';ONLY=sys.argv[3] if len(sys.argv)>3 else '';bad=[]
def ok(name,v,info=''):
    print(('PASS ' if v else 'FAIL ')+name,info if not v else '',flush=True);v or bad.append(name)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,accept_downloads=True);pg=c.new_page();pg.add_init_script("const mm=matchMedia.bind(window);window.matchMedia=q=>/coarse/.test(q)?{matches:false}:mm(q)");pg.set_default_timeout(9000);errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e.stack)[:400]));pg.on('console',lambda m:errs.append(m.text[:300]) if m.type=='error' else None);pg.on('download',lambda d:None)
    shot=lambda n:OUT and pg.screenshot(path=f'{OUT}/{n}.png')
    idle=lambda:(pg.wait_for_timeout(110),pg.wait_for_function("!cadTest.build.busy()&&!cadTest.build.learn.where().pending&&(document.querySelector('#msg').hidden||!document.querySelector('#msgx').hidden)",timeout=60000),pg.wait_for_timeout(90))
    now=lambda:pg.evaluate("(()=>{const p=cadTest.build.learn.now();return p&&{say:p.say,glow:p.glow,aim:p.aim,set:p.set,draw:p.draw,drag:p.drag,wheel:p.wheel,cube:p.cube,click:p.click}})()")
    where=lambda:pg.evaluate("cadTest.build.learn.where()");at=lambda v:pg.evaluate("v=>cadTest.at(cadTest.state().box.min.clone().set(...v))",v)
    def follow(q):
        if q['aim']:x,y=at(q['aim']);pg.mouse.click(x,y)
        elif q['drag']:pg.mouse.move(40,330);pg.mouse.down();pg.mouse.move(40+q['drag'][0],330+q['drag'][1],steps=8);pg.mouse.up()
        elif q['wheel']:pg.mouse.move(190,420);pg.mouse.wheel(0,400)
        elif q['cube']:
            x,y=pg.evaluate("[innerWidth-10-42,document.querySelector('#top').offsetHeight+8+42]");pg.mouse.click(x+0,y-24);pg.wait_for_timeout(500)
        elif q['draw']:
            if q['click']:pg.click(q['click'])
            a,b2=[at([*v,0]) for v in q['draw']];pg.mouse.move(*a);pg.mouse.down();pg.mouse.move(*b2,steps=7);pg.mouse.up()
        elif q['set']:
            for k,v in q['set'].items():
                e=pg.locator('#e-'+k) if pg.locator('#e-'+k).count() else pg.locator('#e-_'+k)
                if not e.count():continue
                if isinstance(v,bool):e.set_checked(v,force=True)
                elif e.evaluate('e=>e.className').startswith('segs'):pg.click(f'#e-{k} [data-k="{v}"]')
                else:e.fill(str(v))
                pg.wait_for_timeout(40)
        elif q['glow']:pg.locator(q['glow']).first.scroll_into_view_if_needed();pg.locator(q['glow']).first.click()
        idle()
    learn=lambda:(pg.click('#dock [data-t=learn]'),pg.click('.les:has-text("CAD 101")'))
    pg.goto(URL);pg.wait_for_function('window.cadTest');pg.wait_for_timeout(500);pg.click('#unit');learn();pg.wait_for_timeout(300);shot('c0-home');ids=pg.evaluate("cadTest.build.learn.lessons.map(l=>l.id)")
    for n,i in enumerate(ids):
        if ONLY and i!=ONLY:continue
        if ONLY or pg.locator('.les').count():
            if not pg.locator('.les').count():learn()
            pg.locator('.les').nth(n).click()
        pg.wait_for_timeout(150);shot(f'c{n+1}-intro');pg.click('#card .hot.wide');idle();stuck='';last='';count=0
        if i=='final':
            shot('c-spec');pg.click('#dock [data-t=tell]');pg.fill('#tell','{"name":"x","add":true,"steps":[{"op":"block","w":120,"d":120,"h":4,"r":6},{"op":"stamp","face":"top","at":[0,0],"shape":{"t":"rect","w":60,"h":80,"r":3},"cut":true,"through":true},{"op":"hole","face":"top","at":[[50,50],[-50,50],[-50,-50],[50,-50]],"dia":4.5}]}');pg.click('#tellgo');idle();shot('c-spec2');ok('project ticks off what is done',pg.locator('#coach li.did').count()==4,pg.locator('#coach li.did').count())
            pg.click('#dock [data-t=tell]');pg.fill('#tell','{"add":true,"steps":[{"op":"stamp","face":"top","at":[0,50],"shape":{"t":"text","text":"PUMP 1","h":8},"h":1},{"op":"edges","edges":"bottom","r":0.8}]}');pg.click('#tellgo');idle()
        else:
            for _ in range(45):
                w=where()
                if not w['live']:break
                q=now()
                if not q:pg.wait_for_timeout(300);continue
                count=count+1 if q['say']==last else 0;last=q['say']
                if count>2:stuck=q['say']+' | '+str(w)+' | '+(pg.inner_text('#cerr') if pg.is_visible('#cerr') else '')+' | '+pg.evaluate("JSON.stringify([cadTest.build.tool()?.v,cadTest.build.steps().map(s=>s.op)])");shot('stuck-'+i);break
                if _ in(1,4):shot(f'c{n+1}-{_}')
                try:follow(q)
                except Exception as e:stuck=q['say']+' '+str(e)[:300];shot('stuck-'+i);break
        pg.wait_for_timeout(900);ok('lesson '+i,not stuck and pg.is_visible('.opt'),stuck or str(where()))
        if not pg.is_visible('.opt'):
            pg.reload();pg.wait_for_function('window.cadTest');pg.wait_for_timeout(400);learn();continue
        pg.locator('.opt[data-right="0"]').first.click();ok('  wrong answer is not passed',pg.locator('.opt.wrong').count()==1);pg.click('.opt[data-right="1"]');pg.wait_for_timeout(80);shot(f'c{n+1}-quiz')
        if i=='final':pg.click('#card button:has-text("Finish")');pg.wait_for_timeout(200);shot('c-end');ok('course is marked done','finished the course' in pg.inner_text('#card'),pg.inner_text('#card')[:200]);ok('units go back',pg.inner_text('#unit')=='in',pg.inner_text('#unit'))
        elif not ONLY:pg.click('#card button:has-text("Next lesson")')
    if not ONLY:pg.reload();pg.wait_for_function('window.cadTest');pg.wait_for_timeout(300);learn();ok('progress is remembered',pg.locator('.les.did').count()==len(ids),pg.locator('.les.did').count())
    ok('no page errors',not errs,errs[:4]);print('\n%d failed'%len(bad));sys.exit(bool(bad))
