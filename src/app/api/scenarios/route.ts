import { prisma } from '@/lib/db';
import { requireSession, requireWriter } from '@/lib/auth';
import { handle, readJson } from '@/lib/api';
import { HttpError } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { buildEngineInput } from '@/lib/mapping';
import { runEngine } from '@/lib/engine/engine';

export async function GET() {
  return handle(async () => {
    await requireSession();
    return prisma.scenarioTest.findMany({ orderBy: { createdAt: 'desc' }, include: { application: { select: { id: true, code: true } } } });
  });
}

/** إنشاء سيناريو وتشغيله: تجاوزات مدخلات/إعدادات + مقارنة بمرجع محفوظ (تنبيه الانحدار) */
export async function POST(req: Request) {
  return handle(async () => {
    const s = await requireWriter('ANALYST', 'REVIEWER', 'POLICY_MANAGER');
    const body = await readJson<{
      name: string; applicationId?: string; policyVersionId?: string;
      overrides: { input?: Record<string, unknown>; policyJson?: string };
      baseline?: { totalScore: number | null; level: string } | null;
    }>(req);
    const input = await buildEngineInput(body.applicationId ?? '', { policyVersionId: body.policyVersionId });
    if (!input) throw new HttpError(400, 'حدد طلبًا أساسًا صحيحًا');
    if (body.overrides?.input) {
      for (const [k, v] of Object.entries(body.overrides.input)) {
        if (k in input.company) (input.company as unknown as Record<string, unknown>)[k] = v;
        else if (k in input.application) (input.application as unknown as Record<string, unknown>)[k] = v;
        else (input as unknown as Record<string, unknown>)[k] = v;
      }
    }
    const out = runEngine(input);
    const regression = body.baseline ? (out.totalScore !== body.baseline.totalScore || out.decision.level !== body.baseline.level) : null;
    const sc = await prisma.scenarioTest.create({
      data: {
        name: body.name, applicationId: body.applicationId ?? null, policyVersionId: body.policyVersionId ?? null,
        overrides: JSON.stringify(body.overrides),
        baseline: body.baseline ? JSON.stringify(body.baseline) : null,
        lastResult: JSON.stringify({ totalScore: out.totalScore, level: out.decision.level, stage: out.stage.stage, weights: out.weights }),
        regression, lastRunAt: new Date(),
      },
    });
    await audit(s, 'Scenario', sc.id, 'تشغيل سيناريو', null, { name: body.name, regression });
    return { id: sc.id, totalScore: out.totalScore, level: out.decision.level, stage: out.stage.stage, weights: out.weights, regression, blockedBy: out.decision.blockedBy };
  });
}
