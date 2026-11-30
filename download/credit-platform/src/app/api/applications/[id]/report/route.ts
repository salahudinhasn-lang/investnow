import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { buildEngineInput } from '@/lib/mapping';
import { runEngine } from '@/lib/engine/engine';
import { buildExcelReport, buildHtmlReport } from '@/lib/reports';
import { execFile } from 'child_process';
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { promisify } from 'util';

const exec = promisify(execFile);

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const { id } = await params;
  const format = new URL(req.url).searchParams.get('format') ?? 'xlsx';
  const input = await buildEngineInput(id);
  if (!input) return new Response('الطلب غير موجود', { status: 404 });
  const app = await prisma.application.findUniqueOrThrow({ where: { id }, include: { company: true } });
  const out = runEngine(input);
  const meta = { code: app.code, name: app.company.name };
  if (format === 'xlsx') {
    const buf = await buildExcelReport(input, out, meta);
    return new Response(new Uint8Array(buf), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="report-${app.code}.xlsx"`,
      },
    });
  }
  if (format === 'pdf') {
    // HTML عربي RTL ← PDF عبر LibreOffice (يدعم تشكيل العربية بشكل صحيح)
    const html = buildHtmlReport(input, out, meta);
    const dir = await mkdtemp(join(tmpdir(), 'crp-'));
    try {
      const htmlPath = join(dir, 'report.html');
      await writeFile(htmlPath, html, 'utf8');
      await exec('soffice', ['--headless', '--convert-to', 'pdf:writer_web_pdf_Export', '--outdir', dir, htmlPath], { timeout: 120000 });
      const pdf = await readFile(join(dir, 'report.pdf'));
      return new Response(new Uint8Array(pdf), {
        headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="report-${app.code}.pdf"` },
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
  return new Response('صيغة غير مدعومة', { status: 400 });
}
