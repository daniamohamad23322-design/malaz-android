#!/usr/bin/env python3
"""يزامن رقم الإصدار بين app-version.js وversion.json واسم كاش sw.js. اسم الكاش يحمل بصمة محتوى www فيتغيّر مع أي تعديل.
الاستخدام: python3 ci/set_version.py [--version 44] [--www www]"""
import argparse, hashlib, pathlib, re, sys
ap = argparse.ArgumentParser(); ap.add_argument('--version'); ap.add_argument('--www', default=str(pathlib.Path(__file__).parent.parent / 'www'))
a = ap.parse_args(); www = pathlib.Path(a.www)
av, vj, sw = www / 'app-version.js', www / 'version.json', www / 'sw.js'
def read(p): return p.read_bytes().decode('utf-8')
def put(p, pattern, repl):
    s, n = re.subn(pattern, repl, read(p), count=1)
    if n != 1: sys.exit(f'set_version: لم يُعثر على {pattern} في {p.name}')
    p.write_bytes(s.encode('utf-8'))
ver = a.version or re.search(r"MALAZ_APP_VERSION = '([\d.]+)'", read(av)).group(1)
if not re.fullmatch(r'\d+(\.\d+)*', ver): sys.exit(f'set_version: رقم إصدار غير صالح: {ver}')
put(av, r"MALAZ_APP_VERSION = '[\d.]+'", f"MALAZ_APP_VERSION = '{ver}'")
put(vj, r'"version":\s*"[\d.]+"', f'"version": "{ver}"')
h = hashlib.sha256()
for f in sorted(p for p in www.rglob('*') if p.is_file() and p.name != 'version.json'):
    b = f.read_bytes()
    if f == sw: b = re.sub(rb"const CACHE_NAME = '[^']*';", b'', b)
    h.update(f.relative_to(www).as_posix().encode() + b'\0' + b + b'\0')
name = f'malaz-v{ver}-{h.hexdigest()[:10]}'
put(sw, r"const CACHE_NAME = '[^']*';", f"const CACHE_NAME = '{name}';")
print(name)
