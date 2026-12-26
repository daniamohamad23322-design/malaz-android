"""اختبار الميزات الاحترافية الجديدة لمنصة ملاذ المعلم:
- قواعد ProGuard/R8 وتسجيل الإضافات الأصلية (ApkShare + PrintHtml)
- نسخ أسماء الطلاب كاملة (مع بديل execCommand في WebView ومنع التكرار)
- الثيمات الستة + الوضع الليلي + أحجام الخط الثلاثة + theme-color
- هوية المعلم/المعلمة + أفاتار Inline SVG بلا ملامح وجه
- قفل PIN الاختياري (SHA-256 + Salt، بلا نص مكشوف)
- تصدير Excel للجدول + صور PNG عالية الدقة (خلفية بيضاء حتى بالوضع الليلي)
- رادار المتابعة الذكي + البحث السريع + مستويات الطلاب + التقرير الأسبوعي
- «أين وصلنا؟» في الجدول + نجم الأسبوع + الأدوات الصفية (القرعة/المؤقت) + التقويم + مركز الإشعارات
"""
import json, os, sys, threading, http.server, socketserver, functools, tempfile
from playwright.sync_api import sync_playwright
import openpyxl

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
WWW = os.path.join(ROOT, 'www')
PORT = 8796

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.TCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()

fails = 0
def check(name, cond, detail=''):
    global fails
    if not cond: fails += 1
    print(('PASS ' if cond else 'FAIL ') + name + (' — ' + str(detail)[:300] if detail and not cond else ''))

pg = open(os.path.join(ROOT, 'native', 'proguard-rules.pro'), encoding='utf-8').read()
sh = open(os.path.join(ROOT, 'native', 'setup.sh'), encoding='utf-8').read()
check('ProGuard: يحمي ApkSharePlugin وPrintHtmlPlugin وApkFileProvider',
      all(k in pg for k in ['ApkSharePlugin', 'ApkShareCore', 'ApkFileProvider', 'PrintHtmlPlugin', 'CapacitorPlugin', 'PluginMethod']))
check('setup.sh: يضيف قواعد ProGuard ويتحقق من تسجيل الإضافتين',
      'proguard-rules.pro' in sh and 'registerPlugin(ApkSharePlugin.class)' in sh and 'registerPlugin(PrintHtmlPlugin.class)' in sh)

SESSION = "{access_token:'a',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3600,email:'t@t.com',user_id:'u1'}"

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, accept_downloads=True, locale='ar')
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:200]))
    page.on('dialog', lambda d: d.accept())
    ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.fulfill(status=200, content_type='application/json', body='[]'))
    page.goto(f'http://127.0.0.1:{PORT}/index.html')
    data = page.evaluate("() => JSON.parse(JSON.stringify(defaultMultiData))")
    acc = data['accounts']['acc_1']
    acc['students'] = [
        {"id":"s1","name":"أحمد علي","gender":"male","father":"علي","mother":"منى","phone":"0999111222","health":"","status":"regular","level":"excellent","contactLog":[],"certificateCount":1,"certificatesLog":[]},
        {"id":"s2","name":"سارة خالد","gender":"female","father":"خالد","mother":"هدى","phone":"0999333444","health":"","status":"regular","level":"needs_support","contactLog":[],"certificateCount":0,"certificatesLog":[]},
        {"id":"s3","name":"أحمد علي","gender":"male","father":"علي","mother":"منى","phone":"","health":"","status":"regular","level":"average","contactLog":[],"certificateCount":0,"certificatesLog":[]}
    ]
    t1 = acc['semestersData']['1']
    t1['attendance'] = {
        "2026-12-20": {"s1":"present","s2":"absent","s3":"present"},
        "2026-12-21": {"s1":"present","s2":"absent","s3":"present"},
        "2026-12-22": {"s1":"present","s2":"absent","s3":"present"}
    }
    page.evaluate("([k,d]) => { localStorage.setItem(k, JSON.stringify(d)); localStorage.setItem('malaz_sb_session', JSON.stringify(" + SESSION + ")); }", ['myclass_multidata_malaz_v20', data])
    page.reload(); page.wait_for_timeout(1200)

    check('الثيم الافتراضي هو الزمردي (#1A7F73)', page.evaluate("document.documentElement.getAttribute('data-theme')") == 'emerald')
    for th in ['royal', 'violet', 'rose', 'amber', 'navy', 'emerald']:
        page.evaluate("t => MalazPro.setThemeColor(t)", th)
        check(f'تغيير الثيم إلى {th} يحدّث data-theme', page.evaluate("document.documentElement.getAttribute('data-theme')") == th)
    page.evaluate("MalazPro.setDarkMode(true)")
    check('الوضع الليلي يضبط data-mode=dark وtheme-color', page.evaluate("document.documentElement.getAttribute('data-mode') === 'dark' && document.querySelector('meta[name=\"theme-color\"]').content === '#0B1120'"))
    page.evaluate("MalazPro.setDarkMode(false)")
    page.evaluate("MalazPro.setFontSize('lg')")
    check('تغيير حجم الخط يضبط data-font-size=lg', page.evaluate("document.documentElement.getAttribute('data-font-size')") == 'lg')
    page.evaluate("MalazPro.setFontSize('md')")

    page.evaluate("MalazPro.setTeacherGender('female')")
    svg_f = page.evaluate("document.getElementById('welcomeAvatar').innerHTML")
    check('أفاتار المعلمة Inline SVG وبلا ملامح وجه', '<svg' in svg_f and 'أفاتار معلمة' in svg_f)
    check('المخاطبة المؤنثة في الترويسة', 'أهلاً بكِ' in page.evaluate("document.getElementById('welcomeTeacherText').textContent"))
    page.evaluate("MalazPro.setTeacherGender('male')")
    svg_m = page.evaluate("document.getElementById('welcomeAvatar').innerHTML")
    check('أفاتار المعلم Inline SVG متناسق', '<svg' in svg_m and 'أفاتار معلم' in svg_m)
    check('المخاطبة المذكرة في الترويسة', 'أهلاً بك،' in page.evaluate("document.getElementById('welcomeTeacherText').textContent"))

    page.evaluate("""() => {
      window.__copiedText = null;
      try { Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }); } catch(e){}
      document.execCommand = function(){ const ta = document.querySelector('textarea[readonly]'); window.__copiedText = ta ? ta.value : null; return true; };
    }""")
    res_copy = page.evaluate("() => MalazPro.copyAllStudentNames(true)")
    copied = page.evaluate("window.__copiedText")
    check('نسخ أسماء الطلاب يعمل ببديل WebView ويزيل التكرار ويحفظ كل الأسماء',
          res_copy.get('ok') is True and res_copy.get('count') == 2 and '1. أحمد علي' in copied and '2. سارة خالد' in copied, (res_copy, copied))

    page.evaluate("""async () => {
      MalazPro.openPinLockSettings();
      document.getElementById('pinLockNew').value = '4829';
      document.getElementById('pinLockConf').value = '4829';
      await MalazPro.saveAppPinLock();
    }""")
    lock_cfg = page.evaluate("appData.appLock")
    check('قفل PIN يُحفظ مجزّأً (SHA-256 + Salt) ولا يُخزّن كنص مكشوف',
          lock_cfg.get('enabled') is True and len(lock_cfg.get('hash', '')) >= 32 and '4829' not in json.dumps(lock_cfg))
    page.evaluate("MalazPro.showAppLockScreen()")
    check('شاشة قفل PIN تظهر عند القفل', page.evaluate("document.getElementById('appPinLockOverlay').classList.contains('show')"))
    page.evaluate("async () => { for(const d of ['4','8','2','9']) await MalazPro.onPinPadKey(d); }")
    page.wait_for_timeout(200)
    check('إدخال الرمز الصحيح يفتح التطبيق', not page.evaluate("document.getElementById('appPinLockOverlay').classList.contains('show')"))
    page.evaluate("async () => { MalazPro.openPinLockSettings(); document.getElementById('pinLockCur').value='4829'; await MalazPro.disableAppPinLock(); }")
    check('تعطيل قفل PIN يعمل', page.evaluate("appData.appLock.enabled === false"))

    alerts = page.evaluate("MalazPro.computeSmartRadarAlerts()")
    check('رادار المتابعة يكتشف غياب 3 أيام متتالية من البيانات الحقيقية', any('غياب 3 أيام متتالية' in a['title'] and 'سارة خالد' in a['title'] for a in alerts), alerts)
    page.evaluate("MalazPro.openQuickSearch(); MalazPro.renderQuickSearch('سارة')")
    check('البحث السريع يعرض نتائج فورية مع زر ملف الطالب', 'سارة خالد' in page.evaluate("document.getElementById('globalQuickSearchResults').innerText"))
    page.evaluate("closeModal('quickSearchModal')")
    page.evaluate("MalazPro.openStudentProfile('s2')")
    check('ملف الطالب يعرض التقرير الأسبوعي ورسوم التطور SVG', '<svg' in page.evaluate("document.getElementById('studentProfileBody').innerHTML"))
    page.evaluate("closeModal('studentProfileModal')")

    page.evaluate("MalazPro.openLessonProgress('الأحد', 0); document.getElementById('lpLastPage').value='45'; document.getElementById('lpLastLesson').value='الفاعل'; MalazPro.saveLessonProgress();")
    check('أين وصلنا: يحفظ آخر صفحة ودرس داخل appData', page.evaluate("appData.lessonProgress['الأحد_0'].lastPage === '45' && appData.lessonProgress['الأحد_0'].lastLesson === 'الفاعل'"))
    page.evaluate("navigateTo('classroomToolsPage')")
    w1 = page.evaluate("MalazPro.runSmartDraw('ctDrawWinnerBox')")
    check('القرعة الذكية تختار طالباً حقيقياً', w1 and w1.get('id') in ('s1', 's2', 's3'), w1)
    page.evaluate("navigateTo('academicCalendarPage'); document.getElementById('calEvDate').value='2026-12-28'; document.getElementById('calEvTitle').value='امتحان علوم'; MalazPro.addCalendarEvent();")
    check('التقويم الدراسي يحفظ الأحداث ويعرضها', any(e['title'] == 'امتحان علوم' for e in page.evaluate("appData.calendarEvents")))

    with page.expect_download(timeout=8000) as di:
        page.evaluate("MalazExport.schedule()")
    sched_path = os.path.join(tempfile.gettempdir(), di.value.suggested_filename)
    di.value.save_as(sched_path)
    wb = openpyxl.load_workbook(sched_path)
    check('تصدير الجدول الأسبوعي إلى XLSX حقيقي', wb.sheetnames == ['الجدول الأسبوعي'])

    page.evaluate("MalazPro.setDarkMode(true)")
    with page.expect_download(timeout=8000) as di2:
        page.evaluate("MalazExport.image('students')")
    png_path = os.path.join(tempfile.gettempdir(), di2.value.suggested_filename)
    di2.value.save_as(png_path)
    sig = open(png_path, 'rb').read(8)
    check('تصدير صورة PNG عالية الدقة في الوضع الليلي', sig == b'\x89PNG\r\n\x1a\n' and os.path.getsize(png_path) > 5000, os.path.getsize(png_path))


    # --- 9) بيانات التواصل المركزية («تواصل معنا» + «حول التطبيق» + Android) ---
    cfg_src = open(os.path.join(WWW, 'contact-config.js'), encoding='utf-8').read()
    check('contact-config.js لا يحتوي كلمات مرور أو مفاتيح وصول',
          not any(w in cfg_src.lower() for w in ['password', 'app_password', 'secret', 'api_key', 'smtp', 'token']))
    c_obj = page.evaluate("window.MALAZ_CONTACT")
    check('MALAZ_CONTACT يحوي البريد ورابط تلغرام الرسميين',
          c_obj.get('email') == 'Malaz.teacher2026@gmail.com' and c_obj.get('telegramUrl') == 'https://t.me/Teacher_Malaz', c_obj)
    check('قسم تواصل معنا موجود في الإعدادات مع روابط البريد وتلغرام',
          page.evaluate("document.getElementById('settingsContactEmailBtn').getAttribute('href').startsWith('mailto:Malaz.teacher2026@gmail.com') && document.getElementById('settingsContactTelegramBtn').getAttribute('href') === 'https://t.me/Teacher_Malaz'"))
    check('بيانات التواصل موجودة في نافذة حول التطبيق (developerModal)',
          page.evaluate("document.getElementById('aboutContactEmailBtn').getAttribute('href').startsWith('mailto:Malaz.teacher2026@gmail.com') && document.getElementById('aboutContactTelegramBtn').getAttribute('href') === 'https://t.me/Teacher_Malaz'"))
    check('setup.sh يضيف استعلامات mailto وhttps لـ AndroidManifest',
          'android:scheme="mailto"' in sh and 'android:scheme="https"' in sh)


    # --- 10) جاهزية الإصدار: رابط APK المباشر + تطابق الإصدار + ثبات appId + عمل التواصل + حفظ بيانات v42 ---
    vj = json.load(open(os.path.join(WWW, 'version.json'), encoding='utf-8'))
    av_src = open(os.path.join(WWW, 'app-version.js'), encoding='utf-8').read()
    sw_src = open(os.path.join(WWW, 'sw.js'), encoding='utf-8').read()
    cap_cfg = json.load(open(os.path.join(ROOT, 'capacitor.config.json'), encoding='utf-8'))
    yml_src = open(os.path.join(ROOT, '.github', 'workflows', 'build.yml'), encoding='utf-8').read()
    av_val = __import__('re').search(r"MALAZ_APP_VERSION = '([\d.]+)'", av_src).group(1)
    check('version.json خالٍ من الروابط والملاحظات التجريبية (USERNAME/REPO)',
          'USERNAME' not in vj['apkUrl'] and 'REPO' not in vj['apkUrl'] and 'اكتبي هنا' not in vj.get('notes', ''), vj)
    check('apkUrl يشير إلى ملف APK مباشر قابل للتنزيل (وليس صفحة عامة)',
          vj['apkUrl'].startswith('https://github.com/daniamohamad23322-design/malaz-android/releases/latest/download/') and vj['apkUrl'].endswith('.apk'), vj['apkUrl'])
    check('build.yml يرفع نفس اسم ملف APK الثابت في version.json',
          vj['apkUrl'].rsplit('/', 1)[-1] in yml_src)
    check('تطابق APP_VERSION وCACHE_NAME وversion.json',
          vj['version'] == av_val and f"'malaz-v{av_val}-" in sw_src, (av_val, vj['version']))
    check('appId محفوظ بلا تغيير (com.malaz.teacher.app)',
          cap_cfg.get('appId') == 'com.malaz.teacher.app', cap_cfg.get('appId'))
    page.evaluate("() => { window.__openedLinks = []; window.open = function(u){ window.__openedLinks.push(String(u)); return {}; }; }")
    mail_href = page.evaluate("MalazContact.openEmail()")
    tg_href = page.evaluate("MalazContact.openTelegram()")
    check('دالة مراسلة البريد تبني رابط mailto صحيح بالبريد الرسمي',
          mail_href.startswith('mailto:Malaz.teacher2026@gmail.com?subject='), mail_href)
    check('دالة تلغرام تفتح الرابط الرسمي مباشرة',
          tg_href == 'https://t.me/Teacher_Malaz' and page.evaluate("window.__openedLinks") == ['https://t.me/Teacher_Malaz'])
    legacy_v42 = page.evaluate("() => JSON.parse(JSON.stringify(defaultMultiData))")
    legacy_v42['schemaVersion'] = 21
    legacy_v42['accounts']['acc_1']['teacherName'] = 'أ. دانية — بيانات قديمة'
    legacy_v42['accounts']['acc_1']['students'] = [
        {"id":"old1","name":"طالب قديم محفوظ","gender":"male","father":"الأب","mother":"الأم","phone":"0999000111","health":"","status":"regular","contactLog":[],"certificateCount":2,"certificatesLog":[]}
    ]
    legacy_v42['accounts']['acc_1']['semestersData']['1']['attendance'] = {"2026-12-01": {"old1": "present"}}
    legacy_v42['accounts']['acc_1']['semestersData']['1']['exams'] = {"old1": {"math": 95}}
    page.evaluate("([k,d]) => localStorage.setItem(k, JSON.stringify(d))", ['myclass_multidata_malaz_v20', legacy_v42])
    page.reload(); page.wait_for_timeout(1000)
    preserved = page.evaluate("""() => ({
      teacher: appData.teacherName,
      stuCount: appData.students.length,
      stuName: appData.students[0] && appData.students[0].name,
      att: appData.semestersData['1'].attendance['2026-12-01'] && appData.semestersData['1'].attendance['2026-12-01']['old1'],
      math: appData.semestersData['1'].exams['old1'] && appData.semestersData['1'].exams['old1'].math,
      hasProPrefs: !!appData.uiPrefs
    })""")
    check('الترقية من v42 تحافظ على جميع البيانات القديمة كاملةً وتضيف الحقول الجديدة بأمان',
          preserved == {'teacher': 'أ. دانية — بيانات قديمة', 'stuCount': 1, 'stuName': 'طالب قديم محفوظ', 'att': 'present', 'math': 95, 'hasProPrefs': True}, preserved)


    # --- 11) اختبارات الإصلاحات الأربعة الجديدة (XSS المرفقات + MutationObserver + ألوان تحذير المزامنة + تلغرام WebView/المتصفح) ---

    # (أ) إصلاح XSS وعلامات الاقتباس في مرفقات الطالب (MalazPro.openStudentAttachments)
    xss_name = """طالب 'أب' "><img src=x onerror="window.__xssAtt=(window.__xssAtt||0)+1">"""
    page.evaluate("""(nm) => {
      window.__xssAtt = 0;
      appData.students.push({
        id: 's_xss', name: nm, gender: 'male', father: "الأب 'الأول'", mother: 'الأم',
        phone: '0999555666', health: '', status: 'regular', level: 'average',
        contactLog: [], certificateCount: 0, certificatesLog: []
      });
      saveData();
    }""", xss_name)
    page.evaluate("MalazPro.openStudentProfile('s_xss')")
    page.wait_for_timeout(150)
    att_btn_onclick = page.evaluate("""() => {
      const btn = Array.from(document.querySelectorAll('#studentProfileBody button')).find(b => b.textContent.includes('مرفقات الطالب'));
      return btn ? btn.getAttribute('onclick') : '';
    }""")
    check('مرفقات الطالب: زر onclick يمرّر معرّف الطالب فقط عبر MalazPro.openStudentAttachments(sid) دون دمج الاسم',
          att_btn_onclick == "MalazPro.openStudentAttachments('s_xss')", att_btn_onclick)
    page.locator('#studentProfileBody button:has-text("مرفقات الطالب")').click()
    page.wait_for_timeout(200)
    att_state = page.evaluate("""() => ({
      open: document.getElementById('attachmentsModal').classList.contains('show'),
      titleText: document.getElementById('attModalTitle').textContent,
      imgCount: document.getElementById('attModalTitle').querySelectorAll('img').length,
      xssCount: window.__xssAtt || 0
    })""")
    check('مرفقات الطالب: النقر يفتح attachmentsModal بأمان مع اسم يحوي علامات اقتباس وHTML/JS دون تنفيذ XSS',
          att_state['open'] is True and att_state['titleText'] == ('📎 مرفقات الطالب: ' + xss_name) and att_state['imgCount'] == 0 and att_state['xssCount'] == 0,
          att_state)
    page.evaluate("() => { closeModal('attachmentsModal'); closeModal('studentProfileModal'); appData.students = appData.students.filter(s => s.id !== 's_xss'); saveData(); }")

    # (ب) تحديث شريط حالة المزامنة وألوانه لحظياً عبر MutationObserver (دون إعادة تحميل) + لون تحذير التحديث (#D97706)
    page.evaluate("navigateTo('homePage')")
    page.wait_for_timeout(150)
    check('MutationObserver: عنصر #syncStatusText مربوط بالمراقب الحي (__mzObserved)',
          page.evaluate("document.getElementById('syncStatusText').__mzObserved === true"))
    sync_cases = [
        ('⏳ جارٍ الحفظ في حسابك…', 'rgb(217, 119, 6)', 'جارٍ الحفظ'),
        ('✏️ تعديلات بانتظار الرفع…', 'rgb(217, 119, 6)', 'بانتظار الرفع'),
        ('📴 لا يوجد اتصال — ستُرفع التعديلات تلقائياً لاحقاً', 'rgb(217, 119, 6)', 'لا يوجد اتصال'),
        ('⚠️ حدّثي التطبيق لمتابعة المزامنة', 'rgb(217, 119, 6)', 'حدّثي التطبيق'),
        ('⚠️ حدّث التطبيق لمتابعة المزامنة', 'rgb(217, 119, 6)', 'حدّث التطبيق'),
        ('⚠️ تعذّرت المزامنة، سنعيد المحاولة', 'rgb(220, 38, 38)', 'تعذّرت المزامنة'),
        ('⚠️ حجم البيانات كبير جداً للمزامنة', 'rgb(220, 38, 38)', 'كبير جداً'),
        ('☁️ تمت المزامنة', 'rgb(22, 163, 74)', 'تمت المزامنة'),
        ('—', 'rgb(22, 163, 74)', 'محفوظة على جهازك وجاهزة'),
    ]
    for status_txt, expected_rgb, expected_frag in sync_cases:
        page.evaluate("(t) => { document.getElementById('syncStatusText').textContent = t; }", status_txt)
        page.wait_for_timeout(80)
        bar_state = page.evaluate("""() => {
          const home = document.getElementById('homeSyncBarText');
          const dot = document.querySelector('.mz-sync-dot');
          return {
            text: home ? home.textContent : '',
            color: dot ? getComputedStyle(dot).backgroundColor : ''
          };
        }""")
        check(f'MutationObserver: الحالة «{status_txt[:26]}» تحدّث النص واللون لحظياً إلى {expected_rgb}',
              expected_frag in bar_state['text'] and bar_state['color'] == expected_rgb, bar_state)
    # التأكد أن تحديث لوحة الرئيسية لا يعيد اللون للأخضر عند وجود تحذير التحديث
    page.evaluate("() => { document.getElementById('syncStatusText').textContent = '⚠️ حدّثي التطبيق لمتابعة المزامنة'; MalazPro.refreshDashboard(); }")
    page.wait_for_timeout(80)
    warn_dot_after_refresh = page.evaluate("getComputedStyle(document.querySelector('.mz-sync-dot')).backgroundColor")
    check('refreshDashboard يحافظ على اللون البرتقالي (#D97706) لتحذير «⚠️ حدّثي التطبيق لمتابعة المزامنة»',
          warn_dot_after_refresh == 'rgb(217, 119, 6)', warn_dot_after_refresh)
    page.evaluate("() => { document.getElementById('syncStatusText').textContent = '☁️ تمت المزامنة'; }")

    # (ج) منع الفتح المزدوج لتلغرام في Android WebView مع بقاء البديل في المتصفح العادي
    page.evaluate("""() => {
      window.__origOpenTg = window.open;
      window.__origAnchorClickTg = HTMLAnchorElement.prototype.click;
      window.__origNativeTg = window.MALAZ_NATIVE;
      window.__tgOpenCalls = [];
      window.__tgAnchorClicks = [];
      window.__tgOpenReturn = null;
      window.open = function(u, t, f){
        window.__tgOpenCalls.push({ url: String(u), target: t, features: f });
        return window.__tgOpenReturn;
      };
      HTMLAnchorElement.prototype.click = function(){
        if(!this.id && this.href && this.href.indexOf('t.me/') !== -1){
          window.__tgAnchorClicks.push({ href: this.href, target: this.target, rel: this.rel });
          return;
        }
        return window.__origAnchorClickTg.apply(this, arguments);
      };
    }""")
    # 1) Android WebView: MALAZ_NATIVE = true وwindow.open يُرجع null -> فتح مرة واحدة فقط (0 نقرات احتياطية)
    page.evaluate("() => { window.MALAZ_NATIVE = true; window.__tgOpenReturn = null; window.__tgOpenCalls = []; window.__tgAnchorClicks = []; MalazContact.openTelegram(); }")
    tg_native = page.evaluate("() => ({ opens: window.__tgOpenCalls, anchors: window.__tgAnchorClicks })")
    check('تلغرام على Android WebView: لا يكرّر الفتح عند رجوع null من window.open (فتح واحد و0 نقرات احتياطية)',
          len(tg_native['opens']) == 1 and tg_native['opens'][0]['url'] == 'https://t.me/Teacher_Malaz' and len(tg_native['anchors']) == 0,
          tg_native)
    # 2) المتصفح العادي مع حجب النوافذ المنبثقة: MALAZ_NATIVE = false وwindow.open يُرجع null -> يعمل البديل <a> مرة واحدة
    page.evaluate("() => { window.MALAZ_NATIVE = false; window.__tgOpenReturn = null; window.__tgOpenCalls = []; window.__tgAnchorClicks = []; MalazContact.openTelegram(); }")
    tg_browser_blocked = page.evaluate("() => ({ opens: window.__tgOpenCalls, anchors: window.__tgAnchorClicks })")
    check('تلغرام على المتصفح العادي (حجب النوافذ): يستخدم بديل <a> مرة واحدة بـ noopener noreferrer',
          len(tg_browser_blocked['opens']) == 1 and len(tg_browser_blocked['anchors']) == 1 and tg_browser_blocked['anchors'][0]['href'] == 'https://t.me/Teacher_Malaz' and 'noopener' in tg_browser_blocked['anchors'][0]['rel'],
          tg_browser_blocked)
    # 3) المتصفح العادي مع نجاح window.open: يُرجع كائن نافذة -> لا يُشغّل بديل <a>
    page.evaluate("() => { window.MALAZ_NATIVE = false; window.__tgOpenReturn = { closed: false }; window.__tgOpenCalls = []; window.__tgAnchorClicks = []; MalazContact.openTelegram(); }")
    tg_browser_ok = page.evaluate("() => ({ opens: window.__tgOpenCalls, anchors: window.__tgAnchorClicks })")
    check('تلغرام على المتصفح العادي (نجاح window.open): يفتح مرة واحدة دون تشغيل بديل <a>',
          len(tg_browser_ok['opens']) == 1 and len(tg_browser_ok['anchors']) == 0,
          tg_browser_ok)
    # 4) النقر الفعلي على زري تلغرام في الإعدادات وحول التطبيق في وضع Android WebView
    tg_ui = page.evaluate("""() => {
      window.MALAZ_NATIVE = true; window.__tgOpenReturn = null;
      window.__tgOpenCalls = []; window.__tgAnchorClicks = [];
      navigateTo('settingsPage');
      const ev1 = new MouseEvent('click', { bubbles: true, cancelable: true });
      document.getElementById('settingsContactTelegramBtn').dispatchEvent(ev1);
      openModal('developerModal');
      const ev2 = new MouseEvent('click', { bubbles: true, cancelable: true });
      document.getElementById('aboutContactTelegramBtn').dispatchEvent(ev2);
      closeModal('developerModal');
      return {
        opens: window.__tgOpenCalls,
        anchors: window.__tgAnchorClicks,
        prevented1: ev1.defaultPrevented,
        prevented2: ev2.defaultPrevented
      };
    }""")
    check('أزرار تلغرام في الإعدادات وحول التطبيق: تمنع التنقل الافتراضي وتفتح الرابط مرة واحدة فقط في Android WebView',
          tg_ui['prevented1'] is True and tg_ui['prevented2'] is True and len(tg_ui['opens']) == 2 and all(x['url'] == 'https://t.me/Teacher_Malaz' for x in tg_ui['opens']) and len(tg_ui['anchors']) == 0,
          tg_ui)
    page.evaluate("""() => {
      window.open = window.__origOpenTg;
      HTMLAnchorElement.prototype.click = window.__origAnchorClickTg;
      if(window.__origNativeTg === undefined) delete window.MALAZ_NATIVE;
      else window.MALAZ_NATIVE = window.__origNativeTg;
    }""")

    check('لا أخطاء JavaScript في جميع الميزات الجديدة', not errs, errs)
    b.close()

srv.shutdown()
print('FAILED:', fails)
sys.exit(1 if fails else 0)
