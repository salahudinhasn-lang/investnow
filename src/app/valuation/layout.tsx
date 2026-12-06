import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'أداة التقييم المالي للشركات | InvestNow',
  description:
    'احسب قيمة شركتك بستة أساليب تقييم عالمية (بطاقة الأداء، Berkus، مجموع المخاطر، VC، DCF، مضاعفات السوق) بمعطيات السوق السعودي والخليجي، عبر 95 سؤالًا في 9 محاور.',
};

export default function ValuationLayout({ children }: { children: React.ReactNode }) {
  return children;
}

