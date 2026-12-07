import { prisma } from '@/lib/db';
import { requireWriter, HttpError } from '@/lib/auth';
import { assertApplicationAccess } from '@/lib/authz';
import { handle, readJson } from '@/lib/api';
import { audit } from '@/lib/audit';
import { buildEngineInput } from '@/lib/mapping';
import { runEngine } from '@/lib/engine/engine';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireWriter('ANALYST', 'REVIEWER', 'COMMITTEE', 'POLICY_MANAGER');
    const { id } = await params;
    await assertApplicationAccess(s, id, { write: true });
    const body = await readJson<{ policyVersionId?: string; policyJson?: string } | undefined>(req).catch(() => undefined);
    const input = await buildEngineInput(id, { policyVersionId: body?.policyVersionId, policyJson: body?.policyJson });
    if (!input) throw new HttpError(404, 'الطلب غير موجود');
    const output = runEngine(input);
    const active = body?.policyVersionId
      ? await prisma.policyVersion.findUnique({ where: { id: body.policyVersionId } })
      : await prisma.policyVersion.findFirst({ where: { status: { in: ['معتمد رسميًا', 'معتمد مؤقتًا'] } }, orderBy: { version: 'desc' } });
    const decision = await prisma.decision.create({
      data: {
        applicationId: id,
        policyVersionId: active?.id ?? null,
        level: output.decision.level,
        recommendation: output.decision.recommendation,
        score: output.decision.score,
        scoreLabel: output.decision.scoreLabel,
        reasonsJson: JSON.stringify(output.decision.reasons),
        intermediatesJson: JSON.stringify({ ...output, checks: output.checks, gates: output.gates.filter((g) => g.triggered) }),
        engineVersion: output.engineVersion,
        byId: s.uid,
      },
    });
    await prisma.application.update({ where: { id }, data: { status: output.decision.blockedBy.length === 0 ? 'محسوم' : 'قيد الإدخال' } });
    // تسجيل البوابات المشتغلة
    await prisma.gateCheck.deleteMany({ where: { applicationId: id } });
    for (const g of output.gates.filter((x) => x.triggered || x.origin === 'يدوي')) {
      await prisma.gateCheck.create({
        data: {
          applicationId: id, gateKey: g.key, category: g.category, title: g.title,
          origin: g.origin, kind: g.kind, result: g.triggered ? 'مشتغل' : 'سليم', by: s.name,
        },
      });
    }
    await audit(s, 'Decision', decision.id, 'تشغيل المحرك وإصدار قرار', null, { level: output.decision.level, score: output.totalScore });
    return output;
  });
}
