import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { handle } from '@/lib/api';
import { canReadAudit } from '@/lib/authz';
import { HttpError } from '@/lib/auth';

/** سجل التدقيق: للمدقق ومدير السياسة فقط (كان مفتوحًا لأي جلسة) */
export async function GET(req: Request) {
  return handle(async () => {
    const s = await requireSession();
    if (!canReadAudit(s)) throw new HttpError(403, 'سجل التدقيق متاح للمدقق ومدير السياسة فقط');
    const raw = Number(new URL(req.url).searchParams.get('limit') ?? 200);
    const limit = Math.max(1, Math.min(Number.isFinite(raw) ? Math.trunc(raw) : 200, 500));
    return prisma.auditLog.findMany({ orderBy: { at: 'desc' }, take: limit });
  });
}
