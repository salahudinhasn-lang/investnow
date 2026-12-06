#!/usr/bin/env node
/**
 * تجهيز بنك أسئلة التقييم للدمج مع المحرك:
 * - إضافة حقل field لكل سؤال مدخل مباشر (FIELD_MAP)
 * - توحيد رموز الدولة إلى SA/AE/QA/KW/BH/OM
 * - إضافة سؤال نوع الحصة (أقلية/مسيطرة) إن لم يكن موجودًا
 * السكربت idempotent: تشغيله مرات متعددة لا يغيّر النتيجة.
 */
import fs from 'node:fs';

const path = 'data/valuation_questions.json';
const j = JSON.parse(fs.readFileSync(path, 'utf8'));

const FIELD_MAP = {
  company_name: 'companyName',
  country: 'country',
  sector: 'sector',
  stage: 'stage',
  revenue_ttm: 'revenue',
  revenue_growth_hist: 'revenueGrowth',
  gross_margin: 'grossMargin',
  ebitda_ttm: 'ebitda',
  net_profit_ttm: 'netIncome',
  cash_balance: 'cash',
  total_debt: 'debt',
  revenue_cagr_5y: 'forecastGrowth',
  ebitda_margin_expected: 'forecastEbitdaMargin',
  terminal_growth: 'terminalGrowth',
  raise_amount: 'investment',
  exit_horizon_years: 'exitYears',
  exit_multiple: 'exitMultiple',
  shares_outstanding: 'sharesOutstanding',
  stake: 'stake',
};

let addedFields = 0;
for (const section of j.sections) {
  for (const q of section.questions) {
    if (FIELD_MAP[q.id] && q.field !== FIELD_MAP[q.id]) {
      q.field = FIELD_MAP[q.id];
      addedFields++;
    }
  }
}

const company = j.sections.find((s) => s.id === 'company');
const country = company?.questions.find((q) => q.id === 'country');
if (country?.options) {
  country.options = country.options.map((o) => ({ ...o, value: o.value.toUpperCase() }));
  country.default = 'SA';
}

const funding = j.sections.find((s) => s.id === 'funding');
if (funding && !funding.questions.some((q) => q.id === 'stake')) {
  funding.questions.push({
    id: 'stake',
    label: 'نوع الحصة التي تبحث عنها',
    type: 'select',
    required: true,
    default: 'minority',
    options: [
      { value: 'minority', label: 'حصة أقلية (دون سيطرة)' },
      { value: 'control', label: 'حصة مسيطرة' },
    ],
    help: 'الأقلية تُطبَّق عليها خصومات التسويق والسيطرة كاملة، والمسيطرة بخصم أقل.',
    mapsTo: ['multiples'],
    field: 'stake',
  });
}

fs.writeFileSync(path, JSON.stringify(j, null, 2) + '\n', 'utf8');

const total = j.sections.reduce((a, s) => a + s.questions.length, 0);
const withField = j.sections.flatMap((s) => s.questions).filter((q) => q.field).length;
console.log(`sections=${j.sections.length} questions=${total} fields=${withField} updated=${addedFields}`);
