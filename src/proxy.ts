import { NextResponse, type NextRequest } from 'next/server';

/**
 * طبقة أمان عامة:
 * 1) فرض HTTPS في الإنتاج (أي طلب http يُحوَّل 308 إلى https).
 * 2) رفض الطلبات المعدِّلة العابرة للمواقع على /api (حماية CSRF).
 * 3) ترويسات أمان على كل استجابة (HSTS, CSP, nosniff, منع التأطير الخارجي).
 *
 * ملاحظة: في Next 16 صار اسم هذا الملف proxy.ts والدالة proxy (بديل middleware).
 */

const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';

function securityHeaders(isHttps: boolean): Record<string, string> {
  const h: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Content-Security-Policy': [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'self'",
      "img-src 'self' data: blob:",
      "font-src 'self' https://fonts.gstatic.com data:",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      // Next.js يحتاج سكربتات مضمّنة للترطيب؛ لا يوجد أي إدخال مستخدم يُعرض كـHTML
      "script-src 'self' 'unsafe-inline'" + (isProd ? '' : " 'unsafe-eval'"),
      "connect-src 'self'",
      "form-action 'self'",
    ].join('; '),
  };
  if (isHttps && isProd) h['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  return h;
}

export function proxy(req: NextRequest) {
  const host = req.headers.get('host') ?? '';
  const proto = (req.headers.get('x-forwarded-proto') ?? '').split(',')[0].trim().toLowerCase();
  const isHttp = proto === 'http';
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);

  if (isProd && isHttp && !isLocal) {
    const url = req.nextUrl.clone();
    url.protocol = 'https:';
    url.host = host;
    return NextResponse.redirect(url, 308);
  }

  const method = req.method.toUpperCase();
  if (req.nextUrl.pathname.startsWith('/api/') && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    if ((req.headers.get('sec-fetch-site') ?? '').toLowerCase() === 'cross-site') {
      return NextResponse.json({ ok: false, error: 'طلب غير مسموح من مصدر آخر' }, { status: 403 });
    }
    const origin = req.headers.get('origin');
    if (origin) {
      let originHost = '';
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = '';
      }
      const target = (req.headers.get('x-forwarded-host') ?? host).toLowerCase();
      if (!originHost || originHost.toLowerCase() !== target) {
        return NextResponse.json({ ok: false, error: 'مصدر الطلب لا يطابق النطاق' }, { status: 403 });
      }
    }
  }

  const res = NextResponse.next();
  const https = isProd || proto === 'https';
  for (const [k, v] of Object.entries(securityHeaders(https))) res.headers.set(k, v);
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)'],
};
