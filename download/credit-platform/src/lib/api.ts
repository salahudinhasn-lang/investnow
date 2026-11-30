import { NextResponse } from 'next/server';
import { HttpError } from './auth';

/** غلاف موحد لمسارات الـAPI: تحويل الأخطاء إلى استجابات واضحة */
export function handle<T>(fn: () => Promise<T>): Promise<NextResponse> {
  return fn()
    .then((data) => NextResponse.json({ ok: true, data: data ?? null }))
    .catch((e) => {
      if (e instanceof HttpError) {
        return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
      }
      console.error(e);
      return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'خطأ غير متوقع' }, { status: 500 });
    });
}

export async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, 'جسم الطلب ليس JSON صالحًا');
  }
}
