#!/usr/bin/env bash
# verify-dev.sh — تحقق مؤقت من مسار خادم التطوير على منفذ 3999 (لا يلمس المنفذ 3000 أبدًا)
# يحاكي: سياق النشر HTTPS (X-Forwarded-Proto + Referer) وسيساق HTTP المحلي، ثم يوقف الخادم.
set -u
cd /home/z/my-project
PORT=3999
LOG=/tmp/dev3999.log
rm -f "$LOG"
node scripts/ensure-db.mjs > "$LOG" 2>&1
./node_modules/.bin/next dev -p $PORT >> "$LOG" 2>&1 &
PID=$!
echo "dev pid=$PID"
for i in $(seq 1 45); do
  sleep 2
  curl -s -o /dev/null --max-time 15 "http://localhost:$PORT/login" && break
done
echo "--- /login ---"; curl -s -o /dev/null -w "%{http_code}\n" --max-time 40 "http://localhost:$PORT/login"
echo "--- 1) دخول (سياق HTTPS/نشر) ---"
curl -s -D /tmp/vdh.txt -o /tmp/vdb.txt -w "status %{http_code}\n" --max-time 60 -X POST "http://localhost:$PORT/api/auth/login" \
  -H 'Content-Type: application/json' -H 'X-Forwarded-Proto: https' -H 'Referer: https://investnow.space-z.ai/login' \
  -d '{"email":"analyst@demo.sa","password":"demo1234"}'
grep -i "set-cookie" /tmp/vdh.txt | sed -E 's/crp_session=[^;]+/crp_session=<token>/'
head -c 120 /tmp/vdb.txt; echo
TOKEN=$(grep -o 'crp_session=[^;]*' /tmp/vdh.txt | head -1 | cut -d= -f2-)
echo "--- 2) /api/auth/me بالكوكي ---"
curl -s -H "Cookie: crp_session=$TOKEN" -w " [%{http_code}]\n" --max-time 40 "http://localhost:$PORT/api/auth/me" | head -c 200; echo
echo "--- 3) الطلبات ---"
curl -s -H "Cookie: crp_session=$TOKEN" --max-time 40 "http://localhost:$PORT/api/applications" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print('الطلبات:', len(d), '|', ', '.join(x['code']+':'+x['status'] for x in d))"
echo "--- 4) دخول على HTTP محلي (يجب Lax) ---"
curl -s -D - -o /dev/null --max-time 40 -X POST "http://localhost:$PORT/api/auth/login" -H 'Content-Type: application/json' -d '{"email":"auditor@demo.sa","password":"demo1234"}' | grep -i "set-cookie" | sed -E 's/crp_session=[^;]+/crp_session=<token>/'
echo "--- 5) خروج (سياق HTTPS) ---"
curl -s -D - -o /dev/null --max-time 40 -X POST "http://localhost:$PORT/api/auth/logout" -H 'X-Forwarded-Proto: https' -H 'Referer: https://investnow.space-z.ai/' | grep -iE "^HTTP|set-cookie" | sed -E 's/crp_session=[^;]*/crp_session=<>/'
echo "--- 6) سجل الخادم (آخر سطور) ---"; grep -iE "ready|error|warn|compiled" "$LOG" | tail -6
kill $PID 2>/dev/null; sleep 2; pkill -P $PID 2>/dev/null; kill -9 $PID 2>/dev/null
sleep 1
ss -ltnp 2>/dev/null | grep -E ":3999 |:3000 " || echo "3999 و3000 حرّان ✓"
