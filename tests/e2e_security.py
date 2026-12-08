import os, json
from playwright.sync_api import sync_playwright
P='"><img src=x onerror="window.__pwn=(window.__pwn||0)+1">'
P2="<svg onload=window.__pwn=9>"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('AK_CHROME','/usr/bin/google-chrome'),args=['--no-sandbox']);pg=b.new_page();errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('dialog',lambda d:(errs.append('DIALOG'),d.dismiss()))
    pg.goto('http://localhost:8765/index.html');pg.wait_for_timeout(1000)
    # hostile hash routes
    routes=['#/mission/'+P,'#/region/'+P,'#/errors/'+P,'#/rewrite/'+P,'#/relight/'+P,'#/'+P,'#/mission/__proto__','#/mission/constructor','#/tour/'+P2,'#/story/'+P]
    for r in routes:
        pg.evaluate("h=>{location.hash='#/home';location.hash=h}",r.replace('#',''));pg.wait_for_timeout(120)
    print('after routes pwn=',pg.evaluate("window.__pwn||0"))
    # hostile imported state: payload in every string we can reach, plus proto keys
    st=pg.evaluate("JSON.parse(JSON.stringify(AK_CORE.state()))")
    def poison(o,d=0):
        if d>4: return
        if isinstance(o,dict):
            for k in list(o):
                if isinstance(o[k],str): o[k]=P
                else: poison(o[k],d+1)
        elif isinstance(o,list):
            for i,x in enumerate(o):
                if isinstance(x,str): o[i]=P
                else: poison(x,d+1)
    poison(st); st['v']=1
    st['solved'][P]={"hints":0,"stars":3,"at":P,"code":P}
    st['settings']['name']=P
    raw=json.dumps(st)[:-1]+',"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted2":"yes"}}}'
    open('/tmp/evil.json','w').write(raw)
    pg.evaluate("location.hash='#/profile'");pg.wait_for_timeout(300)
    pg.set_input_files('#imp','/tmp/evil.json');pg.wait_for_timeout(800)
    print('import msg:',pg.inner_text('#datamsg')[:60])
    print('Object.prototype polluted?',pg.evaluate("({}).polluted||({}).polluted2||null"))
    pg.evaluate("localStorage.setItem('aatakode:v1',JSON.stringify(AK_CORE.state()))") if False else None
    for r in ['home','profile','map','playfair','calm','parcel','errors','rewrite','relight','journal','village','city','stats','badges','privacy','about','insta']:
        try: pg.evaluate("h=>{location.hash='#/home';location.hash=h}",'#/'+r)
        except Exception as e: pass
        pg.wait_for_timeout(150)
    print('after poisoned state pwn=',pg.evaluate("window.__pwn||0"),'dialogs/errors:',[e for e in errs if 'DIALOG' in e or 'pwn' in e][:3])
    print('other page errors:',len(errs))
    # sandbox isolation: can preview iframe reach parent storage/DOM?
    r=pg.evaluate("""()=>new Promise(res=>{const f=document.createElement('iframe');f.setAttribute('sandbox','allow-scripts');f.srcdoc='<script>var o={};try{o.ls=typeof parent.localStorage}catch(e){o.ls="blocked"}try{o.doc=!!parent.document.title}catch(e){o.doc="blocked"}try{o.own=localStorage.length}catch(e){o.own="blocked"}try{fetch("https://example.com").then(()=>parent.postMessage({o:Object.assign(o,{net:"OPEN"})},"*")).catch(()=>parent.postMessage({o:Object.assign(o,{net:"blocked"})},"*"))}catch(e){}<\\/script>';window.addEventListener('message',e=>{if(e.data&&e.data.o)res(e.data.o)});document.body.appendChild(f);setTimeout(()=>res('timeout'),4000)})""")
    print('sandbox probe:',r)
    bad=[]
    if pg.evaluate('window.__pwn||0'):bad.append('xss executed')
    if pg.evaluate('({}).polluted||({}).polluted2'):bad.append('prototype polluted')
    if r!={'ls':'blocked','doc':'blocked','own':'blocked','net':'blocked'}:bad.append('sandbox leak')
    print('SECURITY','FAIL '+str(bad) if bad else 'ok');b.close()
    raise SystemExit(1 if bad else 0)
