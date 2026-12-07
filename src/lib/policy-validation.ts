import { HttpError } from './auth';
import { defaultPolicy } from './engine/defaults';
import type { PolicyBundle } from './engine/types';

const REQUIRED: (keyof PolicyBundle)[] = [
  'stage', 'axes', 'volatility', 'forecast', 'dataGap', 'gates', 'proforma',
  'agingTriggers', 'stageCoeffs', 'indicatorGates',
];

/**
 * تحليل والتحقق من سياسة مرسلة كنص JSON.
 * أي نقص في الأقسام المطلوبة يعيد 400 برسالة عربية واضحة بدل انهيار المحرك بـ500.
 */
export function parsePolicyJson(raw: string, maxBytes = 256 * 1024): PolicyBundle {
  if (typeof raw !== 'string' || !raw.trim()) throw new HttpError(400, 'نص السياسة مطلوب');
  if (Buffer.byteLength(raw, 'utf8') > maxBytes) throw new HttpError(413, 'حجم السياسة كبير جدًا');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'السياسة ليست JSON صالحًا');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new HttpError(400, 'السياسة يجب أن تكون كائنًا (object)');
  }
  const missing = REQUIRED.filter((k) => !(k in (parsed as Record<string, unknown>)));
  if (missing.length) {
    throw new HttpError(400, `السياسة ناقصة أقسام: ${missing.join(', ')}`);
  }
  return parsed as PolicyBundle;
}

/** السياسة الافتراضية كنص — تُستخدم عند عدم إرسال سياسة */
export function defaultPolicyJson(): string {
  return JSON.stringify(defaultPolicy());
}
