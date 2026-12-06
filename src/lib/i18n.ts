export type Lang = 'ar' | 'en';

export const LANGS: { code: Lang; label: string; short: string }[] = [
  { code: 'ar', label: 'العربية', short: 'ع' },
  { code: 'en', label: 'English', short: 'EN' },
];

type Dict = Record<string, { ar: string; en: string }>;

export const t: Dict = {
  'brand.tagline': { ar: 'منصة التمويل الجماعي للشركات', en: 'Equity crowdfunding for companies' },
  'nav.valuation': { ar: 'تقييم الشركة', en: 'Valuation' },
  'nav.methodology': { ar: 'المنهجية', en: 'Methodology' },
  'nav.workspace': { ar: 'مساحة العمل', en: 'Workspace' },
  'nav.applications': { ar: 'الطلبات', en: 'Applications' },
  'nav.login': { ar: 'دخول', en: 'Sign in' },
  'nav.logout': { ar: 'خروج', en: 'Sign out' },
  'nav.start': { ar: 'ابدأ التقييم', en: 'Start valuation' },

  'home.badge': { ar: 'تمويل جماعي · تقييم وتصنيف قبل الطرح', en: 'Crowdfunding · valuation and rating before listing' },
  'home.h1a': { ar: 'اجمع تمويلًا لشركتك', en: 'Raise capital for your company' },
  'home.h1b': { ar: 'بمقياس يفهمه المستثمر', en: 'on a scale investors understand' },
  'home.sub': {
    ar: 'InvestNow تقيّم شركتك ماليًا، تصنّفها ائتمانيًا، وتصدر تقرير قرار واضحًا: تقييم + درجة تمويلية + قرار — للشركات في كل المراحل والقطاعات.',
    en: 'InvestNow values your company, rates its credit profile and issues a clear decision report: valuation + funding score + decision — for companies at every stage and sector.',
  },
  'home.cta.company': { ar: 'قدّم شركتك للطرح', en: 'List your company' },
  'home.cta.investor': { ar: 'دخول المستثمرين والمحللين', en: 'Investor / analyst sign in' },
  'home.trust1': { ar: '6 أساليب تقييم معتمدة', en: 'Six valuation methods' },
  'home.trust2': { ar: 'تصنيف ائتماني بـ 64 سؤالًا', en: 'Credit rating across 64 questions' },
  'home.trust3': { ar: 'تحقق مستندي قبل القرار', en: 'Document verification before decision' },
  'home.trust4': { ar: 'بيانات سوق سعودية وخليجية', en: 'Saudi and Gulf market data' },

  'wizard.title': { ar: 'تقييم الشركة', en: 'Company valuation' },
  'wizard.progress': { ar: 'نسبة الاكتمال', en: 'Completion' },
  'wizard.answered': { ar: 'سؤال مُجاب', en: 'answered' },
  'wizard.prev': { ar: 'السابق', en: 'Previous' },
  'wizard.next': { ar: 'التالي', en: 'Next' },
  'wizard.finish': { ar: 'عرض النتيجة', en: 'View result' },
  'wizard.save': { ar: 'حفظ ومتابعة', en: 'Save and continue' },
  'wizard.saving': { ar: 'جارٍ الحفظ…', en: 'Saving…' },
  'wizard.restored': { ar: 'تم استرجاع مسودتك', en: 'Your draft was restored' },
  'wizard.restoredHint': {
    ar: 'إجاباتك محفوظة على هذا الجهاز — سجّل الدخول ثم اضغط «حفظ ومتابعة» لإكمالها من حيث توقفت.',
    en: 'Your answers are stored on this device — sign in, then press “Save and continue” to resume exactly where you stopped.',
  },
  'wizard.startOver': { ar: 'ابدأ من جديد', en: 'Start over' },
  'wizard.loginNotice': {
    ar: 'سجّل الدخول لحفظ التقييم — إجاباتك محفوظة وستعود إليها تلقائيًا بعد الدخول.',
    en: 'Sign in to save the valuation — your answers are kept and will be restored automatically.',
  },

  'verify.title': { ar: 'التحقق والقرار', en: 'Verification and decision' },
  'verify.sub': {
    ar: 'القبول المبدئي مشروط بالتحقق من الأرقام والأجوبة. ارفع المستندات، أجب عن الأسئلة الإضافية، ثم يصدر النظام القرار النهائي.',
    en: 'Preliminary acceptance is conditional on verifying figures and answers. Upload evidence, answer follow-ups, then the system issues the final decision.',
  },
  'verify.checklist': { ar: 'بنود التحقق المطلوبة', en: 'Required verification items' },
  'verify.extras': { ar: 'أسئلة إضافية قبل القرار', en: 'Follow-up questions' },
  'verify.documents': { ar: 'المستندات', en: 'Documents' },
  'verify.upload': { ar: 'رفع مستند', en: 'Upload document' },
  'verify.verified': { ar: 'مُتحقق', en: 'Verified' },
  'verify.pending': { ar: 'بانتظار المستند', en: 'Pending' },
  'verify.rejected': { ar: 'مرفوض', en: 'Rejected' },
  'verify.confirm': { ar: 'تأكيد التحقق', en: 'Confirm verification' },
  'verify.reject': { ar: 'رفض البند', en: 'Reject item' },
  'verify.finalize': { ar: 'إصدار القرار النهائي', en: 'Issue final decision' },
  'verify.decision': { ar: 'القرار', en: 'Decision' },
  'verify.report': { ar: 'تقرير القرار', en: 'Decision report' },
  'verify.blocked': { ar: 'لا يمكن القرار النهائي بعد', en: 'Final decision is not available yet' },
  'verify.complete': { ar: 'التحقق مكتمل', en: 'Verification complete' },
  'verify.owner': { ar: 'صاحب الطلب', en: 'Applicant' },
  'verify.readonly': { ar: 'عرض للقراءة فقط — الرفع والتأكيد من صلاحية صاحب الطلب أو المراجع', en: 'Read-only — uploading and confirming is limited to the applicant or reviewer' },
  'verify.noDocs': { ar: 'لا مستندات مرفوعة بعد', en: 'No documents uploaded yet' },
  'verify.max': { ar: 'الحد الأقصى 3 ميجابايت للمستند', en: 'Maximum 3 MB per document' },

  'decision.final': { ar: 'قرار نهائي', en: 'Final decision' },
  'decision.preliminary': { ar: 'قرار مبدئي', en: 'Preliminary decision' },
  'decision.reasons': { ar: 'أسباب القرار', en: 'Decision reasons' },
  'decision.next': { ar: 'ما المطلوب لإكمال الملف', en: 'What is needed to complete the file' },
  'decision.score': { ar: 'الدرجة التمويلية', en: 'Funding score' },
  'decision.valuation': { ar: 'التقييم المالي', en: 'Valuation' },
  'decision.print': { ar: 'طباعة / PDF', en: 'Print / PDF' },
  'decision.verifiedAt': { ar: 'تاريخ اعتماد التحقق', en: 'Verification date' },

  'common.status': { ar: 'الحالة', en: 'Status' },
  'common.draft': { ar: 'مسودة', en: 'Draft' },
  'common.view': { ar: 'عرض', en: 'View' },
  'common.back': { ar: 'رجوع', en: 'Back' },
  'common.company': { ar: 'الشركة', en: 'Company' },
  'common.sector': { ar: 'القطاع', en: 'Sector' },
  'common.stage': { ar: 'المرحلة', en: 'Stage' },
  'common.country': { ar: 'الدولة', en: 'Country' },
  'common.sar': { ar: 'ر.س', en: 'SAR' },
};

export function tr(lang: Lang, key: string): string {
  const e = t[key];
  if (!e) return key;
  return lang === 'en' ? e.en : e.ar;
}

export const LANGUAGE_COOKIE = 'investnow_lang';

export function isLang(v: unknown): v is Lang {
  return v === 'ar' || v === 'en';
}
