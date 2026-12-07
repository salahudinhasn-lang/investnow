import { HttpError } from './auth';

/** عنوان العميل كما يصل من بوابة النشر */
export function clientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for') ?? '';
  const first = xff.split(',')[0].trim();
  return first || req.headers.get('x-real-ip') || 'unknown';
}

/**
 * حماية CSRF للطلبات المعدِّلة: نرفض الطلب إذا أعلن المتصفح أنه cross-site،
 * أو إذا كان Origin موجودًا ولا يطابق مضيف الطلب.
 * (طلبات غير المتصفح بلا Origin مسموحة، ولا تحمل كوكي المستخدم أصلًا.)
 */
export function assertSameOrigin(req: Request) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;
  const site = (req.headers.get('sec-fetch-site') ?? '').toLowerCase();
  if (site === 'cross-site') throw new HttpError(403, 'طلب غير مسموح من مصدر آخر');
  const origin = req.headers.get('origin');
  if (!origin) return;
  try {
    const host = new URL(origin).host;
    const target = (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '').toLowerCase();
    if (target && host.toLowerCase() !== target) throw new HttpError(403, 'مصدر الطلب لا يطابق النطاق');
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(403, 'رأس Origin غير صالح');
  }
}

/** قراءة JSON مع حد أعلى للحجم ومنع الأنواع غير المتوقعة */
export async function readJsonSafe<T>(req: Request, maxBytes = 512 * 1024): Promise<T> {
  const type = (req.headers.get('content-type') ?? '').toLowerCase();
  if (!type.includes('application/json')) throw new HttpError(415, 'نوع المحتوى يجب أن يكون application/json');
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared && declared > maxBytes) throw new HttpError(413, 'حجم الطلب كبير جدًا');
  const raw = await req.text();
  if (Buffer.byteLength(raw, 'utf8') > maxBytes) throw new HttpError(413, 'حجم الطلب كبير جدًا');
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new HttpError(400, 'جسم الطلب ليس JSON صالحًا');
  }
}

/** نص نظيف: طول محدود، بلا وسوم HTML وبلا أحرف تحكّم */
export function cleanText(value: unknown, max = 300): string {
  const s = typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value);
  const trimmed = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  if (/<[a-z!/]/i.test(trimmed)) throw new HttpError(400, 'المدخل يحتوي على وسوم غير مسموحة');
  if (trimmed.length > max) throw new HttpError(400, `النص أطول من الحد المسموح (${max} حرفًا)`);
  return trimmed;
}

/** رقم منتهٍ داخل نطاق، أو null */
export function cleanNumber(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''));
  if (!Number.isFinite(n)) throw new HttpError(400, 'قيمة رقمية غير صالحة');
  if (n < min || n > max) throw new HttpError(400, 'قيمة رقمية خارج النطاق المسموح');
  return n;
}

/** التحقق من أن النص من قائمة قيم مسموحة */
export function cleanEnum<T extends string>(value: unknown, allowed: readonly T[], label = 'قيمة'): T {
  const s = String(value ?? '');
  if (!allowed.includes(s as T)) throw new HttpError(400, `${label} غير مسموح`);
  return s as T;
}
