import { prisma } from '@/lib/db';
import { requireSession, requireWriter } from '@/lib/auth';
import { handle, readJson } from '@/lib/api';
import { audit } from '@/lib/audit';
import { defaultPolicy } from '@/lib/engine/defaults';

export async function GET() {
  return handle(async () => {
    await requireSession();
    const versions = await prisma.policyVersion.findMany({ orderBy: { version: 'desc' } });
    // القرارات المعلقة تُعرض دائمًا (القسم 13: لا تُخفى)
    const pending = versions.find((v) => v.status === 'معلّق');
    return { versions, pending: pending ? JSON.parse(pending.settingsJson) : null };
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const s = await requireWriter('POLICY_MANAGER');
    const body = await readJson<{ baseVersionId?: string; notes?: string }>(req);
    const base = body.baseVersionId
      ? await prisma.policyVersion.findUnique({ where: { id: body.baseVersionId } })
      : null;
    const settings = base ? base.settingsJson : JSON.stringify(defaultPolicy());
    const maxV = await prisma.policyVersion.aggregate({ _max: { version: true } });
    const v = await prisma.policyVersion.create({
      data: {
        version: (maxV._max.version ?? 0) + 1, status: 'مقترح', settingsJson: settings,
        notes: body.notes ?? 'نسخة مقترحة جديدة',
      },
    });
    await audit(s, 'Policy', v.id, 'إنشاء نسخة سياسة', null, { version: v.version });
    return v;
  });
}
