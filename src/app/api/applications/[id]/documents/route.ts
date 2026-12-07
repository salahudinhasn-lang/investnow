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
    const body = await readJson<{ name: string; status: string; note?: string | null }>(req);
    const before = await prisma.documentState.findUnique({ where: { applicationId_name: { applicationId: id, name: body.name } } });
    const row = await prisma.documentState.upsert({
      where: { applicationId_name: { applicationId: id, name: body.name } },
      create: { applicationId: id, name: body.name, status: body.status, note: body.note ?? null, receivedAt: body.status === 'مستلم' ? new Date() : null },
      update: { status: body.status, note: body.note, receivedAt: body.status === 'مستلم' ? new Date() : null },
    });
    await audit(s, 'Document', `${id}:${body.name}`, 'تغيير حالة مستند', before, row);
    return row;
  });
}
