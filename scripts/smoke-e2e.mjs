#!/usr/bin/env node
/**
 * فحص شامل للمنصة (E2E) على قاعدة بيانات حقيقية.
 *
 *   node scripts/smoke-e2e.mjs                      # ضد http://localhost:3200
 *   BASE=https://investnow-finumes-projects.vercel.app node scripts/smoke-e2e.mjs
 *
 * يغطي: كل الأدوار، كل المسارات العامة، مسار الطلب الكامل (إنشاء → قوائم → تشغيل → مراجعة → تقارير)،
 * مسار التقييم (إنشاء → مستند → تحقق → قرار)، عزل الملكية، ومنع المدقق من الكتابة.
 * ينشئ سجلات اختبار ويطبع معرّفاتها لتنظيفها.
 */
import ExcelJS from 'exceljs';

const BASE = process.env.BASE ?? 'http://localhost:3200';
const PASSWORD = process.env.DEMO_PASSWORD ?? 'demo1234';
const results = [];
const created = { applications: [], valuations: [] };
let cookie = '';

function record(area, name, ok, detail = '') {
  results.push({ area, name, ok, detail });
  const mark = ok ? '✔' : '✖';
  console.log(`${mark} [${area}] ${name}${detail ? ' — ' + detail : ''}`);
}

async function req(method, path, { body, raw, headers = {}, expect = [200], redirect = 'manual', fullText = false } = {}) {
  const h = { origin: BASE, ...headers };
  if (cookie) h.cookie = cookie;
  if (body !== undefined && !raw) h['content-type'] = 'application/json';
  const res = await fetch(BASE + path, {
    method,
    headers: h,
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
    redirect,
  });
  const ct = res.headers.get('content-type') ?? '';
  let data = null;
  let text = '';
  if (ct.includes('application/json')) {
    text = await res.text();
    try { data = JSON.parse(text); } catch { data = null; }
  } else {
    const buf = Buffer.from(await res.arrayBuffer());
    text = fullText ? buf.toString('utf8') : buf.subarray(0, 200).toString('utf8');
    data = { bytes: buf.length, type: ct };
  }
  return { status: res.status, data, text, ct, headers: res.headers };
}

async function login(email) {
  cookie = '';
  const r = await req('POST', '/api/auth/login', { body: { email, password: PASSWORD } });
  const sc = r.headers.getSetCookie?.() ?? [];
  cookie = sc.map((s) => s.split(';')[0]).join('; ');
  return { status: r.status, data: r.data, hasCookie: !!cookie };
}

async function check(area, name, fn, expect = 200) {
  try {
    const r = await fn();
    const okStatus = Array.isArray(expect) ? expect.includes(r.status) : r.status === expect;
    const expectErr = Array.isArray(expect) ? !expect.includes(200) : expect !== 200;
    const okJson = expectErr || !r.ct.includes('application/json') || r.data?.ok !== false;
    record(area, name, okStatus && okJson, `HTTP ${r.status}${r.data?.error ? ' — ' + r.data.error : ''}${r.data?.bytes ? ' — ' + r.data.bytes + 'B' : ''}`);
    return r;
  } catch (e) {
    record(area, name, false, e.message);
    return null;
  }
}

async function expectDenied(area, name, fn) {
  return check(area, name, fn, [401, 403, 404]);
}

const ROLES = [
  ['accept@demo.sa', 'ANALYST'],
  ['reject@demo.sa', 'ANALYST'],
  ['empty@demo.sa', 'ANALYST'],
  ['analyst@demo.sa', 'ANALYST'],
  ['reviewer@demo.sa', 'REVIEWER'],
  ['committee@demo.sa', 'COMMITTEE'],
  ['policy@demo.sa', 'POLICY_MANAGER'],
  ['auditor@demo.sa', 'AUDITOR'],
];

const PAGES = ['/', '/applications', '/valuation', '/valuation/methodology', '/settings', '/sectors', '/scenarios', '/audit'];

// ---------- 1) الدخول وكل دور ----------
console.log(`\n== ${BASE} ==\n`);
for (const [email, role] of ROLES) {
  const l = await login(email);
  const me = await req('GET', '/api/auth/me');
  record('دخول', `${email} (${role})`, l.status === 200 && l.hasCookie && me.data?.data?.role === role,
    `HTTP ${l.status}${me.data?.data?.role ? ' role=' + me.data.data.role : ''}`);
}

// ---------- 2) كل الصفحات لكل دور ----------
for (const [email] of ROLES) {
  await login(email);
  for (const p of PAGES) {
    await check('صفحات', `${email} → ${p}`, () => req('GET', p), 200);
  }
  // الجلسة السارية لا تعيد عرض نموذج الدخول — هذا كان يجعل العودة للرئيسية تبدو كخروج
  const loginRedirect = await req('GET', '/login', { fullText: true });
  record(
    'جلسة',
    `${email} → /login مع جلسة سارية`,
    [307, 308].includes(loginRedirect.status) && (loginRedirect.headers.get('location') ?? '').endsWith('/applications'),
    `HTTP ${loginRedirect.status} → ${loginRedirect.headers.get('location') ?? '—'}`,
  );
  const nextRedirect = await req('GET', '/login?next=/valuation', { fullText: true });
  record(
    'جلسة',
    `${email} → /login?next=/valuation`,
    [307, 308].includes(nextRedirect.status) && (nextRedirect.headers.get('location') ?? '').endsWith('/valuation'),
    `HTTP ${nextRedirect.status} → ${nextRedirect.headers.get('location') ?? '—'}`,
  );
}

// ---------- 3) زائر غير مسجَّل ----------
cookie = '';
for (const p of ['/api/applications', '/api/valuation', '/api/audit', '/api/sectors']) {
  await expectDenied('زائر', `${p} بلا جلسة`, () => req('GET', p));
}

// ---------- 4) مسار الطلب الكامل (محلل) ----------
await login('accept@demo.sa');
const appsBefore = await req('GET', '/api/applications');
const appList = appsBefore.data?.data ?? [];
record('طلبات', 'قائمة الطلبات', Array.isArray(appList), `${appList.length} طلب`);

const stamps = Date.now().toString(36).toUpperCase();
const createApp = await check('طلبات', 'إنشاء طلب جديد', () =>
  req('POST', '/api/applications', {
    body: {
      name: `شركة فحص شامل ${stamps}`,
      commercialRegister: '1010101010',
      sector: 'تقنية',
      type: 'تمويل دين',
      amount: 2500000,
      tenorMonths: 36,
      uses: 'توسع تشغيلي',
      stageMethod: 'آلي من النمو',
      stageManual: 'نمو',
    },
  }), 200);
const appId = createApp?.data?.data?.id;
if (appId) created.applications.push(appId);
record('طلبات', 'معرّف الطلب أُنشئ', !!appId, appId ?? 'لا معرّف');

if (appId) {
  const detail = await check('طلبات', 'قراءة تفاصيل الطلب', () => req('GET', `/api/applications/${appId}`));
  const questions = detail?.data?.data?.questions ?? [];
  record('طلبات', 'بنك الأسئلة متاح', questions.length > 0, `${questions.length} سؤال`);
  record('طلبات', 'تعريفات المستندات متاحة', (detail?.data?.data?.docDefs ?? []).length > 0, `${(detail?.data?.data?.docDefs ?? []).length} مستند`);

  // قوائم متوازنة (أصول = خصوم + حقوق ملكية)
  const st = (year, scale) => {
    const f = {
      rev: 1200000 * scale, cogs: 400000 * scale, sga: 250000 * scale, da: 50000 * scale, other: 0, int: 20000 * scale, tax: 15000 * scale,
      cash: 300000 * scale, sti: 0, ar: 250000 * scale, inv: 150000 * scale, oca: 50000 * scale, nfa: 600000 * scale, onca: 0,
      ap: 200000 * scale, std: 100000 * scale, cltd: 50000 * scale, ocl: 50000 * scale, ltd: 400000 * scale, oncl: 0,
      cap: 550000 * scale,
      cfo: 200000 * scale, capex: 80000 * scale, prin: 40000 * scale, div: 0, neweq: 0, newdebt: 0,
    };
    // الأرباح المحتجزة = الأصول − الخصوم − رأس المال (توازن تام)
    const assets = f.cash + f.sti + f.ar + f.inv + f.oca + f.nfa + f.onca;
    const liab = f.ap + f.std + f.cltd + f.ocl + f.ltd + f.oncl;
    f.re = assets - liab - f.cap;
    return { kind: 'hist', year, label: String(year), sourceType: 'يدوي', fields: f };
  };
  await check('قوائم', 'حفظ قوائم متوازنة', () => req('POST', `/api/applications/${appId}/statements`, { body: { statements: [st(2024, 1), st(2025, 1.2)] } }), 200);

  // إجابات: نأخذ أول 10 أسئلة مع أول خيار لكل سؤال
  const answers = questions.slice(0, 10).map((q) => ({
    questionId: q.id,
    answer: q.options?.[0]?.value ?? q.options?.[0]?.label ?? 'لا',
    applicable: true,
    verification: 'مؤكد',
  }));
  let answersOk = 0;
  for (const a of answers) {
    const r = await req('PUT', `/api/applications/${appId}/answers`, { body: a });
    if (r.status === 200) answersOk++;
  }
  record('أسئلة', 'حفظ إجابات الأسئلة', answersOk > 0, `${answersOk}/${answers.length} إجابة`);

  await check('مستندات', 'تحديث حالة مستند', () => {
    const docName = detail?.data?.data?.docDefs?.[0]?.name ?? 'السجل التجاري';
    return req('PUT', `/api/applications/${appId}/documents`, { body: { name: docName, status: 'مستلم', note: 'فحص' } });
  });
  await check('أعمار', 'تحديث تقرير أعمار', () => req('PUT', `/api/applications/${appId}/agings`, { body: { kind: 'ar', requested: true, status: 'مستلم', reportRef: 'AR-1' } }));

  // استيراد Excel
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('قوائم');
  ws.addRow(['السنة', 'الإيرادات', 'تكلفة المبيعات', 'الأصول', 'الخصوم']);
  ws.addRow([2023, 900000, 300000, 1500000, 700000]);
  const xbuf = Buffer.from(await wb.xlsx.writeBuffer());
  await check('استيراد', 'رفع ملف Excel', () => {
    const fd = new FormData();
    fd.append('file', new Blob([xbuf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'import.xlsx');
    fd.append('kind', 'تاريخية');
    return fetch(BASE + `/api/applications/${appId}/import`, { method: 'POST', headers: { origin: BASE, cookie }, body: fd }).then(async (r) => {
      const text = await r.text();
      return { status: r.status, data: JSON.parse(text), ct: 'application/json', text, headers: r.headers };
    });
  });

  await check('محرك', 'تشغيل المحرك وإصدار قرار', () => req('POST', `/api/applications/${appId}/run`, { body: {} }));
  await check('مراجعة', 'المراجعة الذاتية (قراءة)', () => req('GET', `/api/applications/${appId}/self-review`));
  await check('مراجعة', 'المراجعة الذاتية (تسجيل)', () => req('POST', `/api/applications/${appId}/self-review`));
  await check('محاكاة', 'رفض سياسة غير صالحة', () => req('POST', `/api/applications/${appId}/whatif`, { body: { policyJson: '{}' } }), [400]);
  {
    const pol = await req('GET', '/api/policy');
    const settings = pol.data?.data?.versions?.[0]?.settingsJson;
    await check('محاكاة', 'تحليل ما-لو بسياسة معتمدة', () =>
      req('POST', `/api/applications/${appId}/whatif`, { body: settings ? { policyJson: settings } : {} }));
  }
  await check('تعديل', 'تعديل بيانات الطلب', () => req('PATCH', `/api/applications/${appId}`, { body: { uses: 'توسع تشغيلي — محدَّث' } }));

  await check('تقارير', 'تقرير Excel للطلب', () => req('GET', `/api/applications/${appId}/report?format=xlsx`));
  await check('تقارير', 'تقرير PDF/HTML للطلب', () => req('GET', `/api/applications/${appId}/report?format=pdf`));
  await check('صفحات', 'صفحة مساحة عمل الطلب', () => req('GET', `/applications/${appId}`));
  await check('صفحات', 'صفحة تقرير القرار', () => req('GET', `/applications/${appId}/report`));
}

// ---------- 5) مسار التقييم الكامل ----------
await login('accept@demo.sa');
const valList = await req('GET', '/api/valuation');
const existing = valList.data?.data ?? [];
record('تقييم', 'قائمة التقييمات', Array.isArray(existing), `${existing.length} تقييم`);
const templateId = existing[0]?.id;
let answersTemplate = {};
if (templateId) {
  const d = await req('GET', `/api/valuation/${templateId}`);
  try { answersTemplate = JSON.parse(d.data?.data?.inputsJson ?? '{}'); } catch { answersTemplate = {}; }
}
record('تقييم', 'قالب إجابات متاح', Object.keys(answersTemplate).length > 0, `${Object.keys(answersTemplate).length} مفتاح`);

const createVal = await check('تقييم', 'إنشاء تقييم جديد', () =>
  req('POST', '/api/valuation', {
    body: {
      answers: answersTemplate,
      meta: { companyName: `شركة فحص تقييم ${stamps}`, country: 'SA', sector: 'tech', stage: 'seed' },
    },
  }), 200);
const valId = createVal?.data?.data?.id;
if (valId) created.valuations.push(valId);
record('تقييم', 'معرّف التقييم أُنشئ', !!valId, valId ?? 'لا معرّف');

if (valId) {
  await check('تقييم', 'قراءة التقييم', () => req('GET', `/api/valuation/${valId}`));
  const vs = await check('تقييم', 'حالة التحقق', () => req('GET', `/api/valuation/${valId}/verify`));
  const items = vs?.data?.data?.items ?? [];
  const first = items[0];
  record('تقييم', 'بنود التحقق متاحة', items.length > 0, `${items.length} بند`);

  if (first) {
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
    await check('تحقق', 'رفع مستند إثبات', () =>
      req('POST', `/api/valuation/${valId}/verify`, {
        body: { action: 'document', itemKey: first.key, name: 'proof.pdf', mime: 'application/pdf', dataBase64: pdf.toString('base64') },
      }));
    await check('تحقق', 'تأكيد تحقق البند', () => req('POST', `/api/valuation/${valId}/verify`, { body: { action: 'verify', itemKey: first.key, verified: true } }));
    await check('تحقق', 'رفض مستند بنوع غير مسموح', () =>
      req('POST', `/api/valuation/${valId}/verify`, {
        body: { action: 'document', itemKey: first.key, name: 'x.exe', mime: 'application/x-msdownload', dataBase64: 'AA==' },
      }), [415]);
    await check('تحقق', 'إجابة سؤال إضافي', () => req('POST', `/api/valuation/${valId}/verify`, { body: { action: 'extra', key: 'growth_note', answer: 'نمو 40% سنويًا' } }));
    await check('تحقق', 'منع القرار قبل اكتمال المستندات', () => req('POST', `/api/valuation/${valId}/verify`, { body: { action: 'finalize' } }), [400]);
    for (const item of items) {
      await req('POST', `/api/valuation/${valId}/verify`, { body: { action: 'document', itemKey: item.key, name: item.key + '.pdf', mime: 'application/pdf', dataBase64: pdf.toString('base64') } });
      await req('POST', `/api/valuation/${valId}/verify`, { body: { action: 'verify', itemKey: item.key, verified: true } });
    }
    const fin = await check('تحقق', 'إصدار القرار النهائي بعد اكتمال المستندات', () => req('POST', `/api/valuation/${valId}/verify`, { body: { action: 'finalize' } }), [200]);
    record('تحقق', 'قرار نهائي صادر', !!fin?.data?.data?.finalDecision, String(fin?.data?.data?.finalDecision ?? '—'));
  }
  await check('صفحات', 'صفحة التقييم', () => req('GET', `/valuation/${valId}`));
  await check('صفحات', 'صفحة التحقق والقرار', () => req('GET', `/valuation/${valId}/verify`));
  await check('صفحات', 'صفحة تقرير التقييم', () => req('GET', `/valuation/${valId}/report`));
}

// ---------- 6) عزل الملكية ----------
if (appId) {
  await login('reject@demo.sa');
  await expectDenied('عزل', 'محلل آخر يفتح طلب غيره (API)', () => req('GET', `/api/applications/${appId}`));
  await expectDenied('عزل', 'محلل آخر يعدّل طلب غيره', () => req('PATCH', `/api/applications/${appId}`, { body: { uses: 'محاولة' } }));
  const page = await req('GET', `/applications/${appId}/report`, { fullText: true });
  record('عزل', 'محلل آخر يفتح تقرير غيره (صفحة)', page.status === 200 && page.text.includes('لا تملك صلاحية'), `HTTP ${page.status}`);
}
if (valId) {
  await login('reject@demo.sa');
  await expectDenied('عزل', 'محلل آخر يقرأ تقييم غيره', () => req('GET', `/api/valuation/${valId}`));
  await expectDenied('عزل', 'محلل آخر يحذف تقييم غيره', () => req('DELETE', `/api/valuation/${valId}`));
}

// ---------- 7) الأدوار الرقابية ----------
await login('reviewer@demo.sa');
const revApps = await req('GET', '/api/applications');
record('رقابة', 'المراجع يرى كل الطلبات', (revApps.data?.data ?? []).length >= (appList.length), `${(revApps.data?.data ?? []).length} طلب`);
if (appId) await check('رقابة', 'المراجع يفتح طلب المحلل', () => req('GET', `/api/applications/${appId}`));

await login('auditor@demo.sa');
await check('رقابة', 'المدقق يقرأ سجل التدقيق', () => req('GET', '/api/audit?limit=5'));
await expectDenied('رقابة', 'المدقق لا ينشئ طلبًا', () => req('POST', '/api/applications', { body: { name: 'محاولة', commercialRegister: '1010101010', sector: 'تقنية', type: 'تمويل دين' } }));
if (appId) await expectDenied('رقابة', 'المدقق لا يعدّل طلبًا', () => req('PATCH', `/api/applications/${appId}`, { body: { uses: 'محاولة' } }));

await login('policy@demo.sa');
await check('رقابة', 'مدير السياسة يقرأ السياسات', () => req('GET', '/api/policy'));
await check('رقابة', 'المقارنة ترفض الطلب بلا معرّفين', () => req('GET', '/api/policy/compare'), [400]);
await check('رقابة', 'مدير السياسة يقارن نسختين', async () => {
  const pol = await req('GET', '/api/policy');
  const vs = pol.data?.data?.versions ?? [];
  if (vs.length < 2) return { status: 200, data: { ok: true, data: { skipped: 'نسخة واحدة' } }, ct: 'application/json', text: '' };
  return req('GET', `/api/policy/compare?a=${vs[0].id}&b=${vs[1].id}`);
});
await check('رقابة', 'مدير السياسة يقرأ السيناريوهات', () => req('GET', '/api/scenarios'));
await check('رقابة', 'مدير السياسة يقرأ سجل التدقيق', () => req('GET', '/api/audit?limit=5'));
await check('رقابة', 'مدير السياسة يحدّث المراجع القطاعية', async () => {
  const s = await req('GET', '/api/sectors');
  const row = s.data?.data?.rows?.[0];
  if (!row) return { status: 400, data: { ok: false, error: 'لا مراجع قطاعية' }, ct: 'application/json', text: '' };
  return req('PUT', '/api/sectors', { body: { sector: row.sector, indicatorKey: row.indicatorKey, sectorValue: row.sectorValue, marketValue: row.marketValue, note: row.note ?? undefined } });
});

// ---------- 8) حمايات ----------
await login('accept@demo.sa');
await expectDenied('حماية', 'CSRF: طلب من مصدر خارجي', () =>
  req('POST', '/api/applications', { body: { name: 'x', commercialRegister: '1010101010', sector: 'تقنية', type: 'تمويل دين' }, headers: { origin: 'https://evil.example' } }));
await check('حماية', 'رفض JSON غير صالح', () => req('POST', '/api/applications', { raw: '{bad', headers: { 'content-type': 'application/json' } }), [400]);
await check('حماية', 'رفض محتوى غير JSON', () => req('POST', '/api/applications', { raw: 'a=1', headers: { 'content-type': 'application/x-www-form-urlencoded' } }), [415]);
await check('حماية', 'رفض اسم فيه وسوم', () =>
  req('POST', '/api/applications', { body: { name: '<script>x</script>', commercialRegister: '1010101010', sector: 'تقنية', type: 'تمويل دين' } }), [400]);
await check('حماية', 'قفل المحاولات الفاشلة', async () => {
  const email = `lock-${Date.now()}@example.com`;
  let last = 0;
  for (let i = 0; i < 6; i++) {
    const r = await req('POST', '/api/auth/login', { body: { email, password: 'wrong' } });
    last = r.status;
  }
  return { status: last === 429 ? 200 : last, data: { ok: last === 429 }, ct: 'application/json', text: '' };
});

// ---------- 9) خروج ----------
// قبل الخروج: الرئيسية تعرض حالة الدخول بدل دعوة لتسجيل دخول جديد
const homeSignedIn = await req('GET', '/', { fullText: true });
record(
  'جلسة',
  'الرئيسية تعرض حالة الدخول',
  homeSignedIn.status === 200 && homeSignedIn.text.includes('مساحة العمل') && !homeSignedIn.text.includes('>دخول<'),
  `HTTP ${homeSignedIn.status}`,
);

await check('دخول', 'تسجيل الخروج', () => req('POST', '/api/auth/logout'));
cookie = '';
const after = await req('GET', '/api/auth/me');
record('دخول', 'الجلسة انتهت بعد الخروج', !after.data?.data, `HTTP ${after.status}`);

// بعد الخروج: نموذج الدخول يعود للظهور
const loginAnon = await req('GET', '/login', { fullText: true });
record(
  'جلسة',
  'نموذج الدخول يظهر لغير المسجّل',
  loginAnon.status === 200 && loginAnon.text.includes('type="password"'),
  `HTTP ${loginAnon.status}`,
);

// ---------- التقرير ----------
const failed = results.filter((r) => !r.ok);
console.log('\n================ SUMMARY ================');
console.log(`إجمالي: ${results.length} · ناجح: ${results.length - failed.length} · فاشل: ${failed.length}`);
if (failed.length) {
  console.log('\nFAILURES:');
  for (const f of failed) console.log(`- [${f.area}] ${f.name} :: ${f.detail}`);
}
if (created.applications.length || created.valuations.length) {
  console.log('\nسجلات اختبار أُنشئت (للتنظيف):');
  console.log(JSON.stringify(created));
}
process.exit(failed.length ? 1 : 0);
