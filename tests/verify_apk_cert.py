"""اختبار آلي مخصص للتحقق من شهادة توقيع APK (SHA-256) في tests/verify_built_apk.py
والتحقق من تكامل .github/workflows/build.yml وحماية الثوابت الجوهرية للتطبيق.

ملاحظة صريحة: يستخدم ملفات APK تجريبية مبنية بـ zipfile وأداة apksigner محاكاة مع شهادات X.509 حقيقية (عند توفر openssl)
للتحقق من منطق المقارنة والرفض؛ أما التحقق على APK المبني فعلياً بمفتاح التوقيع الحقيقي فيتم داخل GitHub Actions."""
import hashlib, json, os, re, shutil, stat, subprocess, sys, tempfile, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
VERIFY_SCRIPT = os.path.join(HERE, 'verify_built_apk.py')

fails = 0
def check(name, cond, detail=''):
    global fails
    if not cond:
        fails += 1
    print(('PASS ' if cond else 'FAIL ') + name + (' — ' + str(detail)[:350] if detail and not cond else ''))


def make_test_apk(path, cert_sha256, cert_dn, sig_ok=True, include_source_stamp=False):
    dex_markers = (
        b'ApkSharePlugin\x00ApkShareCore\x00ApkFileProvider\x00PrintHtmlPlugin\x00'
        b'application/vnd.android.package-archive\x00shared_apk\x00.apkshare\x00'
        b'shareInstalledApk\x00getPackageArchiveInfo\x00'
    )
    bridge_js = b"registerPlugin('ApkShare'); 'application/vnd.android.package-archive';"
    meta = json.dumps({
        'ok': sig_ok,
        'sha256': cert_sha256,
        'dn': cert_dn,
        'source_stamp': include_source_stamp
    }).encode('utf-8')
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('AndroidManifest.xml', b'mock-manifest')
        z.writestr('classes.dex', dex_markers)
        z.writestr('resources.arsc', b'apk_share_paths')
        z.writestr('assets/public/index.html', b'<html></html>')
        z.writestr('assets/public/app-bridge.js', bridge_js)
        z.writestr('assets/public/malaz-pro.js', b'// pro')
        z.writestr('assets/public/malaz-pro.css', b'/* pro */')
        z.writestr('assets/public/contact-config.js', b'// contact')
        z.writestr('assets/public/app-version.js', b"window.MALAZ_APP_VERSION='43';")
        z.writestr('META-INF/TEST_CERT.json', meta)


def make_mock_apksigner(bin_path):
    script = f"""#!{sys.executable}
import json, sys, zipfile
args = sys.argv[1:]
if len(args) < 2 or args[0] != 'verify':
    sys.stderr.write('invalid usage\\n')
    sys.exit(2)
apk = args[-1]
with zipfile.ZipFile(apk, 'r') as z:
    meta = json.loads(z.read('META-INF/TEST_CERT.json').decode('utf-8'))
if not meta.get('ok'):
    sys.stderr.write('DOES NOT VERIFY\\nERROR: JAR signer signature did not verify\\n')
    sys.exit(1)
print('Verifies')
print('Verified using v1 scheme (JAR signing): true')
print('Verified using v2 scheme (APK Signature Scheme v2): true')
print('Number of signers: 1')
print('Signer #1 certificate DN: ' + meta['dn'])
print('Signer #1 certificate SHA-256 digest: ' + meta['sha256'])
if meta.get('source_stamp'):
    print('Source Stamp Signer certificate DN: CN=Source Stamp')
    print('Source Stamp Signer certificate SHA-256 digest: ' + ('f' * 64))
"""
    with open(bin_path, 'w', encoding='utf-8') as f:
        f.write(script)
    os.chmod(bin_path, os.stat(bin_path).st_mode | stat.S_IEXEC)


def generate_real_cert_sha256(tmpdir, cn):
    openssl = shutil.which('openssl')
    if not openssl:
        return hashlib.sha256(cn.encode('utf-8')).hexdigest()
    key = os.path.join(tmpdir, f'{cn}.key')
    der = os.path.join(tmpdir, f'{cn}.der')
    r = subprocess.run(
        [openssl, 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key,
         '-out', der, '-outform', 'DER', '-days', '1', '-subj', f'/CN={cn}/O=Malaz/C=SY'],
        capture_output=True, text=True
    )
    if r.returncode != 0 or not os.path.isfile(der):
        return hashlib.sha256(cn.encode('utf-8')).hexdigest()
    return hashlib.sha256(open(der, 'rb').read()).hexdigest()


def run_verify(extra_args, env_override):
    env = os.environ.copy()
    env.pop('ANDROID_HOME', None)
    env.pop('ANDROID_SDK_ROOT', None)
    env.pop('AAPT2_PATH', None)
    env.pop('APKSIGNER_PATH', None)
    env.update(env_override)
    return subprocess.run([sys.executable, VERIFY_SCRIPT] + extra_args, capture_output=True, text=True, env=env)


work = tempfile.mkdtemp(prefix='malaz_cert_test_')
try:
    sdk_bt = os.path.join(work, 'sdk', 'build-tools', '36.0.0')
    os.makedirs(sdk_bt)
    mock_signer = os.path.join(sdk_bt, 'apksigner')
    make_mock_apksigner(mock_signer)
    env_sdk = {'ANDROID_HOME': os.path.join(work, 'sdk')}

    sha_rel_a = generate_real_cert_sha256(work, 'MalazReleaseA')
    sha_rel_b = generate_real_cert_sha256(work, 'MalazReleaseB')
    sha_debug = generate_real_cert_sha256(work, 'AndroidDebugTest')
    assert sha_rel_a != sha_rel_b

    apk_prev = os.path.join(work, 'prev.apk')
    apk_new_same = os.path.join(work, 'new_same.apk')
    apk_new_diff = os.path.join(work, 'new_diff.apk')
    apk_debug = os.path.join(work, 'debug.apk')
    apk_bad_sig = os.path.join(work, 'bad_sig.apk')
    apk_stamp = os.path.join(work, 'stamp.apk')

    make_test_apk(apk_prev, sha_rel_a, 'CN=Malaz Teacher, O=Malaz, C=SY', sig_ok=True)
    make_test_apk(apk_new_same, sha_rel_a, 'CN=Malaz Teacher, O=Malaz, C=SY', sig_ok=True)
    make_test_apk(apk_new_diff, sha_rel_b, 'CN=Other Key, O=Other, C=SY', sig_ok=True)
    make_test_apk(apk_debug, sha_debug, 'CN=Android Debug, O=Android, C=US', sig_ok=True)
    make_test_apk(apk_bad_sig, sha_rel_a, 'CN=Malaz Teacher, O=Malaz, C=SY', sig_ok=False)
    make_test_apk(apk_stamp, sha_rel_a, 'CN=Malaz Teacher, O=Malaz, C=SY', sig_ok=True, include_source_stamp=True)

    # 1) تطابق شهادة الجديد مع السابق + كتابة ملف الشهادة + منع Debug
    cert_out = os.path.join(work, 'dist', 'SIGNING_CERT_SHA256.txt')
    r1 = run_verify([apk_new_same, '--prev-apk', apk_prev, '--require-cert-match', '--forbid-debug-cert', '--write-cert-sha256', cert_out], env_sdk)
    check('تطابق SHA-256 مع --prev-apk ينجح (exit 0)', r1.returncode == 0, r1.stdout + r1.stderr)
    check('--write-cert-sha256 يكتب البصمة المطبّعة الصحيحة',
          os.path.isfile(cert_out) and open(cert_out, encoding='utf-8').read().strip() == sha_rel_a)

    # 2) اختلاف الشهادة مع --prev-apk يفشل بوضوح
    r2 = run_verify([apk_new_diff, '--prev-apk', apk_prev, '--require-cert-match', '--forbid-debug-cert'], env_sdk)
    check('اختلاف SHA-256 عن --prev-apk يفشل (exit 1) ويحذّر من INSTALL_FAILED_UPDATE_INCOMPATIBLE',
          r2.returncode == 1 and 'INSTALL_FAILED_UPDATE_INCOMPATIBLE' in r2.stdout and sha_rel_a in r2.stdout and sha_rel_b in r2.stdout,
          r2.stdout + r2.stderr)

    # 3) --expected-cert-sha256 بصيغة نقطتين وحروف كبيرة ينجح عند التطابق
    colon_upper = ':'.join(sha_rel_a[i:i+2] for i in range(0, 64, 2)).upper()
    r3 = run_verify([apk_new_same, '--expected-cert-sha256', colon_upper, '--require-cert-match'], env_sdk)
    check('--expected-cert-sha256 (بصيغة AA:BB:...) يطابق بنجاح', r3.returncode == 0, r3.stdout + r3.stderr)

    # 4) --expected-cert-sha256 مختلف يفشل
    r4 = run_verify([apk_new_same, '--expected-cert-sha256', sha_rel_b], env_sdk)
    check('--expected-cert-sha256 المختلف يفشل (exit 1)', r4.returncode == 1 and 'FAIL ' in r4.stdout, r4.stdout)

    # 5) --expected-cert-sha256 بصيغة غير صالحة يفشل
    r5 = run_verify([apk_new_same, '--expected-cert-sha256', 'not-a-valid-sha256'], env_sdk)
    check('--expected-cert-sha256 بصيغة غير صالحة يفشل (exit 1)', r5.returncode == 1, r5.stdout)

    # 6) شهادة Android Debug تُرفض مع --forbid-debug-cert وتُقبل بدونه
    r6a = run_verify([apk_debug, '--forbid-debug-cert'], env_sdk)
    r6b = run_verify([apk_debug], env_sdk)
    check('--forbid-debug-cert يرفض شهادة CN=Android Debug', r6a.returncode == 1 and 'Debug' in r6a.stdout, r6a.stdout)
    check('التوافق الخلفي: بناء Debug بلا --forbid-debug-cert يمر بدون فشل الشهادة', r6b.returncode == 0, r6b.stdout)

    # 7) --require-cert-match دون مرجع يفشل
    r7 = run_verify([apk_new_same, '--require-cert-match'], env_sdk)
    check('--require-cert-match بدون --prev-apk أو --expected-cert-sha256 يفشل', r7.returncode == 1, r7.stdout)

    # 8) توقيع APK فاسد يفشل
    r8 = run_verify([apk_bad_sig, '--prev-apk', apk_prev], env_sdk)
    check('توقيع APK الجديد التالف يفشل (exit 1)', r8.returncode == 1, r8.stdout)

    # 9) عدم توفر apksigner عند طلب مقارنة يفشل (fail-closed)
    r9 = run_verify([apk_new_same, '--prev-apk', apk_prev, '--require-cert-match'], {'PATH': ''})
    check('غياب apksigner عند طلب المقارنة يفشل (fail-closed)', r9.returncode == 1, r9.stdout)

    # 10) وجود Source Stamp Signer لا يخلط مع شهادة توقيع APK
    r10 = run_verify([apk_stamp, '--prev-apk', apk_prev, '--require-cert-match'], env_sdk)
    check('سطر Source Stamp Signer لا يفسد مقارنة شهادة توقيع APK', r10.returncode == 0, r10.stdout)

    # 11) كلا المرجعين (--prev-apk و--expected-cert-sha256): ينجح عند تطابقهما ويفشل عند اختلاف أحدهما
    r11a = run_verify([apk_new_same, '--prev-apk', apk_prev, '--expected-cert-sha256', sha_rel_a, '--require-cert-match'], env_sdk)
    r11b = run_verify([apk_new_same, '--prev-apk', apk_prev, '--expected-cert-sha256', sha_rel_b, '--require-cert-match'], env_sdk)
    check('تطابق --prev-apk و--expected-cert-sha256 معاً ينجح', r11a.returncode == 0, r11a.stdout)
    check('اختلاف أحد المرجعين عند تمريرهما معاً يفشل', r11b.returncode == 1, r11b.stdout)

    # 12) التحقق من build.yml وعدم طباعة أي أسرار توقيع + الحفاظ على الثوابت الجوهرية
    yml = open(os.path.join(ROOT, '.github', 'workflows', 'build.yml'), encoding='utf-8').read()
    for flag in ['--prev-apk', '--expected-cert-sha256', '--require-cert-match', '--forbid-debug-cert', '--write-cert-sha256', 'tests/verify_apk_cert.py']:
        check(f'build.yml يتضمّن «{flag}»', flag in yml)
    # تأكد أن build.yml لا يطبع كلمات سر التوقيع أو محتوى keystore في السجلات (باستثناء فك ترميزه لملف keystore)
    bad_secret_echo = re.findall(r'echo[^\n]*\$(?:\{)?(?:KS_PASS|KS_KEY_PASS|KS_ALIAS|KEYSTORE_PASSWORD|KEY_PASSWORD|KEY_ALIAS)', yml)
    check('build.yml لا يطبع أي كلمات مرور أو أسرار توقيع في السجلات', len(bad_secret_echo) == 0, bad_secret_echo)

    cap = json.load(open(os.path.join(ROOT, 'capacitor.config.json'), encoding='utf-8'))
    idx = open(os.path.join(ROOT, 'www', 'index.html'), encoding='utf-8').read()
    mp = open(os.path.join(ROOT, 'www', 'malaz-pro.js'), encoding='utf-8').read()
    check('ثبات الهوية: applicationId = com.malaz.teacher.app', cap.get('appId') == 'com.malaz.teacher.app', cap)
    check('ثبات التخزين: STORAGE_KEY = myclass_multidata_malaz_v20', "const STORAGE_KEY = 'myclass_multidata_malaz_v20';" in idx)
    check('ثبات المخطط: APP_SCHEMA_VERSION = 21', "const APP_SCHEMA_VERSION = 21;" in idx)
    check('ثبات قاعدة البيانات: جدول teacher_data محفوظ', 'teacher_data' in idx)
    check('لون تحذير «⚠️ حدّثي التطبيق لمتابعة المزامنة» مضبوط على #D97706 في malaz-pro.js',
          "حدّث|تحديث/.test(txt)) dot.style.background = '#D97706'" in mp)
finally:
    shutil.rmtree(work, ignore_errors=True)

print(f'\nverify_apk_cert FAILED: {fails}')
sys.exit(1 if fails else 0)
