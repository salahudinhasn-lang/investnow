import { prisma } from '@/lib/db';
import { requireWriter } from '@/lib/auth';
import { assertApplicationAccess } from '@/lib/authz';
import { handle, readJson } from '@/lib/api';
import { audit } from '@/lib/audit';

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireWriter('ANALYST', 'REVIEWER', 'POLICY_MANAGER');
    const { id } = await params;
    await assertApplicationAccess(s, id, { write: true });
    const body = await readJson<{ kind: string; requested?: boolean; status?: string; reportRef?: string | null; matchApproval?: string | null; qualityResult?: string | null; reviewer?: string | null; waiverReason?: string | null }>(req);
    const before = await prisma.agingReport.findUnique({ where: { applicationId_kind: { applicationId: id, kind: body.kind } } });
    const row = await prisma.agingReport.upsert({
      where: { applicationId_kind: { applicationId: id, kind: body.kind } },
      create: {
        applicationId: id, kind: body.kind, requested: body.requested ?? true, status: body.status ?? 'مطلوب',
        reportRef: body.reportRef ?? null, matchApproval: body.matchApproval ?? null,
        qualityResult: body.qualityResult ?? null, reviewer: body.reviewer ?? null, waiverReason: body.waiverReason ?? null,
        closedAt: body.status === 'مغلق' || body.status === 'معفى' ? new Date() : null,
      },
      update: {
        requested: body.requested, status: body.status, reportRef: body.reportRef,
        matchApproval: body.matchApproval, qualityResult: body.qualityResult, reviewer: body.reviewer,
        waiverReason: body.waiverReason,
        closedAt: body.status === 'مغلق' || body.status === 'معفى' ? new Date() : null,
      },
    });
    await audit(s, 'AgingReport', `${id}:${body.kind}`, 'تحديث أعمار', before, row);
    return row;
  });
}
