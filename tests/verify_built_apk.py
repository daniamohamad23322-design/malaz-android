"""يفحص ملف APK الناتج من البناء (في GitHub Actions) قبل رفعه:
- أنه APK حقيقي وسليم ويحوي ميزة «مشاركة التطبيق» والطباعة والملفات الاحترافية وappId الصحيح.
- يتحقق من صحة التوقيع عبر apksigner ويقارن بصمة SHA-256 لشهادة التوقيع مع الإصدار السابق (--prev-apk)
  أو مع بصمة مرجعية (--expected-cert-sha256)، ويرفض شهادات Debug عند تفعيل --forbid-debug-cert.

الاستعمال:
  python3 tests/verify_built_apk.py path/to/app.apk \
    [--prev-apk path/to/prev.apk] \
    [--expected-cert-sha256 HEX] \
    [--require-cert-match] \
    [--forbid-debug-cert] \
    [--write-cert-sha256 dist/SIGNING_CERT_SHA256.txt]
"""
import argparse, glob, hashlib, os, re, shutil, struct, subprocess, sys, zipfile

HEX64_RE = re.compile(r'^[0-9a-f]{64}$')
SIGNER_SHA256_RE = re.compile(r'^Signer\b.*certificate SHA-256 digest:\s*([0-9a-fA-F:\s]+)$')
SIGNER_DN_RE = re.compile(r'^Signer\b.*certificate DN:\s*(.+)$')
FLEX_SHA256_RE = re.compile(r'^Signer\b.*certificate\s+SHA-?256\s+digest\s*:\s*([0-9a-fA-F:\s]+)$', re.IGNORECASE)
FLEX_DN_RE = re.compile(r'^Signer\b.*certificate\s+DN\s*:\s*(.+)$', re.IGNORECASE)


def normalize_sha256(raw):
    if raw is None:
        return ''
    return re.sub(r'[:\s]+', '', str(raw).strip()).lower()


def parse_expected_digests(raw):
    if raw is None:
        return []
    parts = [p.strip() for p in str(raw).split(',') if p.strip()]
    return [normalize_sha256(p) for p in parts]


def find_sdk_tool(tool_name, env_override=''):
    if env_override and os.path.isfile(env_override):
        return env_override
    home = os.environ.get('ANDROID_HOME') or os.environ.get('ANDROID_SDK_ROOT') or ''
    if home:
        matches = sorted(glob.glob(os.path.join(home, 'build-tools', '*', tool_name)))
        if matches:
            return matches[-1]
    return shutil.which(tool_name) or ''


def parse_apksigner_output(text):
    digests = []
    dns = []
    for ln in str(text or '').splitlines():
        s = ln.strip()
        m_sha = SIGNER_SHA256_RE.match(s) or FLEX_SHA256_RE.match(s)
        if m_sha:
            norm = normalize_sha256(m_sha.group(1))
            if HEX64_RE.match(norm) and norm not in digests:
                digests.append(norm)
        m_dn = SIGNER_DN_RE.match(s) or FLEX_DN_RE.match(s)
        if m_dn:
            dn = m_dn.group(1).strip()
            if dn and dn not in dns:
                dns.append(dn)
    return digests, dns


def get_dn_from_der(cert_der):
    openssl = shutil.which('openssl')
    if openssl:
        try:
            r = subprocess.run([openssl, 'x509', '-inform', 'DER', '-noout', '-subject'], input=cert_der, capture_output=True)
            if r.returncode == 0 and r.stdout:
                out = r.stdout.decode('utf-8', 'ignore').strip()
                out = re.sub(r'^subject\s*=\s*', '', out, flags=re.IGNORECASE).strip()
                if out:
                    return out
        except Exception:
            pass
    keytool = shutil.which('keytool')
    if keytool:
        try:
            r = subprocess.run([keytool, '-printcert'], input=cert_der, capture_output=True)
            if r.returncode == 0 and r.stdout:
                for ln in r.stdout.decode('utf-8', 'ignore').splitlines():
                    m = re.match(r'^Owner\s*:\s*(.+)$', ln.strip(), re.IGNORECASE)
                    if m:
                        return m.group(1).strip()
        except Exception:
            pass
    if b'Android Debug' in cert_der:
        return 'CN=Android Debug'
    return ''


def extract_certs_from_signing_block(apk_path):
    digests = []
    dns = []
    try:
        size = os.path.getsize(apk_path)
        if size < 64:
            return digests, dns
        with open(apk_path, 'rb') as f:
            read_len = min(size, 65557)
            f.seek(size - read_len)
            tail = f.read(read_len)
            eocd_pos = -1
            idx = tail.rfind(b'PK\x05\x06')
            while idx != -1:
                if idx + 22 <= len(tail):
                    comment_len = struct.unpack_from('<H', tail, idx + 20)[0]
                    if idx + 22 + comment_len == len(tail):
                        eocd_pos = idx
                        break
                idx = tail.rfind(b'PK\x05\x06', 0, idx)
            if eocd_pos < 0:
                return digests, dns
            cd_offset = struct.unpack_from('<I', tail, eocd_pos + 16)[0]
            if cd_offset < 32 or cd_offset > size:
                return digests, dns
            f.seek(cd_offset - 24)
            footer_size, magic = struct.unpack('<Q16s', f.read(24))
            if magic != b'APK Sig Block 42':
                return digests, dns
            total_size = footer_size + 8
            block_start = cd_offset - total_size
            if block_start < 0 or footer_size < 24:
                return digests, dns
            f.seek(block_start)
            header_size = struct.unpack('<Q', f.read(8))[0]
            if header_size != footer_size:
                return digests, dns
            pairs_data = f.read(footer_size - 24)
        schemes = {}
        pos = 0
        while pos + 12 <= len(pairs_data):
            pair_len = struct.unpack_from('<Q', pairs_data, pos)[0]
            pos += 8
            if pair_len < 4 or pos + pair_len > len(pairs_data):
                break
            pair_id = struct.unpack_from('<I', pairs_data, pos)[0]
            schemes[pair_id] = pairs_data[pos + 4:pos + pair_len]
            pos += pair_len
        for sid in (0x1b93ad61, 0xf05368c0, 0x7109871a):
            if sid not in schemes:
                continue
            val = schemes[sid]
            if len(val) < 4:
                continue
            signers_len = struct.unpack_from('<I', val, 0)[0]
            s_pos = 4
            s_end = min(len(val), 4 + signers_len)
            while s_pos + 4 <= s_end:
                signer_len = struct.unpack_from('<I', val, s_pos)[0]
                s_pos += 4
                signer = val[s_pos:s_pos + signer_len]
                s_pos += signer_len
                if len(signer) < 4:
                    continue
                sd_len = struct.unpack_from('<I', signer, 0)[0]
                sd = signer[4:4 + sd_len]
                if len(sd) < 8:
                    continue
                dig_len = struct.unpack_from('<I', sd, 0)[0]
                c_off = 4 + dig_len
                if c_off + 4 > len(sd):
                    continue
                certs_len = struct.unpack_from('<I', sd, c_off)[0]
                certs_buf = sd[c_off + 4:c_off + 4 + certs_len]
                if len(certs_buf) >= 4:
                    cert_len = struct.unpack_from('<I', certs_buf, 0)[0]
                    cert_der = certs_buf[4:4 + cert_len]
                    if len(cert_der) == cert_len and cert_len > 0:
                        dg = hashlib.sha256(cert_der).hexdigest().lower()
                        if dg not in digests:
                            digests.append(dg)
                        dn = get_dn_from_der(cert_der)
                        if dn and dn not in dns:
                            dns.append(dn)
            if digests:
                break
    except Exception:
        pass
    return digests, dns


def extract_certs_from_keytool(apk_path):
    digests = []
    dns = []
    kt = shutil.which('keytool')
    if not kt:
        return digests, dns
    try:
        r = subprocess.run([kt, '-printcert', '-jarfile', apk_path], capture_output=True, text=True)
        if r.returncode != 0:
            return digests, dns
        for ln in ((r.stdout or '') + '\n' + (r.stderr or '')).splitlines():
            s = ln.strip()
            m_sha = re.search(r'SHA-?256\s*:\s*([0-9a-fA-F:\s]+)', s, re.IGNORECASE)
            if m_sha:
                norm = normalize_sha256(m_sha.group(1))
                if HEX64_RE.match(norm) and norm not in digests:
                    digests.append(norm)
            m_dn = re.match(r'^Owner\s*:\s*(.+)$', s, re.IGNORECASE)
            if m_dn:
                dn = m_dn.group(1).strip()
                if dn and dn not in dns:
                    dns.append(dn)
    except Exception:
        pass
    return digests, dns


def inspect_apk_certs(apksigner_path, apk_path):
    sr = subprocess.run([apksigner_path, 'verify', '--print-certs', apk_path], capture_output=True, text=True)
    combined = ((sr.stdout or '') + '\n' + (sr.stderr or '')).strip()
    digests, dns = parse_apksigner_output(combined)
    if sr.returncode == 0 and not digests:
        sr_v = subprocess.run([apksigner_path, 'verify', '-v', '--print-certs', apk_path], capture_output=True, text=True)
        combined_v = ((sr_v.stdout or '') + '\n' + (sr_v.stderr or '')).strip()
        digests, dns = parse_apksigner_output(combined_v)
        if combined_v:
            combined = combined_v
    if sr.returncode == 0 and not digests:
        digests, dns = extract_certs_from_signing_block(apk_path)
    if sr.returncode == 0 and not digests:
        digests, dns = extract_certs_from_keytool(apk_path)
    return sr.returncode == 0, sorted(digests), dns, combined


def is_debug_dn(dn):
    low = re.sub(r'\s*=\s*', '=', str(dn or '').lower())
    return 'cn=android debug' in low


def main(argv=None):
    ap = argparse.ArgumentParser(description='Verify built Malaz Teacher APK and signing certificate continuity.')
    ap.add_argument('apk', help='Path to the newly built APK file')
    ap.add_argument('--prev-apk', dest='prev_apk', default='', help='Path to the previous release APK for signing cert SHA-256 comparison')
    ap.add_argument('--expected-cert-sha256', dest='expected_cert_sha256', default='', help='Expected signing certificate SHA-256 hex digest (colons/uppercase allowed)')
    ap.add_argument('--require-cert-match', action='store_true', help='Fail if signing certificate comparison could not be performed against a reference')
    ap.add_argument('--forbid-debug-cert', action='store_true', help='Fail if the APK is signed with an Android Debug certificate')
    ap.add_argument('--write-cert-sha256', dest='write_cert_sha256', default='', help='Write the verified signing certificate SHA-256 digest(s) to this file')
    args = ap.parse_args(argv)

    apk = args.apk
    fails = 0

    def check(name, cond, detail=''):
        nonlocal fails
        if not cond:
            fails += 1
        print(('PASS ' if cond else 'FAIL ') + name + (' — ' + str(detail)[:400] if detail and not cond else ''))

    check('الملف موجود وغير فارغ', os.path.isfile(apk) and os.path.getsize(apk) > 0, apk)
    if not (os.path.isfile(apk) and os.path.getsize(apk) > 0):
        sys.exit(1)

    head = open(apk, 'rb').read(4)
    check('يبدأ بتوقيع ZIP (PK\\x03\\x04)', head == b'PK\x03\x04', head)
    try:
        z = zipfile.ZipFile(apk)
    except zipfile.BadZipFile:
        check('أرشيف ZIP قابل للفتح', False, 'not a zip file')
        sys.exit(1)

    check('أرشيف سليم (testzip)', z.testzip() is None)
    names = z.namelist()
    check('يحوي AndroidManifest.xml', 'AndroidManifest.xml' in names)
    dexes = [n for n in names if re.fullmatch(r'classes\d*\.dex', n)]
    check('يحوي classes.dex', len(dexes) > 0, names[:20])
    check('يحوي resources.arsc', 'resources.arsc' in names)
    dex = b''.join(z.read(n) for n in dexes)
    for s in [b'ApkSharePlugin', b'ApkShareCore', b'ApkFileProvider', b'PrintHtmlPlugin', b'application/vnd.android.package-archive', b'shared_apk', b'.apkshare', b'shareInstalledApk', b'getPackageArchiveInfo']:
        check(f'الشيفرة المترجمة تحوي «{s.decode()}»', s in dex)
    arsc = z.read('resources.arsc') if 'resources.arsc' in names else b''
    check('مسارات FileProvider (apk_share_paths) مُضمَّنة في الموارد', b'apk_share_paths' in arsc or 'apk_share_paths'.encode('utf-16-le') in arsc or any('apk_share_paths' in n for n in names))
    for asset in ['assets/public/index.html', 'assets/public/app-bridge.js', 'assets/public/malaz-pro.js', 'assets/public/malaz-pro.css', 'assets/public/contact-config.js', 'assets/public/app-version.js']:
        check(f'ملف الويب مُضمَّن: {asset}', asset in names)
    bridge = z.read('assets/public/app-bridge.js').decode('utf-8', 'ignore') if 'assets/public/app-bridge.js' in names else ''
    check('app-bridge.js المضمَّن يحوي جسر ApkShare', "registerPlugin('ApkShare')" in bridge and 'application/vnd.android.package-archive' in bridge)

    aapt2 = find_sdk_tool('aapt2', os.environ.get('AAPT2_PATH', ''))
    if aapt2:
        out = subprocess.run([aapt2, 'dump', 'xmltree', '--file', 'AndroidManifest.xml', apk], capture_output=True, text=True)
        t = out.stdout
        check('aapt2: قراءة AndroidManifest بعد الدمج', out.returncode == 0, out.stderr)
        check('Manifest: مزوّد ApkFileProvider معلَن', 'ApkFileProvider' in t, t[-500:])
        check('Manifest: authority ينتهي بـ .apkshare', re.search(r'authorities.*\.apkshare', t) is not None, t[-500:])
        check('Manifest: exported=false وgrantUriPermissions=true للمزوّد', re.search(r'ApkFileProvider.*?exported[^\n]*0x0', t, re.S) is not None and 'grantUriPermissions' in t)
        check('Manifest: مرجع مسارات FileProvider', 'FILE_PROVIDER_PATHS' in t)
        check('Manifest: استعلامات فتح البريد (mailto) مدموجة', 'mailto' in t)
        b = subprocess.run([aapt2, 'dump', 'badging', apk], capture_output=True, text=True).stdout
        first_line = (b.splitlines() or [''])[0]
        print('badging:', first_line)
        check('appId داخل APK هو com.malaz.teacher.app دون تغيير', "name='com.malaz.teacher.app'" in first_line, first_line)
    else:
        print('WARN: aapt2 غير متاح (ANDROID_HOME غير مضبوط) — تخطّي فحص AndroidManifest المدموج')

    need_cert_ops = bool(args.prev_apk or args.expected_cert_sha256 or args.require_cert_match or args.forbid_debug_cert or args.write_cert_sha256)
    apksigner = find_sdk_tool('apksigner', os.environ.get('APKSIGNER_PATH', ''))

    if not apksigner:
        if need_cert_ops:
            check('apksigner متاح لإتمام التحقق المطلوب من شهادة التوقيع', False, 'apksigner not found (ANDROID_HOME/PATH)')
        else:
            print('WARN: apksigner غير متاح (ANDROID_HOME غير مضبوط) — تخطّي فحص توقيع APK')
    else:
        ok_new, new_digests, new_dns, new_err = inspect_apk_certs(apksigner, apk)
        check('apksigner: توقيع APK الجديد سليم', ok_new, new_err)
        check('apksigner: تم استخراج بصمة SHA-256 لشهادة التوقيع', len(new_digests) > 0 and all(HEX64_RE.match(d) for d in new_digests), new_digests or new_err or 'empty apksigner output')
        for dn in new_dns:
            print('cert DN:', dn)
        for dg in new_digests:
            print('cert SHA-256:', dg)

        if args.forbid_debug_cert:
            debug_hits = [dn for dn in new_dns if is_debug_dn(dn)]
            check('شهادة التوقيع ليست شهادة Debug (Android Debug مرفوضة للإصدارات)', len(debug_hits) == 0 and len(new_digests) > 0, debug_hits or 'no signer cert')

        matched_refs = 0

        if args.prev_apk:
            prev_exists = os.path.isfile(args.prev_apk) and os.path.getsize(args.prev_apk) > 0
            check('ملف APK للإصدار السابق موجود وغير فارغ', prev_exists, args.prev_apk)
            if prev_exists:
                ok_prev, prev_digests, prev_dns, prev_err = inspect_apk_certs(apksigner, args.prev_apk)
                check('apksigner: توقيع APK الإصدار السابق سليم', ok_prev, prev_err)
                check('apksigner: تم استخراج بصمة SHA-256 لشهادة الإصدار السابق', len(prev_digests) > 0 and all(HEX64_RE.match(d) for d in prev_digests), prev_digests or prev_err or 'empty apksigner output')
                for dg in prev_digests:
                    print('prev cert SHA-256:', dg)
                same_prev = ok_new and ok_prev and len(new_digests) > 0 and new_digests == prev_digests
                check(
                    'تطابق SHA-256 لشهادة التوقيع مع الإصدار السابق (لضمان الترقية دون INSTALL_FAILED_UPDATE_INCOMPATIBLE)',
                    same_prev,
                    f'new={new_digests} != prev={prev_digests} — اختلاف الشهادة يمنع تحديث النسخة المثبّتة لدى المعلمين!'
                )
                if same_prev:
                    matched_refs += 1

        if args.expected_cert_sha256:
            exp_digests = sorted(set(parse_expected_digests(args.expected_cert_sha256)))
            valid_exp = len(exp_digests) > 0 and all(HEX64_RE.match(d) for d in exp_digests)
            check('صيغة --expected-cert-sha256 صالحة (64 خانة ست عشرية)', valid_exp, 'invalid SHA-256 hex format')
            if valid_exp:
                same_exp = ok_new and len(new_digests) > 0 and new_digests == exp_digests
                check(
                    'تطابق SHA-256 لشهادة التوقيع مع البصمة المرجعية المعتمدة (--expected-cert-sha256)',
                    same_exp,
                    f'new={new_digests} != expected={exp_digests} — اختلاف الشهادة يمنع تحديث النسخة المثبّتة لدى المعلمين!'
                )
                if same_exp:
                    matched_refs += 1

        if args.require_cert_match:
            check(
                'تم التحقق من تطابق شهادة التوقيع مع مرجع واحد على الأقل (--require-cert-match)',
                matched_refs >= 1,
                'يجب تمرير --prev-apk أو --expected-cert-sha256 ومطابقتهما بنجاح'
            )

        if args.write_cert_sha256:
            if ok_new and new_digests:
                out_dir = os.path.dirname(os.path.abspath(args.write_cert_sha256))
                if out_dir:
                    os.makedirs(out_dir, exist_ok=True)
                with open(args.write_cert_sha256, 'w', encoding='utf-8') as f:
                    f.write('\n'.join(new_digests) + '\n')
                check('حفظ بصمة شهادة التوقيع في ملف', os.path.isfile(args.write_cert_sha256) and os.path.getsize(args.write_cert_sha256) >= 64, args.write_cert_sha256)
            else:
                check('حفظ بصمة شهادة التوقيع في ملف', False, 'تعذّر استخراج شهادة التوقيع')

    h = hashlib.sha256(open(apk, 'rb').read()).hexdigest()
    print(f'SHA-256 {h}  size={os.path.getsize(apk)}  {os.path.basename(apk)}')
    print('(هذا هو SHA-256 لملف APK نفسه الذي ستعرضه مشاركة التطبيق داخل التطبيق في سجل console)')
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
