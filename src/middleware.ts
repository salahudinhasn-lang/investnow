import { type NextRequest } from 'next/server';
import { updateSession } from '@/utils/supabase/middleware';

// Middleware لتحديث جلسات Supabase — الحماية الفعلية للمسارات تبقى
// في مكونات الخادم عبر src/lib/auth.ts (جلسة crp_session الخاصة بالمنصة)
export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * مطابقة كل المسارات عدا:
     * - _next/static (ملفات ثابتة)
     * - _next/image (تحسين الصور)
     * - favicon.ico (أيقونة الموقع)
     * - ملفات الصور الشائعة
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
