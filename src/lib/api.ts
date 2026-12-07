import { NextResponse } from 'next/server';
import { HttpError } from './auth';

/**
 * غلاف موحد لمسارات الـAPI: تحويل الأخطاء إلى استجابات واضحة.
 * أي خطأ غير متوقع يُسجَّل داخليًا وتُعاد رسالة عامة بلا تفاصيل تقنية.
 */
export function handle<T>(fn: () => Promise<T>): Promise<NextResponse> {
  return fn()
    .then((data) => NextResponse.json({ ok: true, data: data ?? null }))
    .catch((e) => {
      if (e instanceof HttpError) {
        return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
      }
      const ref = Math.random().toString(36).slice(2, 10).toUpperCase();
      console.error(`[api:${ref}]`, e);
      return NextResponse.json(
        { ok: false, error: 'حدث خطأ غير متوقع. حاول لاحقًا.', ref },
        { status: 500 },
      );
    });
}

const DEFAULT_MAX = 1024 * 1024; // 1MB

/**
 * قراءة JSON بحد أقصى للحجم ونوع محتوى صريح.
 * تُمرَّر قيمة أكبر للمسارات التي تستقبل مستندات.
 */
export async function readJson<T>(req: Request, maxBytes = DEFAULT_MAX): Promise<T> {
  const type = (req.headers.get('content-type') ?? '').toLowerCase();
  if (!type.includes('application/json')) throw new HttpError(415, 'نوع المحتوى يجب أن يكون application/json');
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(declared) && declared > maxBytes) throw new HttpError(413, 'حجم الطلب كبير جدًا');
  const raw = await req.text();
  if (Buffer.byteLength(raw, 'utf8') > maxBytes) throw new HttpError(413, 'حجم الطلب كبير جدًا');
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new HttpError(400, 'جسم الطلب ليس JSON صالحًا');
  }
}
