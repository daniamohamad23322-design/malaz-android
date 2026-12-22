"""اختبار جولة 2026-12-01 (ب): علامة «تم الإرسال» + معاينة الرسالة + تراجع الحذف + تذكير النسخ + الخصوصية + متابعة التلاميذ + تحسينات الإضبارة.
Chromium حقيقي مع محاكاة Supabase؛ window.open مُعترَض (لا يُفتح واتساب)."""
import json, sys, threading, http.server, socketserver, functools, os
from playwright.sync_api import sync_playwright

WWW = os.path.join(os.path.dirname(__file__), '..', 'www')
PORT = 8795
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.TCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
GROUP = 'https://chat.whatsapp.com/AbCdEf123456'
results = []
def check(name, cond, extra=''):
    results.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name + ('' if cond else f'  -> {extra}'))

def run():
    errors, dialogs = [], []
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar')
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)[:200]))
        page.on('dialog', lambda d: (dialogs.append(d.message), d.dismiss()))
        def route(r):
            u = r.request.url
            if 'supabase.co' in u:
                if '/auth/v1/token' in u:
                    return r.fulfill(status=200, content_type='application/json', body=json.dumps({"access_token": "a", "refresh_token": "r", "expires_in": 3600, "token_type": "bearer", "user": {"id": "u1", "email": "t@t.com"}}))
                return r.fulfill(status=200 if r.request.method == 'GET' else 201, content_type='application/json', body='[]')
            if u.startswith('http://127.0.0.1'): return r.continue_()
            return r.abort()
        ctx.route('**/*', route)
        page.goto(f'http://127.0.0.1:{PORT}/index.html')
        data = page.evaluate("() => JSON.parse(JSON.stringify(defaultMultiData))")
        acc = data['accounts']['acc_1']
        acc['students'] = [{"id": str(i), "name": f"تلميذ{i}", "gender": "male", "father": f"الأب{i}", "mother": f"الأم{i}",
                            "phone": "0999123456", "health": "حساسية", "status": "regular", "contactLog": [], "certificateCount": 0, "certificatesLog": []} for i in range(1, 4)]
        page.evaluate("""([k,d]) => { localStorage.setItem(k, JSON.stringify(d));
            localStorage.setItem('malaz_sb_session', JSON.stringify({access_token:'a',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3600,email:'t@t.com',user_id:'u1'})); }""",
            ['myclass_multidata_malaz_v20', data])
        page.reload(); page.wait_for_timeout(1500)
        page.evaluate("""() => { window.__opened = []; window.__copied = null;
            window.open = function(u){ window.__opened.push(String(u)); return null; };
            document.execCommand = function(){ const t = document.querySelector('textarea[readonly]'); window.__copied = t ? t.value : null; return true; }; }""")
        ev = page.evaluate
        def reset(): ev("() => { __opened = []; __copied = null; }")
        def opened(): return ev("() => __opened")
        def modal_open(): return ev("() => document.getElementById('waPreviewModal').classList.contains('show')")

        # ===== 1+2. المعاينة وعلامة الإرسال (فردي)
        check('المعاينة مفعّلة افتراضياً', ev("() => waPreviewEnabled()") is True)
        ev("() => waSend('نص أصلي', '963999123456', 'behavior', '1')")
        check('الإرسال الفردي يفتح نافذة المعاينة ولا يفتح واتساب بعد', modal_open() and opened() == [], opened())
        check('النافذة تعرض النص كاملاً', page.input_value('#waPreviewText') == 'نص أصلي')
        page.fill('#waPreviewText', 'نص أصلي\nجملة مضافة')
        page.click('#waPreviewGo')
        o = opened()
        check('النص المعدَّل هو المُرسَل مع رقم ولي الأمر', len(o) == 1 and o[0].startswith('https://wa.me/963999123456?text=') and 'جملة' in __import__('urllib.parse').parse.unquote(o[0]), o)
        check('النافذة تُغلق بعد الإرسال', not modal_open())
        check('علامة ✓ تُسجَّل لهذا التلميذ في هذا القسم', ev("() => waIsSent('behavior','1')") is True)
        check('لا علامة لتلميذ آخر', ev("() => waIsSent('behavior','2')") is False)
        check('لا علامة لقسم آخر لنفس التلميذ', ev("() => waIsSent('spelling','1')") is False)
        ev("() => waSend('نص آخر','963999123456','behavior','2')"); reset()
        page.click('#waPreviewText ~ button.btn-outline')  # إلغاء
        check('الإلغاء لا يفتح شيئاً ولا يسجّل علامة', opened() == [] and ev("() => waIsSent('behavior','2')") is False and not modal_open())
        ev("() => waSend('فارغ','','behavior','3')"); page.fill('#waPreviewText', '   '); page.click('#waPreviewGo')
        check('نص فارغ لا يُرسل', opened() == [] and modal_open())
        page.click('#waPreviewText ~ button.btn-outline')
        ev("() => waSend('بلا رقم','','fund','3')"); page.click('#waPreviewGo')
        o = opened()
        check('بلا رقم: يُفتح واتساب لاختيار جهة الاتصال', len(o) == 1 and o[0].startswith('https://wa.me/?text='), o)
        # يوم جديد يصفّر العلامات
        ev("() => { appData.waSent.date = '2000-01-01'; }")
        check('علامات يوم قديم لا تُحتسب (تتجدّد يومياً)', ev("() => waIsSent('behavior','1')") is False)
        ev("() => waMarkSent('behavior','1')")
        check('أول إرسال في يوم جديد يبدأ سجلاً جديداً بتاريخ اليوم', ev("() => appData.waSent.date === formatDateLocal(new Date()) && Object.keys(appData.waSent.map).length === 1"))

        # تعطيل المعاينة
        ev("() => { appData.waPreview = false; }"); reset()
        ev("() => waSend('مباشر','963999123456','quran','1')")
        check('بدون معاينة: يُرسل مباشرة ويسجّل العلامة', len(opened()) == 1 and ev("() => waIsSent('quran','1')") is True and not modal_open())
        ev("() => { appData.waPreview = true; }")

        # ===== المجموعة
        ev("() => { appData.waGroups = {mode:'group', links:{default:'%s'}}; }" % GROUP); reset()
        ev("() => sendToWaGroup('رسالة المجموعة', 'attendance')")
        check('المجموعة: تُفتح المعاينة أولاً', modal_open() and opened() == [])
        check('زر المجموعة: «نسخ وفتح المجموعة»', 'نسخ وفتح المجموعة' in page.inner_text('#waPreviewGo'), page.inner_text('#waPreviewGo'))
        page.fill('#waPreviewText', 'رسالة المجموعة + جملة')
        page.click('#waPreviewGo')
        check('المجموعة: ينسخ النص المعدَّل ثم يفتح الرابط', ev("() => __copied") == 'رسالة المجموعة + جملة' and opened() == [GROUP], (ev("() => __copied"), opened()))
        ev("() => { appData.waGroups = {mode:'copy', links:{}}; }"); reset()
        ev("() => sendToWaGroup('نسخ فقط','fund')")
        check('وضع النسخ: الزر «نسخ»', page.inner_text('#waPreviewGo').strip() == '📋 نسخ')
        page.click('#waPreviewGo')
        check('وضع النسخ: ينسخ ولا يفتح شيئاً', ev("() => __copied") == 'نسخ فقط' and opened() == [])
        ev("() => { appData.waGroups = {mode:'group', links:{}}; }")

        # ===== القائمة الجماعية
        ev("() => { appData.waSent = null; }")
        ev("() => { navigateTo('behaviorPage'); openBulkSend('behavior'); }")
        btns = page.locator('#bulkSendList [data-wabtn]')
        check('قائمة الإرسال الجماعي: 3 أزرار وبلا علامات', btns.count() == 3 and page.locator('#bulkSendList .wa-tick:visible').count() == 0)
        btns.nth(0).click(); check('الضغط يفتح المعاينة', modal_open())
        page.click('#waPreviewGo'); page.wait_for_timeout(100)
        check('بعد الإرسال تظهر ✓ بجانب التلميذ الأول فقط', page.locator('#bulkSendList .wa-tick:visible').count() == 1 and 'تلميذ1' in page.locator('#bulkSendList .list-item').nth(0).inner_text())
        check('زر من أُرسل له يصبح «إعادة»', '🔁' in btns.nth(0).inner_text() and '📲' in btns.nth(1).inner_text())
        page.evaluate("() => closeModal('bulkSendModal')")
        ev("() => openBulkSend('behavior')")
        check('إعادة فتح القائمة تحافظ على ✓ (محفوظة)', page.locator('#bulkSendList .wa-tick:visible').count() == 1)
        saved = ev("() => JSON.parse(localStorage.getItem('myclass_multidata_malaz_v20'))")
        check('العلامات محفوظة في التخزين', 'waSent' in json.dumps(saved, ensure_ascii=False))
        page.evaluate("() => closeModal('bulkSendModal')")

        # ===== الإرسال الجماعي للتقرير الشامل
        ev("() => { appData.waSent = null; }"); reset()
        ev("() => openBulkSendModal()")
        check('التقرير الشامل: 3 في الطابور', ev("() => bulkSendQueue.length") == 3)
        page.click('#bulkSendReportModal button.btn-whatsapp')
        check('المعاينة تُفتح ولا يتقدّم الطابور قبل التأكيد', modal_open() and ev("() => bulkSendIndex") == 0)
        page.click('#waPreviewText ~ button.btn-outline')
        check('الإلغاء لا يُقدّم الطابور ولا يسجّل', ev("() => bulkSendIndex") == 0 and ev("() => waIsSent('comprehensive','1')") is False)
        page.click('#bulkSendReportModal button.btn-whatsapp'); page.click('#waPreviewGo')
        check('بعد الإرسال يتقدّم الطابور ويُسجَّل', ev("() => bulkSendIndex") == 1 and ev("() => waIsSent('comprehensive','1')") is True)
        page.evaluate("() => closeModal('bulkSendReportModal')")
        ev("() => openBulkSendModal()")
        check('إعادة فتح الجماعي تتخطّى من أُرسل له (2 فقط)', ev("() => bulkSendQueue.length") == 2 and 'تخطّينا 1' in page.inner_text('#bulkSendProgress'), page.inner_text('#bulkSendProgress'))
        page.evaluate("() => closeModal('bulkSendReportModal')")
        ev("() => { waMarkSent('comprehensive','2'); waMarkSent('comprehensive','3'); }"); dialogs.clear()
        ev("() => openBulkSendModal()")
        check('إن أُرسل للجميع يُسأل قبل إعادة الإرسال', any('إعادة' in d for d in dialogs), dialogs)

        # ===== تراجع الحذف
        ev("() => { navigateTo('studentsPage'); }")
        ev("() => { const t = getCurTermData(); t.attendance['2026-01-05'] = {'2':'absent'}; saveData(); }")
        dialogs.clear()
        ev("() => removeStudent('2')")
        check('الحذف بلا نافذة تأكيد', dialogs == [], dialogs)
        check('التلميذ اختفى من القائمة', ev("() => appData.students.map(s=>s.id).join()") == '1,3')
        check('شريط التراجع ظاهر', page.locator('#undoBar.show').count() == 1 and 'تلميذ2' in page.inner_text('#undoBarText'))
        page.click('#undoBar button')
        check('التراجع يعيده في مكانه الأصلي', ev("() => appData.students.map(s=>s.id).join()") == '1,2,3')
        check('سجلات التلميذ كاملة بعد التراجع', ev("() => getCurTermData().attendance['2026-01-05']['2']") == 'absent')
        check('الشريط يختفي بعد التراجع', page.locator('#undoBar.show').count() == 0)
        check('البطاقة عادت للقائمة', page.locator('#studentsListContainer .stu-collapsible').count() == 3)
        ev("() => { removeStudent('1'); removeStudent('3'); }")
        page.click('#undoBar button')
        check('حذفان متتاليان: التراجع الأول يعيد الأحدث', ev("() => appData.students.map(s=>s.id).join()") == '2,3')
        page.click('#undoBar button')
        check('والثاني يعيد السابق في موضعه', ev("() => appData.students.map(s=>s.id).join()") == '1,2,3')
        ev("() => removeStudent('3')")
        page.wait_for_timeout(8400)
        check('بعد انتهاء المهلة يختفي الشريط', page.locator('#undoBar.show').count() == 0)
        ev("() => undoRemoveStudent()")
        check('وبعد المهلة لا تراجع (حذف نهائي)', ev("() => appData.students.map(s=>s.id).join()") == '1,2')
        ev("() => { appData.students.push({id:'3',name:'تلميذ3',gender:'male',father:'الأب3',mother:'الأم3',phone:'0999123456',health:'حساسية',status:'regular',contactLog:[],certificateCount:0,certificatesLog:[]}); saveData(); renderStudents(); }")

        # ===== النسخة الاحتياطية
        ev("() => { appData.lastBackupDate = '2020-01-01T00:00:00.000Z'; window.__shareMode='abort'; window.__sharedFiles=0;"
           " navigator.canShare = () => true;"
           " navigator.share = (d) => { __sharedFiles++; return __shareMode==='abort' ? Promise.reject(Object.assign(new Error('x'),{name:'AbortError'})) : Promise.resolve(); }; }")
        ev("async () => { await shareBackupFile(); }")
        check('إلغاء نافذة المشاركة لا يُعدّ نسخة (التاريخ لم يتغيّر)', ev("() => appData.lastBackupDate") == '2020-01-01T00:00:00.000Z', ev("() => appData.lastBackupDate"))
        ev("() => { __shareMode='ok'; }")
        ev("async () => { await shareBackupFile(); }")
        check('نجاح المشاركة يسجّل تاريخ اليوم', ev("() => appData.lastBackupDate").startswith(ev("() => new Date().toISOString().slice(0,10)")))
        check('زر التذكير يشارك الملف (ليس تنزيلاً فقط)', 'shareBackupFile' in ev("() => document.getElementById('backupReminderBanner').innerHTML") and 'shareBackupFile' in ev("() => document.getElementById('backupReminderModal').innerHTML"))
        ev("() => { appData.lastBackupDate = '2020-01-01T00:00:00.000Z'; localStorage.removeItem('malaz_snooze_backup_until'); sessionStorage.clear(); navigateTo('homePage'); checkBackupReminder(); }")
        check('التذكير يظهر بعد أكثر من 7 أيام', page.evaluate("() => getComputedStyle(document.getElementById('backupReminderBanner')).display") == 'flex')

        # ===== الخصوصية
        ev("() => { navigateTo('studentsPage'); toggleAllStudentCards(true); }")
        blur = lambda sel: ev("s => getComputedStyle(document.querySelector(s)).filter", sel)
        check('الخصوصية متوقفة: لا طمس', 'blur' not in blur('.stu-body .meta-item.pv'))
        ev("() => togglePrivacyMode(true)")
        check('الخصوصية: تُطمس الهواتف وأسماء الأهل', all('blur' in ev("() => [...document.querySelectorAll('.stu-body .meta-item.pv')].map(e=>getComputedStyle(e).filter)[%d]" % i) for i in range(3)))
        check('الخصوصية: تُطمس الملاحظات الصحية', 'blur' in blur('.stu-body .pv[style*="B91C1C"]'))
        check('الخصوصية: اسم التلميذ يبقى واضحاً', 'blur' not in blur('.stu-name'))
        ev("() => navigateTo('homePage'); renderHealthAlertCard();")
        check('الخصوصية: بطاقة التنبيه الصحي مطموسة', 'blur' in blur('#healthAlertNamesText'))
        check('زر الإيقاف العائم ظاهر', ev("() => getComputedStyle(document.getElementById('privacyPill')).display") == 'block')
        check('الحالة تُحفظ للجهاز', ev("() => localStorage.getItem('malaz_privacy')") == '1')
        page.reload(); page.wait_for_timeout(1200)
        check('بعد إعادة التحميل الوضع يبقى مفعّلاً', ev("() => document.body.classList.contains('privacy-on')") is True)
        ev("() => togglePrivacyMode(false)")
        check('الإيقاف يزيل الطمس', ev("() => !document.body.classList.contains('privacy-on')") is True and ev("() => localStorage.getItem('malaz_privacy')") == '0')
        page.evaluate("""() => { window.open = function(u){ window.__opened.push(String(u)); return null; }; }""") if False else None

        # ===== متابعة التلاميذ
        ev("""() => { window.__opened = []; window.open = function(u){ window.__opened.push(String(u)); return null; };
            const now = new Date(), y = now.getFullYear(), m = String(now.getMonth()+1).padStart(2,'0');
            const t = getCurTermData();
            ['01','02','03'].forEach(d => { t.attendance[`${y}-${m}-${d}`] = Object.assign(t.attendance[`${y}-${m}-${d}`]||{}, {'1':'absent'}); });
            t.quizzes = { first: {'2': {math: 18, science: 12}}, second: {'2': {math: 10, science: 11}} };
            t.behaviorWeeklyArchive = { previous: {'الأحد': {'3': 90}, 'الاثنين': {'3': 100}}, current: {'الأحد': {'3': 60}} };
            invalidateAbsenceCache(); saveData(); }""")
        lst = ev("() => computeFollowUpList().map(x => ({id:x.s.id, kinds:x.reasons.map(r=>r.k)}))")
        d = {x['id']: x['kinds'] for x in lst}
        check('غياب 3 أيام بدون عذر يُدرج التلميذ', d.get('1') == ['absence'], lst)
        check('انخفاض مذاكرة الرياضيات 18→10 يُدرج التلميذ (والعلوم 12→11 لا)', d.get('2') == ['quiz'], lst)
        check('انخفاض السلوك 95→60 يُدرج التلميذ', d.get('3') == ['behavior'], lst)
        ev("() => navigateTo('followUpPage')")
        check('الشاشة تعرض 3 بطاقات بأسبابها', page.locator('#followUpList .student-card-details').count() == 3 and '18 إلى 10' in page.inner_text('#followUpList'), page.inner_text('#followUpList')[:200])
        page.locator('#followUpList .btn-whatsapp').nth(0).click()
        txt = page.input_value('#waPreviewText')
        check('زر الرسالة يجهّز نصاً فيه السبب واسم التلميذ', 'تلميذ1' in txt and 'بدون عذر' in txt, txt)
        page.click('#waPreviewGo')
        check('بعد الإرسال تظهر ✓ في الشاشة', ev("() => waIsSent('followup','1')") is True and page.locator('#followUpList .wa-tick:visible').count() == 1)
        ev("() => { const t = getCurTermData(); t.attendance = {}; t.quizzes = {first:{},second:{}}; t.behaviorWeeklyArchive = {current:{},previous:{}}; invalidateAbsenceCache(); renderFollowUp(); }")
        check('بلا حالات: رسالة «لا يوجد»', 'لا يوجد تلميذ' in page.inner_text('#followUpList'))
        check('زر الشاشة موجود في الرئيسية', ev("() => !!document.querySelector(\"#homeTab_grades [onclick*='followUpPage']\")"))

        # ===== الإضبارة: بحث وفتح/طيّ الكل
        ev("() => { navigateTo('studentsPage'); window._stuOpen = {}; document.getElementById('studentSearchInput').value=''; renderStudents(); }")
        cards = page.locator('#studentsListContainer .stu-collapsible')
        check('بلا بحث: كل البطاقات مطوية', cards.count() == 3 and page.locator('#studentsListContainer .stu-collapsible.open').count() == 0)
        page.fill('#studentSearchInput', 'تلميذ2')
        check('البحث يفتح البطاقة المطابقة تلقائياً', cards.count() == 1 and page.locator('#studentsListContainer .stu-collapsible.open').count() == 1 and cards.nth(0).locator('.stu-body').is_visible())
        cards.nth(0).locator('.stu-head').click()
        check('ويمكن طيّها يدوياً أثناء البحث', page.locator('#studentsListContainer .stu-collapsible.open').count() == 0)
        page.fill('#studentSearchInput', '')
        check('مسح البحث: كلها مطوية (لم تُثبَّت)', page.locator('#studentsListContainer .stu-collapsible.open').count() == 0 and cards.count() == 3)
        page.click('button:has-text("فتح الكل")')
        check('فتح الكل', page.locator('#studentsListContainer .stu-collapsible.open').count() == 3)
        page.evaluate("() => renderStudents()")
        check('فتح الكل يبقى بعد إعادة الرسم', page.locator('#studentsListContainer .stu-collapsible.open').count() == 3)
        page.click('button:has-text("طيّ الكل")')
        check('طيّ الكل', page.locator('#studentsListContainer .stu-collapsible.open').count() == 0)
        check('اسم التلميذ يبقى ظاهراً بعد الطيّ', 'تلميذ1' in cards.nth(0).inner_text())

        check('لا أخطاء JavaScript', not errors, errors[:3])
        b.close()

if __name__ == '__main__':
    run(); srv.shutdown()
    ok = all(results); print(f"\n{sum(results)}/{len(results)} passed")
    sys.exit(0 if ok else 1)
