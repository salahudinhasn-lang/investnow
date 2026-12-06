import { prisma } from '@/lib/db';
import { HttpError, requireSession } from '@/lib/auth';
import { handle } from '@/lib/api';

/** تفاصيل تقييم محفوظ: للمالك، أو للأدوار الرقابية */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const session = await requireSession();
    const { id } = await params;
    const row = await prisma.valuation.findUnique({ where: { id } });
    if (!row) throw new HttpError(404, 'التقييم غير موجود');
    const seesAll = ['REVIEWER', 'COMMITTEE', 'POLICY_MANAGER', 'AUDITOR'].includes(session.role);
    if (!seesAll && row.ownerId !== session.uid) throw new HttpError(403, 'لا تملك صلاحية هذا التقييم');
    return row;
  });
}

/** حذف تقييم (المالك فقط) */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const session = await requireSession();
    const { id } = await params;
    const row = await prisma.valuation.findUnique({ where: { id } });
    if (!row) throw new HttpError(404, 'التقييم غير موجود');
    if (row.ownerId !== session.uid) throw new HttpError(403, 'الحذف للمالك فقط');
    await prisma.valuation.delete({ where: { id } });
    return { deleted: true };
  });
}
