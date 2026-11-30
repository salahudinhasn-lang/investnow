import { prisma } from './db';
import { loadAll, defaultPolicy, defaultSectorRefs, referenceWithVariant } from '@/lib/engine/defaults';
import {
  AnswerRow, AgingRow, ApplicationData, CompanyData, DocumentStatus, EngineInput, PolicyBundle, Statement,
} from '@/lib/engine/types';

/**
 * الجسر بين قاعدة البيانات والمحرك — نفس المسار الذي تمر به مدخلات الواجهة.
 * اختبار التكامل يعتمد على تطابق هذا التحويل مع المحرك المباشر.
 */

const FIELDS = ['rev', 'cogs', 'sga', 'da', 'other', 'int', 'tax', 'cash', 'sti', 'ar', 'inv', 'oca', 'nfa', 'onca', 'ap', 'std', 'cltd', 'ocl', 'ltd', 'oncl', 'cap', 're', 'cfo', 'capex', 'prin', 'div', 'neweq', 'newdebt'] as const;

/** السياسة الفعالة: نسخة الإعدادات المعتمدة الأخيرة، وإلا الافتراضية */
export async function activePolicy(policyVersionId?: string | null, policyJson?: string | null): Promise<PolicyBundle> {
  if (policyJson) return JSON.parse(policyJson) as PolicyBundle;
  if (policyVersionId) {
    const v = await prisma.policyVersion.findUnique({ where: { id: policyVersionId } });
    if (v) return JSON.parse(v.settingsJson) as PolicyBundle;
  }
  const v = await prisma.policyVersion.findFirst({
    where: { status: { in: ['معتمد رسميًا', 'معتمد مؤقتًا'] } },
    orderBy: [{ version: 'desc' }],
  });
  if (v) return JSON.parse(v.settingsJson) as PolicyBundle;
  return defaultPolicy();
}

export async function buildEngineInput(
  applicationId: string,
  opts?: { policy?: PolicyBundle; policyVersionId?: string | null; policyJson?: string | null },
): Promise<EngineInput | null> {
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    include: {
      company: true, statements: true, answers: true, documents: true, agings: true,
    },
  });
  if (!app) return null;
  const policy = opts?.policy ?? await activePolicy(opts?.policyVersionId, opts?.policyJson);

  const company: CompanyData = {
    name: app.company.name,
    commercialRegister: app.company.commercialRegister,
    sector: app.company.sector,
    stageMethod: app.company.stageMethod,
    stageManual: (app.company.stageManual as CompanyData['stageManual']) ?? null,
    goingConcernDoubt: app.company.goingConcernDoubt,
    defaultProbability: app.company.defaultProbability,
    topCustomer: app.company.topCustomer,
    top3Customers: app.company.top3Customers,
    topSupplier: app.company.topSupplier,
    ltmRevenue: app.company.ltmRevenue,
    ltmPrevRevenue: app.company.ltmPrevRevenue,
  };

  const application: ApplicationData = {
    type: app.type,
    amount: app.amount,
    tenorMonths: app.tenorMonths,
    uses: app.uses,
    collateralType: app.collateralType,
    collateralValue: app.collateralValue,
    financingInForecast: app.financingInForecast,
    nogoFlags: JSON.parse(app.nogoFlags || '{}'),
    pendingManualChecks: JSON.parse(app.pendingManualChecks || '[]'),
  };

  const mapStatements = (kind: string): Statement[] =>
    app.statements.filter((s) => s.kind === kind).sort((a, b) => a.year - b.year).map((s) => {
      const fields = JSON.parse(s.fields) as Record<string, number | null>;
      const st = { year: s.year, label: s.label, sourceType: s.sourceType } as unknown as Statement;
      for (const f of FIELDS) (st as unknown as Record<string, number | null>)[f] = fields[f] ?? null;
      return st;
    });

  const answers: AnswerRow[] = app.answers.map((a) => ({
    questionId: a.questionId,
    answer: a.answer,
    applicable: a.applicable,
    verification: a.verification as AnswerRow['verification'],
    justification: a.justification,
    documentName: a.documentName,
  }));

  const documents: Record<string, DocumentStatus> = {};
  for (const d of loadAll().raw.documents) documents[d.name] = 'غير منطبق'; // الافتراضي حتى يُسجَّل
  for (const d of app.documents) documents[d.name] = d.status as DocumentStatus;

  const agings: AgingRow[] = ['مدينة', 'دائنة', 'مخزون'].map((kind) => {
    const row = app.agings.find((a) => a.kind === kind);
    return {
      kind: kind as AgingRow['kind'],
      requested: row?.requested ?? false,
      status: (row?.status ?? 'لا يطلب') as AgingRow['status'],
      closed: row ? row.status === 'مغلق' || row.status === 'معفى' || !!row.closedAt : false,
      qualityResult: row?.qualityResult ?? null,
    };
  });

  const sectorRows = await prisma.sectorReference.findMany();
  const sectorRefs = sectorRows.length > 0
    ? sectorRows.map((r) => ({ sector: r.sector, indicatorKey: r.indicatorKey, sectorValue: r.sectorValue, marketValue: r.marketValue, note: r.note ?? undefined }))
    : defaultSectorRefs();

  return {
    company, application,
    hist: mapStatements('تاريخية'),
    forecast: mapStatements('توقعات'),
    answers, documents, agings,
    policy,
    reference: referenceWithVariant((policy as unknown as { tableVariantName?: string }).tableVariantName ?? 'policy_aligned'),
    sectorRefs,
  };
}
