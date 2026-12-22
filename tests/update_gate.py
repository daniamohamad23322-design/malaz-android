"""اختبار نظام التحديث الآمن: قفل «تحديث الآن» قبل النسخ، «ذكّرني لاحقاً»، العمل دون إنترنت،
ومسار تحديث حقيقي بالـ Service Worker من إصدار إلى أحدث (على نسخة مؤقتة من www)."""
import json, os, re, shutil, sys, tempfile, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); PORT = 8791
TMP = tempfile.mkdtemp(); WWW = os.path.join(TMP, 'www')
shutil.copytree(os.path.join(HERE, '..', 'www'), WWW)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/index.html'
fails = 0
def check(name, cond, detail=''):
    global fails
    if not cond: fails += 1
    print(('PASS ' if cond else 'FAIL ') + name + (' — ' + str(detail)[:300] if detail and not cond else ''))

def rd(n): return open(os.path.join(WWW, n), encoding='utf-8').read()
def wr(n, s): open(os.path.join(WWW, n), 'w', encoding='utf-8').write(s)
def release(v, **extra):
    wr('version.json', json.dumps(dict({"version": v, "apkUrl": "https://example.com/app.apk", "requireBackup": True, "notes": "جديد", "remindAfterHours": 24}, **extra), ensure_ascii=False))

CUR = re.search(r"MALAZ_APP_VERSION = '([\d.]+)'", rd('app-version.js')).group(1)
NEW = str(int(CUR) + 1)
check('الاتساق: CACHE_NAME يطابق APP_VERSION', f"'malaz-v{CUR}-" in rd('sw.js'))
check('الاتساق: version.json الحالي لا يعلن تحديثاً', json.loads(rd('version.json'))['version'] == CUR)
check('SW: لا skipWaiting عند التثبيت', 'skipWaiting' not in re.search(r"addEventListener\('install'.*?\n}\);", rd('sw.js'), re.S).group(0))

# محاكاة Capacitor: المشاركة تُلغى أو تنجح بحسب __shareMode
STUB = """
window.__shareMode='cancel'; window.__opened=[];
window.open=function(u){ window.__opened.push(u); };
window.Capacitor={ isNativePlatform:function(){return true;}, getPlatform:function(){return 'android';}, registerPlugin:function(n){
  if(n==='Filesystem') return { writeFile:function(){return Promise.resolve({uri:'x'});}, rmdir:function(){return Promise.resolve();} };
  if(n==='Share') return { share:function(){ return window.__shareMode==='ok' ? Promise.resolve({}) : Promise.reject(new Error('Share canceled')); } };
  return {};
} };
"""
SESSION = "{access_token:'a',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3600,email:'t@t.com'}"

def open_app(b, native=False, errs=None):
    ctx = b.new_context(viewport={'width':390,'height':844}, accept_downloads=True)
    def route(r):
        u = r.request.url
        if u.startswith('http://127.0.0.1'): return r.continue_()
        if 'version.json' in u: return r.fulfill(status=200, content_type='application/json', body=rd('version.json'), headers={'Access-Control-Allow-Origin': '*'})
        return r.fulfill(status=200, content_type='application/json', body='[]', headers={'Access-Control-Allow-Origin': '*'})
    ctx.route('**/*', route)
    if native: ctx.add_init_script(STUB)
    page = ctx.new_page(); page.on('dialog', lambda d: d.accept())
    if errs is not None: page.on('pageerror', lambda e: errs.append(str(e)[:200]))
    page.goto(BASE)
    page.evaluate("localStorage.setItem('malaz_sb_session', JSON.stringify(" + SESSION + "))")
    page.reload(); page.wait_for_timeout(1500)
    return ctx, page

shown = "document.getElementById('updateModal').classList.contains('show')"
locked = "document.getElementById('updateNowBtn').disabled"
def wait_modal(page):
    page.wait_for_function(shown, timeout=8000); page.wait_for_timeout(400)

errs = []
with sync_playwright() as p:
    b = p.chromium.launch()

    # ---------- لا إشعار لنفس الإصدار ----------
    ctx, page = open_app(b, errs=errs); page.wait_for_timeout(3000)
    check('نفس الإصدار: لا تظهر النافذة', not page.evaluate(shown))
    ctx.close()

    # ---------- الويب: القفل ثم الفتح، ثم التأجيل ----------
    release(NEW)
    ctx, page = open_app(b, errs=errs); wait_modal(page)
    check('إصدار أحدث: تظهر النافذة', page.evaluate(shown))
    check('قبل النسخ: «تحديث الآن» مقفل', page.evaluate(locked))
    with page.expect_download() as d: page.click('#updateBackupBtn')
    data = json.load(open(d.value.path(), encoding='utf-8'))
    page.wait_for_timeout(500)
    check('النسخ: نُزّل ملف النسخة الاحتياطية الحقيقي', data.get('_meta', {}).get('app') == 'malaz-teacher')
    check('بعد النسخ: «تحديث الآن» مفتوح', not page.evaluate(locked))
    page.click('#updateLaterBtn')
    until = page.evaluate("Number(localStorage.getItem('malaz_update_snooze_until')) - Date.now()")
    check('ذكّرني لاحقاً: تُغلق وتحفظ 24 ساعة', not page.evaluate(shown) and 23.9*3600e3 < until <= 24*3600e3, until)
    page.reload(); page.wait_for_timeout(3500)
    check('أثناء التأجيل: لا تظهر', not page.evaluate(shown))
    page.evaluate("localStorage.setItem('malaz_update_snooze_until', String(Date.now() - 1000))")
    page.reload(); wait_modal(page)
    check('بعد انتهاء المدة: تظهر ومقفلة من جديد', page.evaluate(shown) and page.evaluate(locked))
    ctx.close()

    # ---------- الأندرويد ----------
    ctx, page = open_app(b, native=True, errs=errs); wait_modal(page)
    page.click('#updateBackupBtn'); page.wait_for_timeout(800)
    check('أندرويد: إلغاء المشاركة يُبقي الزر مقفلاً', page.evaluate(locked))
    page.evaluate("window.__shareMode='ok'"); page.click('#updateBackupBtn'); page.wait_for_timeout(800)
    check('أندرويد: نجاح المشاركة يفتح الزر', not page.evaluate(locked))
    page.click('#updateNowBtn')
    check('أندرويد: «تحديث الآن» يفتح apkUrl', page.evaluate("window.__opened") == ['https://example.com/app.apk'])
    ctx.close()

    # ---------- دون إنترنت / ملف تالف: صمت ----------
    wr('version.json', '<html>not json')
    ctx, page = open_app(b, errs=errs); page.wait_for_timeout(3000)
    check('ملف تالف: لا نافذة', not page.evaluate(shown))
    ctx.set_offline(True); page.evaluate("MalazUpdate.check(false)"); page.wait_for_timeout(500)
    check('دون إنترنت: لا نافذة', not page.evaluate(shown))
    ctx.close()

    # ---------- تحديث حقيقي: الإصدار الحالي ← التالي ----------
    release(CUR)
    ctx, page = open_app(b, errs=errs)
    page.evaluate("navigator.serviceWorker.ready.then(() => 1)"); page.reload(); page.wait_for_timeout(1500)
    # ننشر الإصدار الجديد على الخادم
    wr('app-version.js', rd('app-version.js').replace(f"MALAZ_APP_VERSION = '{CUR}'", f"MALAZ_APP_VERSION = '{NEW}'"))
    wr('sw.js', rd('sw.js').replace(f"'malaz-v{CUR}-", f"'malaz-v{NEW}-"))
    release(NEW)
    ver = "window.MALAZ_APP_VERSION"
    page.evaluate("navigator.serviceWorker.getRegistration().then(r => r.update())")
    page.wait_for_function("navigator.serviceWorker.getRegistration().then(r => !!r.waiting)", timeout=10000)
    page.reload(); wait_modal(page)
    check('نشر جديد: ينتظر، والصفحة ما زالت القديمة', page.evaluate(ver) == CUR, page.evaluate(ver))
    # إغلاق التطبيق وفتحه: المتصفح قد يفعّل الجديد وحده، ويجب أن يبقى المحتوى قديماً
    page.close(); page = ctx.new_page(); page.on('dialog', lambda d: d.accept()); page.on('pageerror', lambda e: errs.append(str(e)[:200]))
    page.wait_for_timeout(1000); page.goto(BASE); wait_modal(page)
    check('بعد إغلاق التطبيق وفتحه دون موافقة: ما زال القديم', page.evaluate(ver) == CUR, page.evaluate(ver))
    ctx.set_offline(True); page.reload(); page.wait_for_timeout(1500)
    check('دون إنترنت: التطبيق يعمل من الكاش', page.evaluate(ver) == CUR)
    ctx.set_offline(False); page.reload(); wait_modal(page)
    with page.expect_download(): page.click('#updateBackupBtn')
    page.wait_for_timeout(500)
    with page.expect_navigation(timeout=20000): page.click('#updateNowBtn')
    page.wait_for_timeout(3000)
    check('بعد النسخ و«تحديث الآن»: الإصدار الجديد', page.evaluate(ver) == NEW, page.evaluate(ver))
    check('بعد التحديث: لا تظهر النافذة', not page.evaluate(shown))
    keys = page.evaluate("caches.keys()")
    check('بعد التحديث: حُذف الكاش القديم', not any(k.startswith(f'malaz-v{CUR}-') for k in keys), keys)
    ctx.close(); b.close()

check('لا أخطاء JavaScript', not errs, errs)
srv.shutdown(); shutil.rmtree(TMP)
print('FAILED:', fails); sys.exit(1 if fails else 0)
