import { PolicyBundle, ReferenceData, SectorRefRow, AnswerRow, QuestionDef, OptionDef, DocumentStatus, DocumentDef } from './types';
import { clampSectorCoef } from './tables';

/**
 * القسم 10 — المرجع القطاعي: المعامل = مؤشر القطاع ÷ مؤشر السوق مقيّدًا بين حدّي الإعدادات،
 * ويُطبَّق على المؤشرات الموسومة «مرجعية قطاعية» (الهوامش والمصاريف والتدفق وأيام الدوران
 * ودورة التحويل ونمو المبيعات وCAGR). القيم أولية للاختبار وليست خليجية — قابلة للتحرير.
 */
export function sectorCoefficients(
  sector: string, sectorRefs: SectorRefRow[], policy: PolicyBundle,
): { coefficients: Record<string, number>; notes: string[] } {
  const coefficients: Record<string, number> = {};
  const notes: string[] = [];
  if (sector === 'عام') {
    notes.push('القطاع «عام»: المعامل محايد = 1 لكل المؤشرات (السوق نفسه).');
    return { coefficients, notes };
  }
  const rows = sectorRefs.filter((r) => r.sector === sector);
  if (rows.length === 0 && sector !== 'عام') {
    notes.push(`لا مرجع قطاعي مسجّل للقطاع «${sector}» — معامل محايد 1.`);
  }
  for (const r of rows) {
    const raw = r.marketValue !== 0 ? r.sectorValue / r.marketValue : 1;
    coefficients[r.indicatorKey] = clampSectorCoef(raw, policy);
    if (Math.abs(coefficients[r.indicatorKey] - raw) > 1e-9) {
      notes.push(`المعامل لمؤشر ${r.indicatorKey} قُيِّد من ${raw.toFixed(3)} إلى ${coefficients[r.indicatorKey]}`);
    }
  }
  return { coefficients, notes };
}

/**
 * درجة الإجابة النوعية من الخيار المختار (reference_data.json → options).
 * السؤالان 27 و34 وصفيان بلا خيارات بوزن صفر.
 */
export function questionGrade(q: QuestionDef, options: Record<string, OptionDef[]>, answer: string | null): number | null {
  if (!answer) return null;
  const set = options[String(q.id)];
  if (!set) return null;
  const hit = set.find((o) => o.label === answer);
  return hit ? hit.grade : null;
}

/**
 * معامل التحقق من ربط المستندات — القسم 7 [معتمد]:
 * وضع «primary»: المستند الأول المرتبط بالبند هو أساس التحقق (مفقود ⇒ غير متحقق؛ جزئي ⇒ تنزل «متحقق» إلى «جزئي»).
 * وضع «strict»: أسوأ حالة بين كل المستندات المرتبطة (غير المنطبقة تُتجاهل).
 */
export function docVerificationForItem(
  links: { kind: string; id: number } | null,
  docDefs: DocumentDef[],
  documents: Record<string, DocumentStatus>,
  mode: string,
): number {
  if (!links) return 1;
  const linked = docDefs.filter((d) => d.links.some((l) => l.kind === links.kind && l.id === links.id));
  if (linked.length === 0) return 1;
  const active = linked.filter((d) => documents[d.name] !== undefined && documents[d.name] !== 'غير منطبق');
  if (active.length === 0) return 1;
  const statuses = active.map((d) => documents[d.name]);
  if (mode === 'strict') {
    if (statuses.includes('مفقود')) return 0;
    if (statuses.includes('جزئي')) return 0.5;
    return 1;
  }
  // primary: المستند الأول في ترتيب التعريف هو الأساس
  const primary = statuses[0];
  if (primary === 'مفقود') return 0;
  if (primary === 'جزئي') return 0.5;
  return 1;
}

/** تحديد الأهمية H/M/L للسؤال من وزنه (قسم 4): H ≥ impH، M ≥ impM وإلا L */
export function questionImportance(weight: number, policy: PolicyBundle): 'H' | 'M' | 'L' {
  if (weight >= policy.gates.impH) return 'H';
  if (weight >= policy.gates.impM) return 'M';
  return 'L';
}

/**
 * تفعيل الأسئلة وإعادة توزيع الأوزان داخل المحور — القسم 3.3:
 * المعامل 0 = استبعاد (لا يُحتسب ولا تُطلب إجابته ولا تُفعّل عنايته) ويعاد توزيع وزنه بالتناسب:
 * الوزن الفعال = الوزن × المعامل ÷ مجموع (الوزن × المعامل) للمحور.
 */
/** تحويل المرحلة العربية إلى مفتاح معامل المرحلة */
export function stageCoeffKey(stage: 'ناشئة' | 'نمو' | 'ناضجة'): 'nascent' | 'growth' | 'mature' {
  return stage === 'ناشئة' ? 'nascent' : stage === 'ناضجة' ? 'mature' : 'growth';
}

export function activateQuestions(
  stage: 'ناشئة' | 'نمو' | 'ناضجة',
  reference: ReferenceData,
  answers: AnswerRow[],
  policy: PolicyBundle,
  docDefs: DocumentDef[],
  documents: Record<string, DocumentStatus>,
): { rows: import('./types').ActivationRow[]; excluded: { questionId: number; reason: string }[] } {
  const answerMap = new Map(answers.map((a) => [a.questionId, a]));
  const rows: import('./types').ActivationRow[] = [];
  const excluded: { questionId: number; reason: string }[] = [];
  const sk = stageCoeffKey(stage);

  // المجموع لكل محور من (الوزن × المعامل) للأسئلة الفعّالة ذات الوزن
  const axisSum: Record<string, number> = {};
  for (const q of reference.questions) {
    if (q.weight <= 0) continue;
    const coeffSet = policy.stageCoeffs[String(q.id)];
    const c = coeffSet ? (coeffSet[sk] ?? 1) : 1;
    if (c > 0) {
      axisSum[q.section] = (axisSum[q.section] ?? 0) + q.weight * c;
    }
  }

  for (const q of reference.questions) {
    const a = answerMap.get(q.id);
    const coeffSet = policy.stageCoeffs[String(q.id)];
    const coeff = coeffSet ? (coeffSet[sk] ?? 1) : 1;
    const active = q.weight > 0 && coeff > 0;
    const answered = a !== undefined && a.applicable && a.answer !== null && a.answer !== '';
    const grade = answered ? questionGrade(q, reference.options, a!.answer) : null;
    const answerVer = !answered ? 0 : a!.verification === 'متحقق' ? 1 : a!.verification === 'جزئي' ? 0.5 : 0;
    const docVer = docVerificationForItem({ kind: 'q', id: q.id }, docDefs, documents, policy.proforma.docLinkMode);
    const verification = Math.min(answerVer, docVer);
    const effWeight = active && axisSum[q.section] ? (q.weight * coeff) / axisSum[q.section] : null;
    const imp = questionImportance(q.weight, policy);
    // تبرير إلزامي لبنود H/M دون درجة 5
    const justificationMissing = active && answered && imp !== 'L' && grade !== null && grade < policy.gates.hmGrade && !(a!.justification && a!.justification.trim().length > 0);
    rows.push({
      questionId: q.id,
      section: q.section,
      weight: q.weight,
      coeff: coeffSet ?? { nascent: 1, growth: 1, mature: 1 },
      activeCoeff: coeff,
      active,
      effWeight,
      answered,
      applicable: a !== undefined ? a.applicable : true,
      grade,
      answerVerification: answerVer,
      docVerification: docVer,
      verification,
      importance: imp,
      justificationMissing,
    });
    if (!active && q.weight > 0) {
      excluded.push({ questionId: q.id, reason: `معامل المرحلة «${stage}» = ${coeff} (استبعاد)` });
    }
  }
  return { rows, excluded };
}
