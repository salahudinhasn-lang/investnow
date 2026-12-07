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
    const body = await readJson<{ questionId: number; answer?: string | null; applicable?: boolean; verification?: string; justification?: string | null; documentName?: string | null }>(req);
    const before = await prisma.questionAnswer.findUnique({ where: { applicationId_questionId: { applicationId: id, questionId: body.questionId } } });
    const row = await prisma.questionAnswer.upsert({
      where: { applicationId_questionId: { applicationId: id, questionId: body.questionId } },
      create: {
        applicationId: id, questionId: body.questionId, answer: body.answer ?? null,
        applicable: body.applicable ?? true, verification: body.verification ?? 'غير متحقق',
        justification: body.justification ?? null, documentName: body.documentName ?? null,
        verifiedBy: body.verification ? s.name : null,
      },
      update: {
        answer: body.answer, applicable: body.applicable, verification: body.verification,
        justification: body.justification, documentName: body.documentName,
        verifiedBy: body.verification ? s.name : null,
      },
    });
    await audit(s, 'Answer', `${id}:${body.questionId}`, 'تعديل إجابة', before, row);
    return row;
  });
}
