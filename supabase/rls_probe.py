#!/usr/bin/env python3
"""فحص حي للعزل بحسابين تجريبيين (لا تستعملي حسابات معلمات حقيقية). كل حساب يجب أن يكون قد زامن مرة واحدة.
A_EMAIL=.. A_PASS=.. B_EMAIL=.. B_PASS=.. python3 supabase/rls_probe.py"""
import json, os, sys, urllib.request, urllib.error
URL = 'https://jvdeiintsekgedgyaaxa.supabase.co'; KEY = 'sb_publishable_0YcUM2E-YeYwbmu5EnaHrQ_0Z3NP5fz'
def call(method, path, token=None, body=None):
    h = {'apikey': KEY, 'Content-Type': 'application/json', 'Prefer': 'return=representation'}
    if token: h['Authorization'] = 'Bearer ' + token
    req = urllib.request.Request(URL + path, data=json.dumps(body).encode() if body else None, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as r: return r.status, json.loads(r.read() or 'null')
    except urllib.error.HTTPError as e: return e.code, None
def login(p):
    s, d = call('POST', '/auth/v1/token?grant_type=password', body={'email': os.environ[p+'_EMAIL'], 'password': os.environ[p+'_PASS']})
    if s != 200: sys.exit(f'تعذّر دخول الحساب {p}: {s}')
    return d['access_token'], d['user']['id']
(ta, a), (tb, b) = login('A'), login('B'); fails = 0
def check(n, c):
    global fails
    fails += not c; print(('PASS ' if c else 'FAIL ') + n)
T = '/rest/v1/teacher_data'
own = call('GET', f'{T}?user_id=eq.{b}&select=rev', tb)[1]
check('B يرى صفه', bool(own))
check('A لا يقرأ صف B', not call('GET', f'{T}?user_id=eq.{b}&select=data', ta)[1])
check('A يرى صفه فقط', all(r['user_id'] == a for r in (call('GET', f'{T}?select=user_id', ta)[1] or [])))
check('زائر بلا دخول لا يقرأ شيئاً', not call('GET', f'{T}?select=user_id')[1])
if own:
    check('A لا يعدّل صف B', not call('PATCH', f'{T}?user_id=eq.{b}&select=rev', ta, {'rev': own[0]['rev']})[1])
print('FAILED:', fails); sys.exit(1 if fails else 0)
