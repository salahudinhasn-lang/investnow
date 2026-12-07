import { prisma } from '@/lib/db';
import { requireWriter, HttpError } from '@/lib/auth';
import { assertApplicationAccess } from '@/lib/authz';
import { handle } from '@/lib/api';
import { audit } from '@/lib/audit';
import ExcelJS from 'exceljs';

// حقول قالب القوائم (V25) بالعربية والإنجليزية
const MAX_UPLOAD = 5 * 1024 * 1024;
const FIELD_ALIASES: Record<string, string> = {
  'الإيرادات': 'rev', 'Revenue': 'rev', 'rev': 'rev',
  'تكلفة المبيعات': 'cogs', 'COGS': 'cogs', 'cogs': 'cogs',
  'مصاريف البيع والإدارة': 'sga', 'SG&A': 'sga', 'sga': 'sga',
  'الإهلاك': 'da', 'D&A': 'da', 'da': 'da',
  'إيرادات/مصاريف أخرى': 'other', 'other': 'other',
  'مصروف الفوائد': 'int', 'Interest': 'int', 'int': 'int',
  'الزكاة/الضريبة': 'tax', 'tax': 'tax',
  'النقد': 'cash', 'Cash': 'cash', 'cash': 'cash',
  'استثمارات قصيرة الأجل': 'sti', 'sti': 'sti',
  'الذمم المدينة': 'ar', 'AR': 'ar', 'ar': 'ar',
  'المخزون': 'inv', 'Inventory': 'inv', 'inv': 'inv',
  'أصول متداولة أخرى': 'oca', 'oca': 'oca',
  'أصول ثابتة': 'nfa', 'nfa': 'nfa',
  'أصول غير متداولة أخرى': 'onca', 'onca': 'onca',
  'الذمم الدائنة': 'ap', 'AP': 'ap', 'ap': 'ap',
  'دين قصير الأجل': 'std', 'std': 'std',
  'الجزء المتداول من الدين طويل الأجل': 'cltd', 'cltd': 'cltd',
  'خصوم متداولة أخرى': 'ocl', 'ocl': 'ocl',
  'دين طويل الأجل': 'ltd', 'ltd': 'ltd',
  'خصوم غير متداولة أخرى': 'oncl', 'oncl': 'oncl',
  'رأس المال': 'cap', 'cap': 'cap',
  'الأرباح المحتفظ بها': 're', 're': 're',
  'التدفق التشغيلي': 'cfo', 'CFO': 'cfo', 'cfo': 'cfo',
  'النفقات الرأسمالية': 'capex', 'capex': 'capex',
  'الأقساط المدفوعة': 'prin', 'prin': 'prin',
  'التوزيعات': 'div', 'div': 'div',
  'زيادة حقوق ملكية': 'neweq', 'neweq': 'neweq',
  'دين جديد': 'newdebt', 'newdebt': 'newdebt',
};

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireWriter('ANALYST', 'REVIEWER', 'POLICY_MANAGER');
    const { id } = await params;
    await assertApplicationAccess(s, id, { write: true });
    const declared = Number(req.headers.get('content-length') ?? '0');
    if (declared > MAX_UPLOAD) throw new HttpError(413, 'حجم الملف يتجاوز 5 ميجابايت');
    const form = await req.formData();
    const file = form.get('file') as File | null;
    const kind = String(form.get('kind') ?? 'تاريخية');
    if (!file) throw new HttpError(400, 'لم يُرفق ملف');
    if (file.size > MAX_UPLOAD) throw new HttpError(413, 'حجم الملف يتجاوز 5 ميجابايت');
    if (!/\.xlsx$/i.test(file.name)) throw new HttpError(415, 'يُقبل ملف Excel بصيغة xlsx فقط');
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(await file.arrayBuffer());
    } catch {
      throw new HttpError(400, 'تعذر قراءة ملف Excel — تأكد أنه ملف xlsx صالح');
    }
    const ws = wb.worksheets[0];
    if (!ws) throw new HttpError(400, 'الملف فارغ');
    // الصف الأول: الحقول — العمود الأول: السنة
    const header = ws.getRow(1).values as (string | undefined)[];
    const colField: Record<number, string> = {};
    for (let c = 2; c < header.length; c++) {
      const h = String(header[c] ?? '').trim();
      if (FIELD_ALIASES[h]) colField[c] = FIELD_ALIASES[h];
    }
    if (Object.keys(colField).length === 0) throw new HttpError(400, 'لم يُعرف أي عمود مالي — استخدم القالب المرفق');
    const results: { year: number; balanceDiff: number }[] = [];
    for (let r = 2; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const year = Number(row.getCell(1).value);
      if (!year || Number.isNaN(year)) continue;
      const fields: Record<string, number | null> = {};
      for (const f of ['rev', 'cogs', 'sga', 'da', 'other', 'int', 'tax', 'cash', 'sti', 'ar', 'inv', 'oca', 'nfa', 'onca', 'ap', 'std', 'cltd', 'ocl', 'ltd', 'oncl', 'cap', 're', 'cfo', 'capex', 'prin', 'div', 'neweq', 'newdebt']) fields[f] = null;
      for (const [c, f] of Object.entries(colField)) {
        const v = row.getCell(Number(c)).value;
        const num = typeof v === 'number' ? v : typeof v === 'string' && v !== '' ? Number(v.replace(/,/g, '')) : null;
        fields[f] = num !== null && !Number.isNaN(num) ? num : null;
      }
      const assets = (fields.cash ?? 0) + (fields.sti ?? 0) + (fields.ar ?? 0) + (fields.inv ?? 0) + (fields.oca ?? 0) + (fields.nfa ?? 0) + (fields.onca ?? 0);
      const liab = (fields.ap ?? 0) + (fields.std ?? 0) + (fields.cltd ?? 0) + (fields.ocl ?? 0) + (fields.ltd ?? 0) + (fields.oncl ?? 0) + (fields.cap ?? 0) + (fields.re ?? 0);
      results.push({ year, balanceDiff: assets - liab });
      await prisma.financialStatement.upsert({
        where: { applicationId_kind_year: { applicationId: id, kind, year } },
        create: { applicationId: id, kind, year, label: String.fromCharCode(69 + results.length - 1), sourceType: kind === 'توقعات' ? 'توقعات الشركة' : 'غير مدققة', fields: JSON.stringify(fields) },
        update: { fields: JSON.stringify(fields) },
      });
    }
    await audit(s, 'FinancialStatement', id, 'استيراد Excel', null, { file: file.name, rows: results.length });
    return { imported: results, rows: results.length };
  });
}
