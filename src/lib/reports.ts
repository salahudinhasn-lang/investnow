import ExcelJS from 'exceljs';
import { EngineOutput, EngineInput } from '@/lib/engine/types';

/**
 * مولّد التقارير: تقرير ائتماني Excel (بصيغة RTL) وتقرير HTML للطباعة إلى PDF
 * (تحويل HTML ← PDF يتم عبر LibreOffice headless لدعم العربية RTL بشكل صحيح).
 */

export interface ReportValuation {
  code: string;
  valueLow: number;
  valueMid: number;
  valueHigh: number;
  investorStakePct: number | null;
  asOf?: string;
}

export async function buildExcelReport(input: EngineInput, out: EngineOutput, meta: { code: string; name: string }, valuation?: ReportValuation | null): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.views = [{ rightToLeft: true } as unknown as ExcelJS.WorkbookView];
  const num = '#,##0';

  // غلاف
  const cover = wb.addWorksheet('الغلاف');
  cover.columns = [{ width: 30 }, { width: 40 }];
  const add = (a: string, b: string | number | null) => cover.addRow([a, b ?? '']);
  add('التقرير الائتماني الشامل', '');
  cover.mergeCells('A1:B1');
  cover.getCell('A1').font = { bold: true, size: 16 };
  add('رمز الطلب', meta.code);
  add('الشركة', meta.name);
  add('القطاع', input.company.sector);
  add('نوع الطلب', input.application.type);
  add('المبلغ المطلوب', input.application.amount ?? '');
  add('المدة (شهر)', input.application.tenorMonths ?? '');
  add('المرحلة', out.stage.stage);
  add('أساس المرحلة', out.stage.basis);
  add('النمو التاريخي', out.stage.histGrowth === null ? '' : (out.stage.histGrowth * 100).toFixed(1) + '%');
  add('نمو التوقعات المعتمد', out.stage.forecastGrowthApproved === null ? '' : (out.stage.forecastGrowthApproved * 100).toFixed(1) + '%');
  add('النمو المرجّح', out.stage.weightedGrowth === null ? '' : (out.stage.weightedGrowth * 100).toFixed(1) + '%');
  add('الدرجة الكلية', out.totalScore);
  add('وسم الدرجة', out.decision.scoreLabel);
  add('التوصية', out.decision.level);

  // المحاور
  const axes = wb.addWorksheet('المحاور');
  axes.columns = [{ width: 28 }, { width: 12 }, { width: 14 }, { width: 14 }, { width: 10 }];
  axes.addRow(['المحور', 'الوزن', 'الدرجة', 'تغطية التحقق', 'عدد البنود']);
  for (const a of out.axes) {
    axes.addRow([a.name, a.weight, a.score ?? '—', a.verificationCoverage ?? '', a.scoredCount]);
  }
  axes.addRow(['الكلية', '', out.totalScore ?? '—', '', '']);

  // المؤشرات المالية التاريخية
  const hist = wb.addWorksheet('مؤشرات التاريخ');
  hist.columns = [{ width: 34 }, { width: 10 }, { width: 12 }, { width: 10 }, { width: 10 }, { width: 12 }, { width: 14 }, { width: 12 }];
  hist.addRow(['المؤشر', 'الوزن', 'الأساس', 'الخام', 'التذبذب', 'الخصومات', 'النهائية', 'التحقق']);
  for (const s of out.histScores) {
    hist.addRow([
      s.name, s.weight, s.baseline ?? '—', s.rawGrade ?? '—',
      s.volatility === null ? '' : (s.volatility * 100).toFixed(1) + '%',
      (s.volatilityDiscount + s.shortHistoryDiscount + s.internalDataDiscount) || '',
      s.finalGrade ?? '—', s.verification,
    ]);
  }

  // المؤشرات المتوقعة
  const fc = wb.addWorksheet('مؤشرات التوقع');
  fc.columns = [{ width: 34 }, { width: 10 }, { width: 12 }, { width: 10 }, { width: 10 }, { width: 14 }, { width: 12 }];
  fc.addRow(['المؤشر', 'الوزن', 'القيمة', 'الخام', 'المرجع', 'المعدلة بالثقة', 'النهائية']);
  for (const s of out.forecastScores) {
    fc.addRow([s.name, s.weight, s.baseline ?? '—', s.rawGrade ?? '—', s.referenceGrade ?? '—', s.adjustedGrade ?? '—', s.finalGrade ?? '—']);
  }

  // الأسئلة
  const qs = wb.addWorksheet('الأسئلة');
  qs.columns = [{ width: 8 }, { width: 20 }, { width: 46 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 30 }];
  qs.addRow(['البند', 'المحور', 'السؤال', 'الوزن الفعال', 'الدرجة', 'التحقق', 'الأهمية', 'الإجابة/الحالة']);
  for (const r of out.activation) {
    if (r.weight <= 0) continue;
    qs.addRow([r.questionId, r.section, out.activation.length ? '' : '', r.effWeight ?? '', r.grade ?? '', r.verification, r.importance, r.answered ? 'مجاب' : 'بلا إجابة']);
  }

  // الأسباب والقرار
  const rs = wb.addWorksheet('الأسباب والقرار');
  rs.columns = [{ width: 10 }, { width: 60 }, { width: 16 }, { width: 24 }];
  rs.addRow(['#', 'السبب', 'المصدر', 'الإجراء']);
  out.decision.reasons.forEach((r, i) => rs.addRow([i + 1, r.title + (r.detail ? ' — ' + r.detail : ''), `${r.source} ${r.sourceId}`, r.action]));
  rs.addRow([]);
  rs.addRow(['القرار', out.decision.level, out.totalScore ?? '', out.decision.scoreLabel]);

  // الفحوصات
  // التقييم المالي إن وُجد
  if (valuation) {
    const vs = wb.addWorksheet('التقييم المالي');
    vs.addRow(['الرمز', 'أدنى', 'أوسط', 'أعلى', 'حصة المستثمر', 'تاريخ']);
    vs.addRow([valuation.code, valuation.valueLow, valuation.valueMid, valuation.valueHigh, valuation.investorStakePct ?? '', valuation.asOf ?? '']);
    vs.getColumn(2).numFmt = num; vs.getColumn(3).numFmt = num; vs.getColumn(4).numFmt = num;
  }

  const ch = wb.addWorksheet('الفحوصات');
  ch.columns = [{ width: 46 }, { width: 10 }, { width: 10 }, { width: 40 }];
  ch.addRow(['الفحص', 'الشدة', 'النتيجة', 'التفصيل']);
  for (const c of out.checks) ch.addRow([c.name, c.severity, c.passed ? 'ناجح' : 'فاشل', c.detail]);

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

/** تقرير HTML للطباعة إلى PDF عبر LibreOffice — عربي RTL كامل */
export function buildHtmlReport(input: EngineInput, out: EngineOutput, meta: { code: string; name: string }, valuation?: ReportValuation | null): string {
  const pct = (v: number | null) => (v === null ? '—' : (v * 100).toFixed(1) + '%');
  const fmt = (v: number | null) => (v === null ? '—' : v.toLocaleString('ar-SA', { maximumFractionDigits: 2 }));
  const rows = out.decision.reasons.map((r, i) =>
    `<tr><td>${i + 1}</td><td>${r.title}${r.detail ? ' — ' + r.detail : ''}</td><td>${r.source} ${r.sourceId ?? ''}</td><td>${r.action}</td></tr>`).join('') || '<tr><td colspan="4">لا أسباب</td></tr>';
  const axesRows = out.axes.map((a) =>
    `<tr><td>${a.name}</td><td>${pct(a.weight)}</td><td>${a.score === null ? '—' : a.score.toFixed(2)}</td><td>${a.verificationCoverage === null ? '—' : pct(a.verificationCoverage)}</td></tr>`).join('');
  const histRows = out.histScores.map((s) =>
    `<tr><td>${s.name}</td><td>${pct(s.weight)}</td><td>${s.baseline === null ? '—' : fmt(s.baseline)}</td><td>${s.rawGrade ?? '—'}</td><td>${s.finalGrade ?? '—'}</td><td>${s.verification}</td></tr>`).join('');
  const fcRows = out.forecastScores.map((s) =>
    `<tr><td>${s.name}</td><td>${pct(s.weight)}</td><td>${s.baseline === null ? '—' : fmt(s.baseline)}</td><td>${s.rawGrade ?? '—'}</td><td>${s.adjustedGrade === null ? '—' : s.adjustedGrade.toFixed(2)}</td><td>${s.finalGrade ?? '—'}</td></tr>`).join('');
  const checkRows = out.checks.map((c) =>
    `<tr><td>${c.name}</td><td>${c.severity}</td><td>${c.passed ? 'ناجح' : 'فاشل'}</td><td>${c.detail}</td></tr>`).join('');

  return `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8">
<title>التقرير الائتماني — ${meta.code}</title>
<style>
  body { font-family: 'Cairo', 'Noto Sans Arabic', sans-serif; direction: rtl; margin: 24px; font-size: 12px; color: #1a1a2e; }
  h1 { font-size: 20px; border-bottom: 3px solid #1f4ed6; padding-bottom: 8px; }
  h2 { font-size: 15px; color: #1f4ed6; margin-top: 22px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #c9d4ee; padding: 4px 8px; text-align: right; }
  th { background: #eef3ff; }
  .score { font-size: 26px; font-weight: 800; color: #1f4ed6; }
  .badge { display: inline-block; padding: 3px 12px; border-radius: 12px; background: #eef3ff; margin-inline-start: 8px; }
  .warn { color: #b45309; }
  .stop { color: #b91c1c; font-weight: 700; }
</style></head><body>
<h1>التقرير الائتماني الشامل — ${meta.name} <span class="badge">${meta.code}</span></h1>
<p><b>القطاع:</b> ${input.company.sector} | <b>نوع الطلب:</b> ${input.application.type} | <b>المبلغ:</b> ${fmt(input.application.amount)} | <b>المدة:</b> ${input.application.tenorMonths ?? '—'} شهر | <b>الضمان:</b> ${input.application.collateralType || '—'}</p>
<p><b>المرحلة:</b> ${out.stage.stage} (${out.stage.basis}) | <b>النمو التاريخي:</b> ${pct(out.stage.histGrowth)} | <b>التوقعات المعتمد:</b> ${pct(out.stage.forecastGrowthApproved)} | <b>المرجّح:</b> ${pct(out.stage.weightedGrowth)}</p>
<p><span class="score">${out.totalScore === null ? '—' : out.totalScore.toFixed(2)}</span> / 9 <span class="badge ${out.decision.scoreLabel === 'غير معتمدة' ? 'stop' : ''}">${out.decision.scoreLabel}</span> <span class="badge">التوصية: ${out.decision.level}</span></p>

<h2>المحاور والأوزان الفعالة</h2>
<table><tr><th>المحور</th><th>الوزن</th><th>الدرجة</th><th>تغطية التحقق</th></tr>${axesRows}</table>

<h2>المؤشرات المالية التاريخية</h2>
<table><tr><th>المؤشر</th><th>الوزن</th><th>القيمة الأساس</th><th>الدرجة الخام</th><th>النهائية</th><th>التحقق</th></tr>${histRows}</table>

<h2>المؤشرات المالية المتوقعة</h2>
<table><tr><th>المؤشر</th><th>الوزن</th><th>القيمة</th><th>الخام</th><th>المعدلة</th><th>النهائية</th></tr>${fcRows}</table>

<h2>الأسباب الحيّة (مرتبة بالأثر)</h2>
<table><tr><th>#</th><th>السبب</th><th>المصدر</th><th>الإجراء</th></tr>${rows}</table>

<h2>فحوصات السلامة</h2>
<table><tr><th>الفحص</th><th>الشدة</th><th>النتيجة</th><th>التفصيل</th></tr>${checkRows}</table>

${valuation ? `<h2>التقييم المالي للشركة</h2>
<table><tr><th>الرمز</th><th>أدنى</th><th>أوسط</th><th>أعلى</th><th>حصة المستثمر</th></tr>
<tr><td>${valuation.code}</td><td>${fmt(valuation.valueLow)}</td><td>${fmt(valuation.valueMid)}</td><td>${fmt(valuation.valueHigh)}</td><td>${valuation.investorStakePct === null ? '—' : (valuation.investorStakePct * 100).toFixed(1) + '%'}</td></tr></table>
<p>تقييم استرشادي بستة أساليب وأوزان المرحلة، وليس تقرير تقييم معتمدًا.</p>` : '<h2>التقييم المالي للشركة</h2><p>لا يوجد تقييم مالي محفوظ لهذه الشركة.</p>'}

<p class="warn">المحرك: ${out.engineVersion} — كل الحدود والأوزان من إعدادات السياسة المعتمدة، والدرجة تُعرض بوسم «${out.decision.scoreLabel}».</p>
</body></html>`;
}
