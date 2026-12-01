import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const createClient = (request: NextRequest) => {
  // غياب متغيرات Supabase → تجاوز تام بلا إنشاء عميل (يمنع انهيار كل الطلبات)
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.next({ request: { headers: request.headers } });
  }
  // Create an unmodified response
  let supabaseResponse = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(
    supabaseUrl!,
    supabaseKey!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    },
  );

  return supabaseResponse
};

// تحديث جلسات Supabase على كل طلب (يُستدعى من src/middleware.ts)
export async function updateSession(request: NextRequest) {
  // غياب متغيرات Supabase → تمرير مباشر بلا أي اتصال أو عميل
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.next({ request });
  }
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    supabaseUrl!,
    supabaseKey!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    },
  );

  // لا توجد جلسة Supabase (لا كوكي sb-*) → لا حاجة لأي اتصال خارجي؛
  // هذا يمنع تأخير أو فشل الطلبات في بيئات النشر المحظورة شبكيًا
  const hasSupabaseSession = request.cookies.getAll().some((c) => c.name.startsWith('sb-'));
  if (hasSupabaseSession) {
    // ملاحظة: لا تُنفِّذ كودًا بين إنشاء العميل و getUser()
    // وإلا قد تتوقف الجلسة العشوائية من التحديث بشكل دوري.
    try {
      await supabase.auth.getUser();
    } catch {
      // فشل الوصول لخدمة Supabase لا يعطل المنصة — تجاهل بأمان
    }
  }

  return supabaseResponse;
}
