'use client';

import { useMemo, useState } from 'react';
import { Badge, Card, Field } from '@/components/ui';
import type { Detail } from '../Workspace';

const SECTORS_HINT = '18 اختيارًا — المرجع القطاعي يطبَّق آليًا من شاشة «المراجع القطاعية»';

export default function CompanyTab({ detail, patch, canWrite }: {
  detail: Detail;
  patch: (data: Record<string, unknown>) => Promise<void>;
  canWrite: boolean;
}) {
  const app = detail.application;
  const c = app.company;
  const nogoFlags = useMemo(() => JSON.parse(app.nogoFlags || '{}') as Record<string, boolean>, [app.nogoFlags]);
  const pending = useMemo(() => JSON.parse(app.pendingManualChecks || '[]') as string[], [app.pendingManualChecks]);
  const [draft, setDraft] = useState('');
  const [sectorOptions, setSectorOptions] = useState<string[]>([]);

  useState(() => {
    fetch('/api/sectors').then((r) => r.json()).then((j) => setSectorOptions(j.data?.sectors ?? ['عام']));
  });

  const NOGO_LIST: [string, string][] = [
    ['sanctions', 'تطابق مع قوائم العقوبات (محلية/دولية/الأمم المتحدة)'],
    ['kyc', 'تعذّر استكمال اعرف عميلك أو الإفصاح عن المستفيد الحقيقي'],
    ['fundsSource', 'مصدر أموال غير مشروع أو غير موثّق'],
    ['highRiskCountry', 'دولة عالية المخاطر (FATF) أو خاضعة لعقوبات شاملة'],
    ['pep', 'شخص سياسي ممثل للخطر دون مبرر اقتصادي'],
    ['illegalActivity', 'نشاط غير مشروع أو محظور'],
    ['unlicensedHighRisk', 'نشاط عالي المخاطر دون ترخيص (عملات مشفرة، نقدي مكثّف)'],
    ['negativeMedia', 'تغطية إعلامية سلبية أو احتيال موثق'],
  ];

  return (
    <div className="grid md:grid-cols-2 gap-3">
      <Card title="بيانات الشركة">
        <div className="grid grid-cols-2 gap-3">
          <Field label="اسم الشركة"><input className="input" defaultValue={c.name} onBlur={(e) => patch({ name: e.target.value })} disabled={!canWrite} /></Field>
          <Field label="السجل التجاري (10 أرقام)"><input className="input num" dir="ltr" defaultValue={c.commercialRegister} onBlur={(e) => patch({ commercialRegister: e.target.value })} disabled={!canWrite} /></Field>
          <Field label="القطاع (18 خيارًا)">
            <select className="select" value={c.sector} onChange={(e) => patch({ sector: e.target.value })} disabled={!canWrite}>
              {(sectorOptions.length ? sectorOptions : [c.sector]).map((s) => <option key={s}>{s}</option>)}
            </select>
            <div className="text-[10px] text-slate-400 mt-1">{SECTORS_HINT}</div>
          </Field>
          <Field label="شك الاستمرارية">
            <select className="select" value={c.goingConcernDoubt} onChange={(e) => patch({ goingConcernDoubt: e.target.value })} disabled={!canWrite}>
              <option>لا</option><option>نعم</option>
            </select>
          </Field>
          <Field label="احتمالية التعثر (%)"><input className="input num" dir="ltr" type="number" step="0.01" defaultValue={c.defaultProbability === null ? '' : c.defaultProbability * 100} onBlur={(e) => patch({ defaultProbability: e.target.value === '' ? null : Number(e.target.value) / 100 })} disabled={!canWrite} /></Field>
          <Field label="تركّز أكبر عميل (%)"><input className="input num" dir="ltr" type="number" step="0.1" defaultValue={c.topCustomer === null ? '' : c.topCustomer * 100} onBlur={(e) => patch({ topCustomer: e.target.value === '' ? null : Number(e.target.value) / 100 })} disabled={!canWrite} /></Field>
          <Field label="تركّز أكبر 3 عملاء (%)"><input className="input num" dir="ltr" type="number" step="0.1" defaultValue={c.top3Customers === null ? '' : c.top3Customers * 100} onBlur={(e) => patch({ top3Customers: e.target.value === '' ? null : Number(e.target.value) / 100 })} disabled={!canWrite} /></Field>
          <Field label="تركّز أكبر مورد (%)"><input className="input num" dir="ltr" type="number" step="0.1" defaultValue={c.topSupplier === null ? '' : c.topSupplier * 100} onBlur={(e) => patch({ topSupplier: e.target.value === '' ? null : Number(e.target.value) / 100 })} disabled={!canWrite} /></Field>
          <Field label="إيراد LTM"><input className="input num" dir="ltr" type="number" defaultValue={c.ltmRevenue ?? ''} onBlur={(e) => patch({ ltmRevenue: e.target.value === '' ? null : Number(e.target.value) })} disabled={!canWrite} /></Field>
          <Field label="إيراد LTM السابق"><input className="input num" dir="ltr" type="number" defaultValue={c.ltmPrevRevenue ?? ''} onBlur={(e) => patch({ ltmPrevRevenue: e.target.value === '' ? null : Number(e.target.value) })} disabled={!canWrite} /></Field>
        </div>
      </Card>

      <Card title="بيانات الطلب">
        <div className="grid grid-cols-2 gap-3">
          <Field label="نوع الطلب">
            <select className="select" value={app.type} onChange={(e) => patch({ type: e.target.value })} disabled={!canWrite}>
              <option>تمويل دين</option><option>استثمار</option><option>مختلط</option>
            </select>
          </Field>
          <Field label="المبلغ المطلوب"><input className="input num" dir="ltr" type="number" defaultValue={app.amount ?? ''} onBlur={(e) => patch({ amount: e.target.value === '' ? null : Number(e.target.value) })} disabled={!canWrite} /></Field>
          <Field label="المدة (شهر)"><input className="input num" dir="ltr" type="number" defaultValue={app.tenorMonths ?? ''} onBlur={(e) => patch({ tenorMonths: e.target.value === '' ? null : Number(e.target.value) })} disabled={!canWrite} /></Field>
          <Field label="الضمان">
            <input className="input" defaultValue={app.collateralType} onBlur={(e) => patch({ collateralType: e.target.value })} disabled={!canWrite} />
            <div className="text-[10px] text-slate-400 mt-1">الضمانات تؤثر في التسعير والشروط ولا ترفع الدرجة</div>
          </Field>
          <Field label="قيمة الضمان"><input className="input num" dir="ltr" type="number" defaultValue={app.collateralValue ?? ''} onBlur={(e) => patch({ collateralValue: e.target.value === '' ? null : Number(e.target.value) })} disabled={!canWrite} /></Field>
          <Field label="أوجه الاستخدام"><input className="input" defaultValue={app.uses} onBlur={(e) => patch({ uses: e.target.value })} disabled={!canWrite} /></Field>
          <Field label="هل التمويل المطلوب مُدرج في التوقعات؟">
            <select className="select" value={app.financingInForecast ? 'نعم' : 'لا'} onChange={(e) => patch({ financingInForecast: e.target.value === 'نعم' })} disabled={!canWrite}>
              <option>لا</option><option>نعم</option>
            </select>
          </Field>
        </div>
      </Card>

      <Card title="بوابات الرفض المباشر — فحص الالتزام (يدوي)">
        <div className="grid gap-2">
          {NOGO_LIST.map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={nogoFlags[key] === true}
                onChange={(e) => patch({ nogoFlags: JSON.stringify({ ...nogoFlags, [key]: e.target.checked }) })}
                disabled={!canWrite}
              />
              <span>{label}</span>
              {nogoFlags[key] === true && <Badge color="red">مشتغل</Badge>}
            </label>
          ))}
        </div>
      </Card>

      <Card title="الفحوصات اليدوية المعلّقة (تمنع إصدار القرار)">
        <div className="flex gap-2 mb-2">
          <input className="input" placeholder="وصف الفحص اليدوي…" value={draft} onChange={(e) => setDraft(e.target.value)} disabled={!canWrite} />
          <button
            className="btn-ghost whitespace-nowrap"
            disabled={!canWrite || !draft.trim()}
            onClick={() => { patch({ pendingManualChecks: JSON.stringify([...pending, draft.trim()]) }); setDraft(''); }}
          >إضافة</button>
        </div>
        {pending.length === 0 && <div className="text-sm text-slate-400">لا فحوص معلّقة</div>}
        <ul className="space-y-1">
          {pending.map((p, i) => (
            <li key={i} className="flex items-center justify-between text-sm bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
              <span>{p} <Badge color="amber">معلّق</Badge></span>
              <button
                className="text-xs text-emerald-700 font-bold"
                disabled={!canWrite}
                onClick={() => patch({ pendingManualChecks: JSON.stringify(pending.filter((_, j) => j !== i)) })}
              >إنجاز</button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
