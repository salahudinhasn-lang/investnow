import { defaultPolicy as loadDefaultPolicy, defaultSectorRefs } from '@/lib/engine/defaults';

/** حزمة السياسة الافتراضية من ملفات البيانات (نسخة جديدة في كل استدعاء لتعديلها بالاختبارات) */
export function defaultPolicy() {
  return loadDefaultPolicy();
}

export { defaultSectorRefs };
