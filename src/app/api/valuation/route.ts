import { prisma } from '@/lib/db';
import { HttpError, requireSession } from '@/lib/auth';
import { handle, readJson } from '@/lib/api';
import bankJson from '../../../../data/valuation_questions.json';
import { answersToInput, completeness, type QuestionBank } from '@/lib/valuation/answers';
import { runValuation } from '@/lib/valuation/engine';

const bank = bankJson as unknown as QuestionBank;

interface Body {
  answers: Record<string, unknown>;
  meta?: { companyName?: string; country?: string; sector?: string; stage?: string };
}

function makeCode() {
  const t = Date.now().toString(36).toUpperCase().slice(-5);
  const r = Math.random().toString(36).toUpperCase().slice(2, 5);
  return `VAL-${t}${r}`;
}

/** حفظ تقييم جديد (يتطلب جلسة) */
export async function POST(req: Request) {
  return handle(async () => {
    const session = await requireSession();
    const body = await readJson<Body>(req);
    if (!body?.answers || typeof body.answers !== 'object') {
      throw new HttpError(400, 'أجوبة التقييم مطلوبة');
    }

    const meta = body.meta ?? {};
    const input = answersToInput(body.answers, bank, {
      companyName: meta.companyName ?? 'شركة بدون اسم',
      country: meta.country ?? 'SA',
      sector: meta.sector ?? 'tech',
      stage: (meta.stage as never) ?? 'seed',
    });
    const pct = completeness(body.answers, bank);
    const result = runValuation(input, { completeness: pct });

    const created = await prisma.valuation.create({
      data: {
        code: makeCode(),
        companyName: input.companyName,
        country: input.country,
        sector: input.sector,
        stage: input.stage,
        currency: 'SAR',
        inputsJson: JSON.stringify(body.answers),
        resultsJson: JSON.stringify(result),
        valueLow: result.valueLow,
        valueMid: result.valueMid,
        valueHigh: result.valueHigh,
        ownerId: session.uid,
      },
    });
    return { id: created.id, code: created.code };
  });
}

/** قائمة تقييمات المستخدم (وللأدوار الرقابية: الكل) */
export async function GET() {
  return handle(async () => {
    const session = await requireSession();
    const seesAll = ['REVIEWER', 'COMMITTEE', 'POLICY_MANAGER', 'AUDITOR'].includes(session.role);
    const rows = await prisma.valuation.findMany({
      where: seesAll ? {} : { ownerId: session.uid },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true, code: true, companyName: true, country: true, sector: true, stage: true,
        valueLow: true, valueMid: true, valueHigh: true, createdAt: true,
      },
    });
    return rows;
  });
}
