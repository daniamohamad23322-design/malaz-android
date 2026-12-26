"""ترقية فوق نسخة أقدم على نفس الأصل: البيانات والمرفقات والإعدادات تبقى. الاستخدام: python3 tests/upgrade_retention.py <مجلد www القديم>"""
import os,sys,json,time,shutil,tempfile,threading,functools,http.server,socketserver
from playwright.sync_api import sync_playwright
NEW=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','www'); OLD=sys.argv[1]
live=tempfile.mkdtemp()+'/www'; shutil.copytree(OLD,live)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
socketserver.TCPServer.allow_reuse_address=True
srv=socketserver.TCPServer(('127.0.0.1',8898),functools.partial(Q,directory=live)); threading.Thread(target=srv.serve_forever,daemon=True).start()
fails=0
def check(n,c):
    global fails
    fails+=not c; print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    c=p.chromium.launch().new_context(service_workers='block')
    c.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.fulfill(status=200,content_type='application/json',body='[]'))
    g=c.new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); g.on('dialog',lambda d:d.dismiss())
    U='http://127.0.0.1:8898/index.html'; g.goto(U); g.wait_for_timeout(500)
    g.evaluate("s=>localStorage.setItem('malaz_sb_session',JSON.stringify(s))",{"access_token":"a","refresh_token":"r","expires_at":int(time.time())+3600,"email":"t@t.com","uid":"u1"})
    g.reload(); g.wait_for_timeout(1500)
    g.evaluate("""()=>{appData.isDemo=false;appData.students=[{id:'s1',name:'طالب الترقية',gender:'male',father:'x',status:'regular',contactLog:[],certificatesLog:[],certificateCount:0}];
      appData.attachments=[{id:'att_9',scope:'general',refId:'all',name:'a.txt',size:4}];saveData();MalazPro.setThemeColor('violet');
      return new Promise(r=>{const q=indexedDB.open('malaz_attachments_db',1);q.onupgradeneeded=()=>q.result.createObjectStore('files',{keyPath:'id'});q.onsuccess=()=>{const t=q.result.transaction('files','readwrite');t.objectStore('files').put({id:'att_9',blob:new Blob(['KEEP'])});t.oncomplete=r}})}""")
    shutil.rmtree(live); shutil.copytree(NEW,live); g.reload(); g.wait_for_timeout(2500)
    check('الطلاب باقون', g.evaluate("()=>appData.students.map(s=>s.name).join()")=='طالب الترقية')
    check('اللون المختار باقٍ', g.evaluate("()=>document.documentElement.getAttribute('data-theme')")=='violet')
    check('المرفق ومحتواه باقيان', g.evaluate("async()=>{const f=await MalazPro.collectAttachmentFiles(multiData);return atob(f.att_9.split(',')[1])}")=='KEEP')
    check('الجلسة باقية', bool(g.evaluate("()=>localStorage.malaz_sb_session")))
    check('لا أخطاء JavaScript', not errs)
print('FAILED:',fails); sys.exit(1 if fails else 0)
