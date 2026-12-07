import { prisma } from '@/lib/db';
import { HttpError, requireSession } from '@/lib/auth';
import { handle, readJson } from '@/lib/api';
import { audit } from '@/lib/audit';
import { buildChecklist, buildExtras, computeDecision, type VerificationState } from '@/lib/valuation/verify';
import { computeFundingScore } from '@/lib/valuation/funding-score';
import type { ValuationResult } from '@/lib/valuation/types';

const MAX = 3 * 1024 * 1024;
const ALLOWED_MIME = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel', 'text/csv', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']);

async function load(id: string) {
  const v = await prisma.valuation.findUnique({ where: { id }, include: { documents: { select: { id: true, itemKey: true, name: true, mime: true, size: true, createdAt: true } } } });
  if (!v) throw new HttpError(404, 'التقييم غير موجود');
  const session = await requireSession();
  const seesAll = ['REVIEWER', 'COMMITTEE', 'POLICY_MANAGER', 'AUDITOR'].includes(session.role);
  if (!seesAll && v.ownerId !== session.uid) throw new HttpError(403, 'لا تملك صلاحية هذا الملف');
  return { v, session };
}

function stateOf(json: string): VerificationState {
  try {
    const s = JSON.parse(json) as VerificationState;
    return { items: s.items ?? {}, extras: s.extras ?? {} };
  } catch {
    return { items: {}, extras: {} };
  }
}

function payload(v: { status: string; verificationJson: string; finalDecision: string | null; inputsJson: string; resultsJson: string; documents: { id: string; itemKey: string; name: string; mime: string; size: number; createdAt: Date }[] }) {
  const answers = JSON.parse(v.inputsJson) as Record<string, unknown>;
  const result = JSON.parse(v.resultsJson) as ValuationResult;
  const state = stateOf(v.verificationJson);
  return {
    status: v.status,
    finalDecision: v.finalDecision,
    items: buildChecklist(answers),
    extras: buildExtras(answers),
    state,
    decision: computeDecision(answers, result, state),
    fundingScore: computeFundingScore(answers, result, state).score,
    documents: v.documents,
  };
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    const { v } = await load(id);
    return payload(v);
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    const { v, session } = await load(id);
    const body = await readJson<{ action: string; itemKey?: string; key?: string; verified?: boolean; note?: string; name?: string; mime?: string; dataBase64?: string; answer?: string }>(req, 5 * 1024 * 1024);
    const state = stateOf(v.verificationJson);

    if (body.action === 'document') {
      if (!body.itemKey || !body.name || !body.dataBase64) throw new HttpError(400, 'بيانات المستند ناقصة');
      const known = buildChecklist(JSON.parse(v.inputsJson) as Record<string, unknown>).some((i) => i.key === body.itemKey);
      if (!known) throw new HttpError(400, 'بند التحقق غير معروف');
      if (!ALLOWED_MIME.has(body.mime ?? '')) throw new HttpError(415, 'نوع الملف غير مسموح (PDF، صور، Excel، CSV، Word)');
      if (body.name.length > 180) throw new HttpError(400, 'اسم الملف طويل جدًا');
      const buf = Buffer.from(body.dataBase64, 'base64');
      if (buf.length > MAX) throw new HttpError(413, 'حجم المستند يتجاوز 3 ميجابايت');
      const doc = await prisma.valuationDocument.create({
        data: {
          valuationId: id,
          itemKey: body.itemKey,
          name: body.name.slice(0, 180),
          mime: body.mime ?? 'application/octet-stream',
          size: buf.length,
          data: buf,
          uploadedById: session.uid,
        },
      });
      state.items[body.itemKey] = { ...(state.items[body.itemKey] ?? {}), docId: doc.id, docName: doc.name, at: new Date().toISOString() };
      await prisma.valuation.update({ where: { id }, data: { verificationJson: JSON.stringify(state), status: 'قيد التحقق' } });
      await audit(session, 'ValuationDocument', id, `رفع مستند: ${doc.name}`, null, { itemKey: body.itemKey, size: doc.size });
      return payload(await prisma.valuation.findUniqueOrThrow({ where: { id }, include: { documents: { select: { id: true, itemKey: true, name: true, mime: true, size: true, createdAt: true } } } }));
    }

    if (body.action === 'verify') {
      if (!body.itemKey) throw new HttpError(400, 'البند مطلوب');
      if ((body.note ?? '').length > 500) throw new HttpError(400, 'سبب الرفض أطول من 500 حرف');
      const item = state.items[body.itemKey] ?? {};
      if (body.verified && !item.docId) throw new HttpError(400, 'ارفع المستند قبل تأكيد التحقق');
      state.items[body.itemKey] = { ...item, verified: !!body.verified, rejected: body.verified ? false : !!body.note, note: body.note };
      await prisma.valuation.update({ where: { id }, data: { verificationJson: JSON.stringify(state), status: 'قيد التحقق' } });
      await audit(session, 'Valuation', id, body.verified ? 'تأكيد تحقق بند' : 'رفض بند', null, { itemKey: body.itemKey, note: body.note });
      return payload(await prisma.valuation.findUniqueOrThrow({ where: { id }, include: { documents: { select: { id: true, itemKey: true, name: true, mime: true, size: true, createdAt: true } } } }));
    }

    if (body.action === 'extra') {
      if (!body.key) throw new HttpError(400, 'السؤال مطلوب');
      if (String(body.answer ?? '').length > 2000) throw new HttpError(400, 'الإجابة أطول من 2000 حرف');
      state.extras[body.key] = String(body.answer ?? '').trim();
      await prisma.valuation.update({ where: { id }, data: { verificationJson: JSON.stringify(state), status: 'قيد التحقق' } });
      return payload(await prisma.valuation.findUniqueOrThrow({ where: { id }, include: { documents: { select: { id: true, itemKey: true, name: true, mime: true, size: true, createdAt: true } } } }));
    }

    if (body.action === 'finalize') {
      const answers = JSON.parse(v.inputsJson) as Record<string, unknown>;
      const result = JSON.parse(v.resultsJson) as ValuationResult;
      const decision = computeDecision(answers, result, state);
      if (!decision.ready) throw new HttpError(400, `لا يمكن القرار النهائي: ${decision.reasons.join(' · ')}`);
      await prisma.valuation.update({ where: { id }, data: { verificationJson: JSON.stringify(state), status: 'نهائي', finalDecision: decision.level, verifiedAt: new Date() } });
      await audit(session, 'Valuation', id, `قرار نهائي: ${decision.level}`, null, decision);
      return payload(await prisma.valuation.findUniqueOrThrow({ where: { id }, include: { documents: { select: { id: true, itemKey: true, name: true, mime: true, size: true, createdAt: true } } } }));
    }

    throw new HttpError(400, 'إجراء غير معروف');
  });
}

