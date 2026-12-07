import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { globSync } from 'node:fs';
import { join } from 'node:path';

/**
 * حارس انحدار: يفشل الاختبار إذا أُضيف مسار جديد يقرأ أو يكتب بيانات طلب
 * دون استدعاء assertApplicationAccess (وهو ما وقع فعلًا قبل التقوية الأمنية).
 */
const ROOT = join(process.cwd(), 'src/app/api/applications/[id]');

function routeFiles(): string[] {
  return globSync('**/route.ts', { cwd: ROOT }).map((f) => join(ROOT, f));
}

describe('تغطية عزل الملكية', () => {
  const files = routeFiles();

  it('يوجد مسارات فعلية للفحص', () => {
    expect(files.length).toBeGreaterThanOrEqual(10);
  });

  it('كل مسار فرعي للطلب يستدعي assertApplicationAccess', () => {
    const missing = files.filter((f) => {
      const src = readFileSync(f, 'utf8');
      return !src.includes("from '@/lib/authz'") || !src.includes('assertApplicationAccess(');
    });
    expect(missing, `مسارات بلا حارس ملكية:\n${missing.join('\n')}`).toEqual([]);
  });

  it('كل مسار فرعي يتحقق من الجلسة أو الدور قبل أي وصول', () => {
    const missing = files.filter((f) => {
      const src = readFileSync(f, 'utf8');
      return !/requireSession\(|requireRole\(|requireWriter\(/.test(src);
    });
    expect(missing, `مسارات بلا تحقق جلسة:\n${missing.join('\n')}`).toEqual([]);
  });

  it('الكتابة تمر بحارس write: true في كل المسارات المعدِّلة', () => {
    const offenders = files.filter((f) => {
      const src = readFileSync(f, 'utf8');
      const writes = /export async function (POST|PUT|PATCH|DELETE)/.test(src);
      return writes && !src.includes('{ write: true }');
    });
    expect(offenders, `مسارات كتابة بلا حارس كتابة:\n${offenders.join('\n')}`).toEqual([]);
  });
});
