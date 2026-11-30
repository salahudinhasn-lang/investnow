import { prisma } from '@/lib/db';
import { requireWriter } from '@/lib/auth';
import { handle, readJson } from '@/lib/api';
import { audit } from '@/lib/audit';

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireWriter('ANALYST', 'REVIEWER', 'POLICY_MANAGER');
    const { id } = await params;
    const body = await readJson<{ baseline: { totalScore: number | null; level: string } }>(req);
    const before = await prisma.scenarioTest.findUnique({ where: { id } });
    const row = await prisma.scenarioTest.update({ where: { id }, data: { baseline: JSON.stringify(body.baseline), regression: null } });
    await audit(s, 'Scenario', id, 'حفظ مرجع', before?.baseline, body.baseline);
    return row;
  });
}
