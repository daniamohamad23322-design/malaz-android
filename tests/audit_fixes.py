"""انحدار لإصلاحات التدقيق: تسريب بيانات حساب محذوف، تعارض المزامنة، المرفقات في النسخة، قفل PIN، وXSS في المعرّفات."""
import json,threading,functools,http.server,socketserver,time,os,sys
from playwright.sync_api import sync_playwright
WWW=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
socketserver.TCPServer.allow_reuse_address=True
srv=socketserver.TCPServer(('127.0.0.1',8899),functools.partial(Q,directory=WWW))
threading.Thread(target=srv.serve_forever,daemon=True).start()
U='http://127.0.0.1:8899/index.html'; K='myclass_multidata_malaz_v20'
sess=lambda uid:{"access_token":"a","refresh_token":"r","expires_at":int(time.time())+3600,"email":uid+"@t.com","uid":uid}
cloud={}; writes=[]; errs=[]; fails=0
def check(n,c):
    global fails
    fails+=not c; print(('PASS ' if c else 'FAIL ')+n)
def route(r):
    q=r.request
    if q.url.startswith('http://127.0.0.1'): return r.continue_()
    if '/auth/v1/token' in q.url:
        return r.fulfill(status=200,content_type='application/json',body=json.dumps({"access_token":"a","refresh_token":"r","expires_in":3600,"user":{"id":"userA","email":"userA@t.com"}}))
    if 'teacher_data' in q.url:
        if q.method=='GET':
            uid=q.url.split('user_id=eq.')[1].split('&')[0]
            return r.fulfill(status=200,content_type='application/json',body=json.dumps([cloud[uid]] if uid in cloud else []))
        writes.append((q.method,json.loads(q.post_data)))
        if q.method=='PATCH':
            uid=q.url.split('user_id=eq.')[1].split('&')[0]
            if uid in cloud: cloud[uid]={k:writes[-1][1][k] for k in ('data','rev')}
        return r.fulfill(status=201 if q.method=='POST' else 200,content_type='application/json',body='[{"rev":9}]')
    r.fulfill(status=200,content_type='application/json',body='{}')
with sync_playwright() as p:
    b=p.chromium.launch()
    def new(answers=None):
        c=b.new_context(); c.route('**/*',route); g=c.new_page(); g.msgs=[]; g.answers=list(answers or [])
        def dlg(d):
            g.msgs.append(d.message)
            ok=g.answers.pop(0) if g.answers else (answers is None)
            d.accept() if ok else d.dismiss()
        g.on('dialog',dlg); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(U); g.wait_for_timeout(500); return g
    base=new().evaluate("()=>JSON.parse(JSON.stringify(defaultMultiData))")
    def data(name,sid='s1'):
        d=json.loads(json.dumps(base)); a=d['accounts']['acc_1']; a['isDemo']=False
        a['students']=[{"id":sid,"name":name,"gender":"male","father":"x","mother":"","phone":"","health":"","status":"regular","contactLog":[],"certificateCount":0,"certificatesLog":[]}]
        return d
    def seed(g,d,uid,meta=None):
        g.evaluate("([K,d,s,m])=>{localStorage.clear();localStorage.setItem(K,JSON.stringify(d));localStorage.setItem('malaz_sb_session',JSON.stringify(s));if(m)localStorage.setItem('malaz_sync_meta',JSON.stringify(m))}",[K,d,sess(uid),meta]); g.reload(); g.wait_for_timeout(2500)

    for accept in (False,True):
        g=new([True,accept]); seed(g,data('STUDENT_A'),'userA'); writes.clear()
        g.evaluate("()=>{window.prompt=()=>'حذف'; window.malazDeleteAccount()}"); g.wait_for_timeout(3500)
        check('حساب محذوف: البيانات معلَّمة كمحذوفة', 'deleted:userA' in g.evaluate("()=>localStorage.malaz_sync_meta"))
        g.evaluate("s=>localStorage.setItem('malaz_sb_session',JSON.stringify(s))",sess('userB')); writes.clear(); g.reload(); g.wait_for_timeout(3000)
        leaked=any('STUDENT_A' in json.dumps(w) for _,w in writes)
        check('حساب محذوف: '+('النقل بعد الموافقة' if accept else 'لا رفع دون موافقة'), leaked==accept)

    def conflict(answers):
        cloud['userC']={"data":data('CLOUD_NEW'),"rev":5}; writes.clear()
        g=new(answers); seed(g,data('LOCAL_OLD'),'userC',{"owner":"userC","rev":2,"hash":"zzz"}); return g
    g=conflict([False,False]); g.wait_for_timeout(5000)
    check('تعارض + إلغاء مرتين: لا كتابة ولا تكرار للنافذة', not writes and len(g.msgs)==2 and 'LOCAL_OLD' in g.evaluate("k=>localStorage[k]",K))
    g=conflict([False,True])
    check('تعارض + رفع نسخة الجهاز: تُحفظ نسخة السحابة أولاً', len(writes)==1 and 'CLOUD_NEW' in (g.evaluate("()=>localStorage.getItem('malaz_cloud_before_overwrite')") or ''))
    g.wait_for_timeout(1000); g.answers=[True]; writes.clear()
    g.evaluate("()=>navigateTo('settingsPage')")
    check('زر استرجاع نسخة الحساب ظاهر', g.is_visible('#restoreCloudCopy'))
    g.click('#restoreCloudCopy'); g.wait_for_timeout(3500)
    check('الاسترجاع يعيد البيانات ويرفعها', 'CLOUD_NEW' in g.evaluate("k=>localStorage[k]",K) and any('CLOUD_NEW' in json.dumps(w) for _,w in writes))
    check('يمكن التراجع', 'LOCAL_OLD' in g.evaluate("()=>localStorage.malaz_cloud_before_overwrite"))
    cloud.clear()

    g=new(); seed(g,data('n'),'userD')
    g.evaluate("""async()=>{appData.attachments=[{id:'att_1',scope:'general',refId:'all',name:'a.txt',type:'text/plain',size:11}];saveData();
      await MalazPro.restoreAttachmentFiles({att_1:'data:text/plain;base64,'+btoa('FILECONTENT')})}""")
    backup=g.evaluate("()=>buildBackupJson()")
    check('النسخة تحوي محتوى المرفق', 'att_1' in json.loads(backup).get('_files',{}))
    g2=new(); seed(g2,data('other'),'userD2')
    g2.set_input_files('#backupFileInput',files=[{'name':'b.json','mimeType':'application/json','buffer':backup.encode()}]); g2.wait_for_timeout(2500)
    got=g2.evaluate("async()=>JSON.stringify(Object.values(await MalazPro.collectAttachmentFiles(multiData)))")
    check('الاستعادة على جهاز جديد تعيد الملف دون تحذير بصمة', 'RklMRUNPTlRFTlQ=' in got and not any('بصمة التحقق' in m for m in g2.msgs))

    g.evaluate("""async()=>{const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('malaz-pin-v1:ab:1379'));appData.appLock={enabled:true,salt:'ab',hash:[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('')};saveData()}""")
    vis="v=>{Object.defineProperty(document,'hidden',{value:v,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}"
    locked=lambda:g.evaluate("()=>document.getElementById('appPinLockOverlay').classList.contains('show')")
    g.evaluate(vis,True); g.evaluate(vis,False); check('خلفية قصيرة: لا قفل', not locked())
    g.evaluate(vis,True); g.evaluate("()=>{const n=Date.now;Date.now=()=>n()+31000}"); g.evaluate(vis,False); check('بعد 30 ثانية: يُقفل', locked())
    def pin(x):
        for c in x: g.evaluate("c=>MalazPro.onPinPadKey(c)",c)
        g.wait_for_timeout(150)
    for _ in range(5): pin('0000')
    pin('1379'); check('بعد 5 محاولات خاطئة: انتظار إلزامي', locked())
    g.evaluate("()=>{const n=Date.now;Date.now=()=>n()+31000}"); pin('1379'); check('بعد المهلة: الرمز الصحيح يفتح', not locked())

    g=new(); da=data('n'); da['accounts']['acc_1']['appLock']={'enabled':True,'salt':'ab','hash':'cd'}
    seed(g,da,'userA2',{"owner":"userA2","rev":1,"hash":"q"})
    g.evaluate("s=>{localStorage.setItem('malaz_app_lock',JSON.stringify({enabled:true,salt:'ab',hash:'cd'}));localStorage.setItem('malaz_sb_session',JSON.stringify(s))}",sess('userB2')); g.reload(); g.wait_for_timeout(3500)
    check('قفل PIN لا ينتقل إلى حساب آخر', not g.evaluate("()=>document.getElementById('appPinLockOverlay').classList.contains('show')") and not g.evaluate("()=>localStorage.malaz_app_lock"))
    check('قفل الحساب الأول محفوظ مع بياناته', 'appLock' in g.evaluate("()=>localStorage.malaz_stash_userA2"))

    link='#access_token=x.y.z&refresh_token=rt&type='
    for kind in ('signup','recovery'):
        g=new(); g.evaluate("()=>localStorage.clear()"); g.goto('about:blank'); g.goto(U+link+kind); g.wait_for_timeout(800)
        if kind=='recovery':
            g.fill('#authResetPw','abcdefgh12'); g.fill('#authResetPw2','abcdefgh12'); g.click('#authResetBtn'); g.wait_for_timeout(1000)
        check('رابط '+kind+' لا يفتح جلسة دخول', g.evaluate("()=>!localStorage.malaz_sb_session && document.documentElement.className.includes('auth-locked')"))

    bad="x');window.__pwn=1;('"
    g=new(); seed(g,data('n',bad),'userE'); g.evaluate("()=>navigateTo('studentsPage')"); g.wait_for_timeout(500)
    g.click('[onclick*="toggleStudentCard"]'); g.wait_for_timeout(300)
    check('معرّف خبيث لا يُنفَّذ', not g.evaluate("()=>window.__pwn===1"))
    check('المعرّف يصل للدالة كما هو', g.evaluate("id=>{let got;const o=window.toggleStudentCard;window.toggleStudentCard=x=>got=x;document.querySelector('[onclick*=\"toggleStudentCard\"]').click();window.toggleStudentCard=o;return got===id}",bad))
    check('لا أخطاء JavaScript', not errs)
    if errs: print(errs[:5])
print('FAILED:',fails); sys.exit(1 if fails else 0)
