/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // لا نكشف تقنية الخادم في الترويسات
  poweredByHeader: false,
  // لا خرائط مصدر في متصفح الزائر (تبقى في السجلات فقط)
  productionBrowserSourceMaps: false,
};

export default nextConfig;
