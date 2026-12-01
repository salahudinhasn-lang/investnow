#!/usr/bin/env bash
# استرجاع وتشغيل منصة التصنيف الائتماني على المنفذ 3000
# التطبيق القياسي الآن في جذر مساحة العمل /home/z/my-project (موقع Publish)
# يتعامل تلقائيًا مع: فقد node_modules، فقد بناء .next، فقد عميل/قاعدة Prisma
set -e
APP=/home/z/my-project
LOG=/home/z/my-project/scripts/next-3000.log

cd "$APP"

# إعادة تثبيت الاعتماديات إن فُقدت (تُستبعد عند إعادة تدوير الصندوق)
if [ ! -d node_modules/next ]; then
  echo "node_modules مفقود — جارٍ التثبيت (npm ci)…"
  npm ci --no-audit --no-fund 2>&1 | tail -2
fi

# عميل Prisma إن فُقد
if [ ! -d node_modules/.prisma/client ]; then
  echo "توليد عميل Prisma…"
  npx prisma generate 2>&1 | tail -1
fi

# قاعدة البيانات إن فُقدت: إنشاء + زرع الحالة الذهبية
if [ ! -f db/custom.db ]; then
  echo "قاعدة البيانات مفقودة — إنشاء وزرع…"
  npm run setup 2>&1 | tail -2
fi

# البناء الإنتاجي إن فُقد
if [ ! -f .next/BUILD_ID ]; then
  echo "بناء الإنتاج مفقود — جارٍ البناء…"
  npm run build 2>&1 | tail -3
fi

# إيقاف أي نسخة سابقة (الخادم يعيد تسمية عمليته إلى next-server)
pkill -f "next-server" 2>/dev/null || true
pkill -f "next/dist/bin/next" 2>/dev/null || true
sleep 1

# توليد عميل Prisma دائمًا قبل التشغيل (يتبع node_modules الحالية)
npx prisma generate 2>&1 | tail -1

# التشغيل مع مشرف إعادة تشغيل تلقائي
nohup bash -c "cd $APP && while true; do node node_modules/next/dist/bin/next start -p 3000 -H 0.0.0.0 >> $LOG 2>&1; sleep 2; done" > /dev/null 2>&1 &
disown
sleep 8

if curl -s -o /dev/null -w "" http://localhost:3000/api/auth/me; then
  echo "✅ المنصة تعمل على http://localhost:3000 (سجل التشغيل: $LOG)"
  curl -s -o /dev/null -w "   الجذر /: %{http_code}\n" http://localhost:3000/
  curl -s -o /dev/null -w "   /login: %{http_code}\n" http://localhost:3000/login
else
  echo "❌ لم يستجب الخادم — راجع $LOG"
  tail -5 "$LOG"
fi
