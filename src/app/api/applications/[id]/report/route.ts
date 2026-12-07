import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { assertApplicationAccess } from '@/lib/authz';
import { buildEngineInput } from '@/lib/mapping';
import { runEngine } from '@/lib/engine/engine';
import { buildExcelReport, buildHtmlReport } from '@/lib/reports';
import { execFile } from 'child_process';
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { promisify } from 'util';

const exec = promisify(execFile);

/**
 * تقرير الطلب: Excel (دائمًا) و PDF.
 * تحويل HTML ← PDF يحتاج LibreOffice (`soffice`) وهو غير متاح على بيئات Serverless مثل Vercel،
 * لذا عند غيابه نُعيد تقرير HTML كاملًا (RTL) قابلًا للطباعة/الحفظ كـ PDF بدل إسقاط الطلب بـ500.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const { id } = await params;
  await assertApplicationAccess(s, id);
  const format = new URL(req.url).searchParams.get('format') ?? 'xlsx';
  const input = await buildEngineInput(id);
  if (!input) return new Response('الطلب غير موجود', { status: 404 });
  const app = await prisma.application.findUniqueOrThrow({ where: { id }, include: { company: true } });
  const out = runEngine(input);
  const meta = { code: app.code, name: app.company.name };
  const vRow = await prisma.valuation.findFirst({
    where: { companyName: { equals: app.company.name, mode: 'insensitive' } },
    orderBy: { createdAt: 'desc' },
  });
  const valuation = vRow
    ? {
        code: vRow.code,
        valueLow: vRow.valueLow,
        valueMid: vRow.valueMid,
        valueHigh: vRow.valueHigh,
        investorStakePct: (JSON.parse(vRow.resultsJson) as { investorStakePct: number | null }).investorStakePct,
        asOf: vRow.createdAt.toISOString().slice(0, 10),
      }
    : null;
  if (format === 'xlsx') {
    const buf = await buildExcelReport(input, out, meta, valuation);
    return new Response(new Uint8Array(buf), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="report-${app.code}.xlsx"`,
      },
    });
  }
  if (format === 'pdf') {
    const html = buildHtmlReport(input, out, meta, valuation);
    // HTML عربي RTL ← PDF عبر LibreOffice (يدعم تشكيل العربية بشكل صحيح)
    let dir: string | null = null;
    try {
      dir = await mkdtemp(join(tmpdir(), 'crp-'));
      const htmlPath = join(dir, 'report.html');
      await writeFile(htmlPath, html, 'utf8');
      await exec('soffice', ['--headless', '--convert-to', 'pdf:writer_web_pdf_Export', '--outdir', dir, htmlPath], {
        timeout: 120000,
      });
      const pdf = await readFile(join(dir, 'report.pdf'));
      return new Response(new Uint8Array(pdf), {
        headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="report-${app.code}.pdf"` },
      });
    } catch {
      // لا LibreOffice على هذا الخادم: أرسل HTML جاهزًا للطباعة (المتصفح يحفظه PDF بجودة كاملة)
      const banner = `<div style="margin:0 0 16px;padding:10px 14px;border:1px solid #f0c36d;background:#fff8e6;border-radius:8px;font-size:12px">
توليد PDF آليًا غير متاح على هذا الخادم (LibreOffice غير مثبَّت). استخدم <b>طباعة المتصفح ← حفظ كـ PDF</b> للحصول على نفس التقرير بجودة كاملة.
</div>`;
      const printable = html.replace('<body>', `<body>${banner}`);
      return new Response(printable, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Disposition': `inline; filename="report-${app.code}.html"`,
          'X-Report-Format': 'html-fallback',
        },
      });
    } finally {
      if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }
  return new Response('صيغة غير مدعومة', { status: 400 });
}

