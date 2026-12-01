#!/usr/bin/env python3
"""check_live_demo.py — تحقق عبر البوابة الداخلية للخادم الحي ( المنفذ 81، Host investnow.space-z.ai ):
يدخل بحسابَي الديمو ويطبع تفاصيل الطلب وآخر قرار له كما تراها الواجهة فعليًا."""
import json
import sys
import urllib.request

BASE = 'http://127.0.0.1:81'
HOST = 'investnow.space-z.ai'


def call(path, token=None, body=None):
    headers = {'Host': HOST, 'X-Forwarded-Proto': 'https'}
    if token:
        headers['Cookie'] = f'crp_session={token}'
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers['Content-Type'] = 'application/json'
    req = urllib.request.Request(BASE + path, data=data, headers=headers)
    with urllib.request.urlopen(req, timeout=90) as r:
        return r.status, dict(r.headers), r.read().decode()


def login(email):
    st, h, _ = call('/api/auth/login', body={'email': email, 'password': 'demo1234'})
    cookie = h.get('Set-Cookie', '')
    return cookie.split('crp_session=')[1].split(';')[0] if 'crp_session=' in cookie else None


def main():
    ok = True
    for email in ('accept@demo.sa', 'reject@demo.sa'):
        tok = login(email)
        if not tok:
            print(email, 'فشل الدخول'); ok = False; continue
        st, _, raw = call('/api/applications', tok)
        apps = json.loads(raw)['data']
        for a in apps:
            st2, _, raw2 = call(f"/api/applications/{a['id']}", tok)
            d = json.loads(raw2)
            d = d.get('data', d)              # handle() تغلّف الرد في {ok, data}
            d = d.get('application', d)       # تفاصيل الطلب: {application, questions, docDefs, indicators}
            decs = d.get('decisions') or []
            dec = decs[0] if decs else (a.get('lastDecision') or {})  # fallback: lastDecision من القائمة
            print(f"{email:<17} {a['code']} status={a['status']} | decision: level={dec.get('level')} score={dec.get('score')} label={dec.get('scoreLabel')} rec={dec.get('recommendation')} | decisions={len(decs)}")
            want = 'قبول' if email.startswith('accept') else 'رفض'
            if want not in str(dec.get('level')) or a['status'] != 'محسوم':
                ok = False
    print('OK' if ok else 'MISMATCH')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
