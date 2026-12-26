# تقرير جولة الاستقرار (2026-12-26)

**الحالة: غير جاهز للنشر** — لم يُنشأ package-lock.json، ولم يُبنَ APK/AAB، ولم تُفحص قاعدة Supabase، ولم يُجرَّب على هاتف.

## البنود
| # | البند | الحالة |
|---|---|---|
|1| package-lock.json و npm ci | لم يُنفَّذ: لا اتصال بسجل npm هنا |
|2| أسرار التوقيع | نُفِّذ، واختُبرت السكربتات محلياً |
|3| مزامنة الإصدار والكاش | نُفِّذ واختُبر |
|4| مراجعة إصلاحات 12 | وُجد خللان وأُصلحا |
|5| الاختبارات | نجحت (TEST_RESULTS.txt) |
|6| Supabase/RLS | لا وصول: جُهّزت ملفات ولم تُشغَّل |
|7| سلامة التحديث | اختُبرت في المتصفح فقط |
|8| APK/AAB موقّعان | لم يُنفَّذ: لا Android SDK ولا مفتاح توقيع |

## التعديلات بالملفات
- `www/index.html`: قفل PIN لم يعد ينتقل بين الحسابات على الجهاز نفسه. روابط البريد لم تعد تفتح جلسة (تأكيد البريد يطلب الدخول بكلمة المرور، وتغيير كلمة المرور من رابط يطلب الدخول بعده).
- `www/sw.js`: اسم الكاش يحمل بصمة المحتوى.
- `.github/workflows/build.yml`: فحص الأسرار الأربعة، مزامنة الإصدار من الوسم، اشتراط بصمة مرجعية للإصدار الموسوم، اشتراط versionCode أعلى، مطابقة شهادة AAB، واختبارات CI الجديدة.
- `ci/set_version.py`, `ci/check_signing.sh`, `ci/check_aab_cert.sh`: جديدة.
- `netlify.toml`: يشغّل set_version قبل النشر.
- `supabase/rls.sql`, `supabase/rls_probe.py`: جديدة.
- `tests/`: `ci_scripts.py` و`upgrade_retention.py` جديدان، `audit_fixes.py` موسّع، `native_bridge.py` لم يعد يثبّت اسم كاش.

لم يتغير: applicationId، مفاتيح التخزين السابقة، مخطط البيانات 21، capacitor.config.json.

## لم يُختبر
- خطوتا versionCode وشهادة AAB داخل GitHub Actions مع بناء حقيقي.
- rls.sql و rls_probe.py ودالة delete_my_account.
- أي شيء على هاتف Android (الترقية، المشاركة، الإشعارات، الطباعة، القفل، المرفقات الكبيرة).
- upgrade_retention يقارن مع ملفات www من النسخة 10 المرفوعة، لا مع APK مثبّت.

## خطوات الإكمال
1. ارفعي الملفات إلى GitHub، وشغّلي workflow «Generate real package-lock.json».
2. أضيفي الأسرار الأربعة و`EXPECTED_SIGNING_CERT_SHA256` من APK المثبّت: `apksigner verify --print-certs old.apk`.
3. في Supabase: check.sql، ثم rls.sql عند الحاجة، ثم rls_probe.py بحسابين تجريبيين.
4. حدّثي `notes` في version.json، ثم ادفعي الوسم `v44`.
5. ثبّتي APK الناتج فوق النسخة القديمة على هاتف فيه بيانات تجريبية.
