import { CompanyData, PolicyBundle, Stage, StageStep } from './types';

/**
 * تحديد المرحلة من نمو الإيرادات — القسم 3.1 حرفيًا:
 * 1) النمو التاريخي: آخر سنة (افتراضي) أو CAGR للسنوات الصالحة.
 * 2) نمو التوقعات: CAGR من إيراد آخر سنة تاريخية إلى إيراد آخر سنة توقع.
 * 3) سقف التفاؤل: أقل من (نمو التوقعات، التاريخي + السقف).
 * 4) المرجّح = (وزن التاريخي × التاريخي + وزن التوقع × المعتمد) — وزن التاريخي يجب أن يزيد (فحص إلزامي).
 * 5) التصنيف: ≥ t1 ناشئة؛ ≥ t2 نمو؛ أقل ناضجة.
 * 6) قصر التاريخ: أقل من سنتين ⇒ ناشئة مباشرة (قابل للإيقاف بالإعداد).
 * 7) الطريقة: آلي أو يدوي؛ غياب بيانات النمو ⇒ يدوية وإلا «نمو».
 */
export function determineStage(company: CompanyData, histRevenues: number[], forecastRevenues: number[], policy: PolicyBundle): StageStep {
  const sp = policy.stage;
  const notes: string[] = [];
  // الطريقة تحددها بيانات الشركة (آلي/يدوي) والسياسة تحمل الافتراضي
  const method = company.stageMethod && company.stageMethod.length > 0 ? company.stageMethod : sp.method;

  // النمو التاريخي
  let histGrowth: number | null = null;
  const validHist = histRevenues.filter((r) => r > 0);
  if (validHist.length >= 2) {
    if (sp.metric === 'CAGR') {
      histGrowth = Math.pow(validHist[validHist.length - 1] / validHist[0], 1 / (validHist.length - 1)) - 1;
    } else {
      histGrowth = validHist[validHist.length - 1] / validHist[validHist.length - 2] - 1;
    }
  }

  // نمو التوقعات
  let fcRaw: number | null = null;
  const lastHist = validHist.length > 0 ? validHist[validHist.length - 1] : null;
  const lastFc = forecastRevenues.filter((r) => r > 0);
  if (lastHist !== null && lastHist > 0 && lastFc.length >= 1) {
    const target = lastFc[lastFc.length - 1];
    const years = lastFc.length;
    if (target > 0 && years >= 1) {
      fcRaw = Math.pow(target / lastHist, 1 / years) - 1;
    }
  }

  // سقف التفاؤل
  let capApplied: number | null = null;
  let fcApproved: number | null = null;
  if (fcRaw !== null) {
    capApplied = histGrowth !== null ? histGrowth + sp.forecastCap : null;
    fcApproved = capApplied !== null ? Math.min(fcRaw, capApplied) : fcRaw;
  }

  // المرجّح
  let weighted: number | null = null;
  let hwUsed: number | null = null, fwUsed: number | null = null;
  if (histGrowth !== null && fcApproved !== null) {
    hwUsed = sp.histWeight; fwUsed = sp.forecastWeight;
    weighted = (hwUsed * histGrowth + fwUsed * fcApproved) / (hwUsed + fwUsed);
  } else if (histGrowth !== null) {
    hwUsed = 1; fwUsed = 0; weighted = histGrowth;
    notes.push('غياب التوقعات: يُستخدم النمو التاريخي وحده');
  } else if (fcApproved !== null) {
    hwUsed = 0; fwUsed = 1; weighted = fcApproved;
    notes.push('غياب التاريخ المالي: يُستخدم نمو التوقعات وحده');
  }

  const shortHistoryTriggered = validHist.length < sp.minYears && sp.shortHistory;

  // التصنيف
  let stage: Stage;
  let basis: string;
  if (method === 'يدوي' && company.stageManual) {
    stage = company.stageManual;
    basis = 'طريقة يدوية — المرحلة المختارة في بيانات الشركة';
  } else if (weighted === null && company.stageManual) {
    stage = company.stageManual;
    basis = 'غياب بيانات النمو — تُستخدم المرحلة اليدوية';
  } else if (weighted === null) {
    stage = 'نمو';
    basis = 'غياب بيانات النمو وغياب اليدوية — الافتراضي «نمو»';
  } else if (shortHistoryTriggered) {
    stage = 'ناشئة';
    basis = `قصر التاريخ المالي (${validHist.length} سنة < ${sp.minYears}) — ناشئة مباشرة`;
  } else if (weighted >= sp.t1) {
    stage = 'ناشئة';
    basis = `النمو المرجّح ${(weighted * 100).toFixed(1)}% ≥ ${(sp.t1 * 100).toFixed(0)}%`;
  } else if (weighted >= sp.t2) {
    stage = 'نمو';
    basis = `النمو المرجّح ${(weighted * 100).toFixed(1)}% بين ${(sp.t2 * 100).toFixed(0)}% و${(sp.t1 * 100).toFixed(0)}%`;
  } else {
    stage = 'ناضجة';
    basis = `النمو المرجّح ${(weighted * 100).toFixed(1)}% أقل من ${(sp.t2 * 100).toFixed(0)}%`;
  }
  if (method === 'يدوي' && company.stageManual && weighted !== null) {
    notes.push('المرحلة اليدوية تُغلب الحساب الآلي');
  }

  return {
    histGrowth,
    forecastGrowthRaw: fcRaw,
    forecastCapApplied: capApplied,
    forecastGrowthApproved: fcApproved,
    histWeightUsed: hwUsed,
    forecastWeightUsed: fwUsed,
    weightedGrowth: weighted,
    stage,
    basis,
    shortHistoryTriggered,
    manualOverride: method === 'يدوي' && company.stageManual !== null,
  };
}

/**
 * أوزان المحاور حسب المرحلة — القسم 3.2. وضع «ثابتة» يستخدم المجموعة أ أو ب من الإعدادات.
 */
export function axisWeightsForStage(stage: Stage, policy: PolicyBundle): Record<string, number> {
  const sp = policy.stage;
  if (sp.axesMode === 'ثابتة') {
    return sp.fixedSet === 'ب'
      ? { ...policy.axes.fixedB }
      : { ...policy.axes.fixedA };
  }
  const key = stage === 'ناشئة' ? 'nascent' : stage === 'ناضجة' ? 'mature' : 'growth';
  return { ...policy.axes[key] };
}
