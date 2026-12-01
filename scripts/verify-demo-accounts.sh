#!/usr/bin/env bash
# verify-demo-accounts.sh — تحقق وظيفي للحسابات الثلاثة عبر HTTP على منفذ 3999 (لا يلمس المنفذ 3000 أبدًا)
# لكل حساب: دخول → قائمة الطلبات → تفاصيل كل طلب وقراره. ثم اختبار عزل المحلل (403 على طلب غير مملوك له)
# وفي النهاية يوقف الخادم المؤقت ويؤكد تحرر المنفذ.
set -u
cd /home/z/my-project
PORT=3999
LOG=/tmp/dev3999.log
rm -f "$LOG"
./node_modules/.bin/next dev -p $PORT >> "$LOG" 2>&1 &
PID=$!
echo "dev pid=$PID"
for i in $(seq 1 45); do
  sleep 2
  curl -s -o /dev/null --max-time 15 "http://localhost:$PORT/login" && break
done

login() { # $1 email → يطبع التوكن
  curl -s -D /tmp/vd_h.txt -o /dev/null --max-time 60 -X POST "http://localhost:$PORT/api/auth/login" \
    -H 'Content-Type: application/json' -d "{\"email\":\"$1\",\"password\":\"demo1234\"}"
  grep -o 'crp_session=[^;]*' /tmp/vd_h.txt | head -1 | cut -d= -f2-
}

report() { # $1 label $2 token
  python3 - "$1" "$2" "$PORT" <<'PY'
import sys, json, urllib.request
label, tok, port = sys.argv[1], sys.argv[2], sys.argv[3]
def get(path):
    req = urllib.request.Request(f'http://localhost:{port}{path}', headers={'Cookie': f'crp_session={tok}'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r: return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, {}
st, j = get('/api/applications')
apps = (j.get('data') or []) if isinstance(j, dict) else j
summary = []
for a in apps:
    st2, d = get(f"/api/applications/{a['id']}")
    d = d.get('data', d)                       # handle() تغلّف الرد في {ok, data}
    data = d.get('application', d) if isinstance(d, dict) else {}
    decs = data.get('decisions') or [] if isinstance(data, dict) else []
    dec = decs[0] if decs else (a.get('lastDecision') or {})
    level = dec.get('level') if isinstance(dec, dict) else None
    score = dec.get('score') if isinstance(dec, dict) else None
    summary.append(f"{a.get('code')}:{a.get('status')}:{level}:{score if score is None else round(float(score), 2)}")
print(f'{label:<22} list={st} n={len(apps)} | ' + ('; '.join(summary) if summary else '—'))
PY
}

for u in empty@demo.sa accept@demo.sa reject@demo.sa analyst@demo.sa reviewer@demo.sa auditor@demo.sa; do
  T=$(login "$u"); [ -z "$T" ] && { echo "$u: فشل الدخول"; continue; }
  report "$u" "$T"
done

echo "--- عزل المحلل: empty@ يطلب DEMO-001 بالمعرّف → متوقع 403 ---"
T=$(login empty@demo.sa)
TA=$(login accept@demo.sa)
ID1=$(curl -s -H "Cookie: crp_session=$TA" --max-time 60 "http://localhost:$PORT/api/applications" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print(next(x['id'] for x in d if x['code']=='DEMO-001'))")
curl -s -o /dev/null -w "GET DEMO-001 as empty@ → %{http_code}\n" -H "Cookie: crp_session=$T" --max-time 60 "http://localhost:$PORT/api/applications/$ID1"
echo "--- بدون جلسة → متوقع 401 ---"
curl -s -o /dev/null -w "GET /api/applications anon → %{http_code}\n" --max-time 60 "http://localhost:$PORT/api/applications"
echo "--- سجل الخادم (أخطاء) ---"; grep -iE "error|⨯" "$LOG" | tail -5 || true
kill $PID 2>/dev/null; sleep 2; pkill -P $PID 2>/dev/null; kill -9 $PID 2>/dev/null
sleep 1
ss -ltnp 2>/dev/null | grep -E ":3999 " && echo "تحذير: 3999 ما زال مستمعًا" || echo "3999 تحرر ✓"
