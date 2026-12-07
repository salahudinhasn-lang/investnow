#!/usr/bin/env node
/**
 * تنظيف سجلات الفحص (بيانات اختبار أنشأتها أداة smoke-e2e).
 *
 *   node scripts/cleanup-test-data.mjs            # عرض فقط (بلا حذف)
 *   node scripts/cleanup-test-data.mjs --apply    # حذف فعلي
 *
 * لا يمسّ أي سجل لا يطابق بادئات أسماء الفحص المعروفة.
 */
import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.ts';
import { PrismaPg } from '@prisma/adapter-pg';

const APPLY = process.argv.includes('--apply');
const IDS = (process.argv.find((a) => a.startsWith('--ids=')) ?? '').replace('--ids=', '').split(',').map((s) => s.trim()).filter(Boolean);
const PREFIXES = ['شركة فحص شامل', 'شركة فحص تقييم', 'شركة اختبار أمني', 'Prod Flow Check'];

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL ?? '' }) });

const like = (p) => PREFIXES.map((x) => ({ name: { startsWith: x } }));
const likeVal = (p) => PREFIXES.map((x) => ({ companyName: { startsWith: x } }));

try {
  if (IDS.length) {
    const foundV = await prisma.valuation.findMany({ where: { id: { in: IDS } }, select: { id: true, code: true, companyName: true } });
    const foundA = await prisma.application.findMany({ where: { id: { in: IDS } }, select: { id: true, code: true, company: { select: { name: true } } } });
    console.log('معرّفات محددة:');
    for (const v of foundV) console.log(`  - تقييم ${v.code} (${v.companyName})`);
    for (const a of foundA) console.log(`  - طلب ${a.code} (${a.company.name})`);
    if (!APPLY) { console.log('\n(عرض فقط) أضف --apply للحذف الفعلي.'); }
    else {
      const appIds = foundA.map((a) => a.id);
      const valIds = foundV.map((v) => v.id);
      const companyIds = (await prisma.application.findMany({ where: { id: { in: appIds } }, select: { companyId: true } })).map((x) => x.companyId);
      await prisma.$transaction(async (tx) => {
        if (appIds.length) {
          await tx.decision.deleteMany({ where: { applicationId: { in: appIds } } });
          await tx.gateCheck.deleteMany({ where: { applicationId: { in: appIds } } });
          await tx.questionAnswer.deleteMany({ where: { applicationId: { in: appIds } } });
          await tx.financialStatement.deleteMany({ where: { applicationId: { in: appIds } } });
          await tx.documentState.deleteMany({ where: { applicationId: { in: appIds } } });
          await tx.agingReport.deleteMany({ where: { applicationId: { in: appIds } } });
          await tx.application.deleteMany({ where: { id: { in: appIds } } });
        }
        if (valIds.length) {
          await tx.valuationDocument.deleteMany({ where: { valuationId: { in: valIds } } });
          await tx.valuation.deleteMany({ where: { id: { in: valIds } } });
        }
        if (companyIds.length) await tx.company.deleteMany({ where: { id: { in: companyIds } } });
        await tx.auditLog.deleteMany({ where: { entityId: { in: [...appIds, ...valIds] } } });
      });
      console.log('\n✔ حُذفت السجلات المحددة.');
    }
    await prisma.$disconnect();
    process.exit(0);
  }

  const companies = await prisma.company.findMany({
    where: { OR: PREFIXES.map((x) => ({ name: { startsWith: x } })) },
    include: { applications: { select: { id: true, code: true } } },
  });
  const valuations = await prisma.valuation.findMany({
    where: { OR: PREFIXES.map((x) => ({ companyName: { startsWith: x } })) },
    select: { id: true, code: true, companyName: true },
  });

  console.log(`طلبات فحص: ${companies.reduce((n, c) => n + c.applications.length, 0)} · تقييمات فحص: ${valuations.length}`);
  for (const c of companies) console.log(`  - ${c.name} → ${c.applications.map((a) => a.code).join(', ') || '—'}`);
  for (const v of valuations) console.log(`  - ${v.companyName} → ${v.code}`);

  if (!companies.length && !valuations.length) {
    console.log('لا شيء لتنظيفه.');
  } else if (!APPLY) {
    console.log('\n(عرض فقط) أضف --apply للحذف الفعلي.');
  } else {
    const appIds = companies.flatMap((c) => c.applications.map((a) => a.id));
    await prisma.$transaction(async (tx) => {
      if (appIds.length) {
        await tx.decision.deleteMany({ where: { applicationId: { in: appIds } } });
        await tx.gateCheck.deleteMany({ where: { applicationId: { in: appIds } } });
        await tx.questionAnswer.deleteMany({ where: { applicationId: { in: appIds } } });
        await tx.financialStatement.deleteMany({ where: { applicationId: { in: appIds } } });
        await tx.documentState.deleteMany({ where: { applicationId: { in: appIds } } });
        await tx.agingReport.deleteMany({ where: { applicationId: { in: appIds } } });
        await tx.application.deleteMany({ where: { id: { in: appIds } } });
      }
      if (valuations.length) {
        await tx.valuationDocument.deleteMany({ where: { valuationId: { in: valuations.map((v) => v.id) } } });
        await tx.valuation.deleteMany({ where: { id: { in: valuations.map((v) => v.id) } } });
      }
      await tx.company.deleteMany({ where: { id: { in: companies.map((c) => c.id) } } });
      await tx.auditLog.deleteMany({ where: { entityId: { in: [...appIds, ...valuations.map((v) => v.id)] } } });
    });
    console.log('\n✔ حُذفت سجلات الفحص.');
  }
} catch (e) {
  console.error('✖ فشل:', e.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
