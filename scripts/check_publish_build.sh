#!/usr/bin/env bash
# محاكاة بناء النشر داخل الصندوق: ينسخ الملفات المتتبَّعة (git ls-files) إلى مجلد مؤقت معزول،
# يثبّت الحزم تثبيتًا إنتاجيًا مجمّدًا كما يفعل باني المنصة، ثم ينفّذ bun run build.
# الهدف: معرفة هل يفشل بناء الإنتاج فعليًا (وبأي رسالة) بدل التخمين.
set -u
ROOT=/home/z/my-project
WORK=$ROOT/.publish-check
rm -rf "$WORK"; mkdir -p "$WORK"
cd "$ROOT" || exit 1
count=0
while IFS= read -r -d '' f; do
  if [ -f "$f" ]; then
    mkdir -p "$WORK/$(dirname "$f")"; cp "$f" "$WORK/$f"; count=$((count+1))
  fi
done < <(git ls-files -z)
echo "copied_files=$count"
# نفس ما تضبطه المنصة: متغير واحد فقط بمسار مطلق لقاعدة البيانات (هنا: نسخة المؤقتة)
printf 'DATABASE_URL=file:%s/db/custom.db\n' "$WORK" > "$WORK/.env"
cd "$WORK" || exit 1
echo "== bun install --production --frozen-lockfile =="
bun install --production --frozen-lockfile > install.log 2>&1
echo "install_exit=$?"; tail -6 install.log
echo "== bun run build =="
bun run build > build.log 2>&1
echo "build_exit=$?"
tail -70 build.log
