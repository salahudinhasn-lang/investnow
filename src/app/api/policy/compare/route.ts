import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { handle } from '@/lib/api';
import { HttpError } from '@/lib/auth';

/** مقارنة نسختين: الفروق المسطحة في كل مسار إعداد */
export async function GET(req: Request) {
  return handle(async () => {
    await requireSession();
    const url = new URL(req.url);
    const a = url.searchParams.get('a');
    const b = url.searchParams.get('b');
    if (!a || !b) throw new HttpError(400, 'حدد نسختين للمقارنة');
    const [va, vb] = await Promise.all([
      prisma.policyVersion.findUnique({ where: { id: a } }),
      prisma.policyVersion.findUnique({ where: { id: b } }),
    ]);
    if (!va || !vb) throw new HttpError(404, 'نسخة غير موجودة');
    const flat = (obj: unknown, path = '', out: Record<string, unknown> = {}): Record<string, unknown> => {
      if (obj !== null && typeof obj === 'object' && !Array.isArray(obj)) {
        for (const [k, v] of Object.entries(obj as Record<string, unknown>)) flat(v, path ? `${path}.${k}` : k, out);
      } else out[path] = obj;
      return out;
    };
    const fa = flat(JSON.parse(va.settingsJson));
    const fb = flat(JSON.parse(vb.settingsJson));
    const diffs: { path: string; a: unknown; b: unknown }[] = [];
    const keys = new Set([...Object.keys(fa), ...Object.keys(fb)]);
    for (const k of keys) {
      if (JSON.stringify(fa[k]) !== JSON.stringify(fb[k])) diffs.push({ path: k, a: fa[k], b: fb[k] });
    }
    return {
      a: { version: va.version, status: va.status, approvedBy: va.approvedBy, approvedAt: va.approvedAt },
      b: { version: vb.version, status: vb.status, approvedBy: vb.approvedBy, approvedAt: vb.approvedAt },
      diffs,
    };
  });
}
