"""Follows a lesson on a pretend phone with the built-in number pad, then checks that a wrong number is held back and that a reload keeps the place. python tests/pad.py [url] [folder for pictures]"""
import sys
from playwright.sync_api import sync_playwright
A=sys.argv+['',''];URL=A[1] or 'http://localhost:8771/';OUT=A[2];bad=[]
def ok(n,v,i=''):
    print(('PASS ' if v else 'FAIL ')+n,i,flush=True);v or bad.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);c=b.new_context(viewport={'width':390,'height':700},device_scale_factor=2,has_touch=True,is_mobile=True);pg=c.new_page();pg.set_default_timeout(9000);errs=[];pg.on('pageerror',lambda e:errs.append(str(e.stack)[:500]))
    if len(sys.argv)>3:exec(open(sys.argv[3]).read())
    shot=lambda n:OUT and pg.screenshot(path=f'{OUT}/{n}.png')
    idle=lambda:(pg.wait_for_timeout(130),pg.wait_for_function("!cadTest.build.busy()&&!cadTest.build.learn.where().pending&&(document.querySelector('#msg').hidden||!document.querySelector('#msgx').hidden)",timeout=90000),pg.wait_for_timeout(200))
    where=lambda:pg.evaluate("cadTest.build.learn.where()");now=lambda:pg.evaluate("(()=>{const p=cadTest.build.learn.now();return p&&{say:p.say,glow:p.glow,set:p.set,aim:p.aim}})()")
    def typ(t):
        for ch in t:pg.tap(f'#padkeys button[aria-label="{ {".":"Point"," ":"Space, for a fraction","/":"Over, for a fraction"}.get(ch,ch)}"]')
    def step():
        for _ in range(60):
            n=where()['at'];q=now()
            if not q:pg.wait_for_timeout(200);continue
            if q['set']:
                k=list(q['set'])[0];e=pg.locator('#e-'+k)
                if isinstance(q['set'][k],bool):e.set_checked(q['set'][k],force=True)
                elif 'segs' in (e.get_attribute('class') or ''):pg.tap(f'#e-{k} [data-k="{q["set"][k]}"]')
                else:
                    e.tap();
                    for _ in range(12):
                        t=pg.inner_text('#paduse') if pg.is_visible('#paduse') else ''
                        if t.startswith('Needs'):
                            t=t[6:].replace('−','-');typ(t.lstrip('-'));t[0]=='-' and pg.tap('#padkeys button[aria-label="Plus or minus"]')
                        go=pg.inner_text('#padgo');pg.tap('#padgo')
                        if go=='Done':break
            elif q['aim']:pg.touchscreen.tap(*pg.evaluate("v=>cadTest.at(cadTest.state().box.min.clone().set(...v))",q['aim']))
            else:pg.locator(q['glow']).first.tap()
            idle()
            if where()['at']!=n or not where()['live']:return True
        return False
    learn=lambda:pg.tap('#dock [data-t=learn]')
    pg.goto(URL);pg.wait_for_function('window.cadTest');pg.wait_for_timeout(900);learn();pg.tap('.les:has-text("Overhead")');idle();pg.wait_for_timeout(700)
    pg.tap('#e-zlong') if pg.locator('#e-zlong').count() else pg.locator('#card input').first.tap();shot('setup');typ('50 1/2');ok('fractions work while setting sizes',pg.locator('#card input').first.input_value()=='50 1/2',pg.locator('#card input').first.input_value());pg.tap('#padx');pg.wait_for_timeout(700);idle();ok('the size stuck',pg.locator('#card input').first.input_value()=='50.5');pg.tap('#plango');idle()
    pg.tap('#dock [data-t=block]');idle();q=now();k=[x for x in q['set'] if x not in('mode','spot','copies')][0];pg.tap('#e-'+k);pg.wait_for_timeout(300);shot('pad')
    r=pg.evaluate("(()=>{const a=document.querySelector('#pad').getBoundingClientRect(),b=document.querySelector('#coach').getBoundingClientRect();return {pad:[a.top,a.bottom],coach:[b.top,b.bottom],h:innerHeight,typing:document.activeElement.tagName}})()");ok('pad and lesson both on the screen',r['coach'][1]<r['pad'][0] and r['pad'][1]<=r['h'] and r['typing']!='INPUT',r)
    typ('7');ok('you see what you type',pg.inner_text('#padval')=='7' and pg.is_visible('text=Needs'),pg.inner_text('#padval'));shot('typed');pg.tap('#padx')
    n=pg.evaluate('cadTest.build.steps().length');pg.tap('#cyes');idle();ok('a wrong number is held back',pg.evaluate('cadTest.build.steps().length')==n and pg.is_visible('#pad') and where()['live'],pg.inner_text('#cerr') if pg.is_visible('#cerr') else '');pg.tap('#padx');ok('it says what is left','Not yet' in pg.inner_text('#cerr'),pg.inner_text('#cerr'));shot('held')
    ok('first step done with the pad',step(),where());ok('three more steps',step() if where()['at']<1 else True);
    if where()['at']==1:pg.tap('#coachdo');idle()
    ok('bottom panel',step(),where());a=where()['at'];pg.wait_for_timeout(500);pg.reload();pg.wait_for_function('window.cadTest');pg.wait_for_timeout(1500);shot('resume');ok('after a reload it offers to go on',pg.is_visible('.keepon'),pg.inner_text('.keepon'));pg.tap('.keepon');idle();pg.wait_for_timeout(600);ok('same place, same parts',where()['live'] and where()['at']==a,(where(),pg.evaluate("cadTest.state().parts.map(p=>p.name).join()")));shot('back')
    while where()['live'] and where()['at']<11:
        if not step():break
        if errs:break
    pg.wait_for_timeout(1200);ok('finished with the pad',pg.is_visible('text=You built it'),where());shot('done');pg.reload();pg.wait_for_function('window.cadTest');pg.wait_for_timeout(1200);ok('nothing left to resume',not pg.is_visible('.keepon'))
    ok('no page errors',not errs,errs[:2]);b.close()
print(len(bad),'failed');sys.exit(bool(bad))
