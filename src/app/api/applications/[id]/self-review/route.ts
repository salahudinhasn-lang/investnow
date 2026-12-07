import { prisma } from '@/lib/db';
import { requireSession, requireWriter } from '@/lib/auth';
import { assertApplicationAccess } from '@/lib/authz';
import { handle } from '@/lib/api';
import { HttpError } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { buildEngineInput } from '@/lib/mapping';
import { runEngine } from '@/lib/engine/engine';
import { buildSelfReview } from '@/lib/engine/self-review';

/** قراءة المراجعة الحيّة + آخر مراجعة مسجّلة */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const session = await requireSession();
    const { id } = await params;
    await assertApplicationAccess(session, id);
    const input = await buildEngineInput(id);
    if (!input) throw new HttpError(404, 'الطلب غير موجود');
    const out = runEngine(input);
    const last = await prisma.auditLog.findFirst({
      where: { entity: 'SelfReview', entityId: id },
      orderBy: { at: 'desc' },
    });
    return {
      review: buildSelfReview(out),
      lastRun: last ? { at: last.at, by: last.userName, action: last.action, after: last.after } : null,
    };
  });
}

/** تشغيل المراجعة الذاتية وتسجيلها في سجل التدقيق */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireWriter('ANALYST', 'REVIEWER', 'COMMITTEE', 'POLICY_MANAGER');
    const { id } = await params;
    await assertApplicationAccess(s, id, { write: true });
    const input = await buildEngineInput(id);
    if (!input) throw new HttpError(404, 'الطلب غير موجود');
    const out = runEngine(input);
    const review = buildSelfReview(out);
    await audit(s, 'SelfReview', id, `مراجعة ذاتية: ${review.verdict}`, null, {
      verdict: review.verdict,
      blockers: review.blockers,
      warnings: review.warnings,
      passed: review.passed,
      engineVersion: review.engineVersion,
    });
    return review;
  });
}

