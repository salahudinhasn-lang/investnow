import { describe, expect, it } from 'vitest';
import { createHmac } from 'crypto';
import { cleanEnum, cleanNumber, cleanText } from '../src/lib/security';
import { createToken, verifyToken, SESSION_TTL } from '../src/lib/auth';
import { hashPassword, verifyPassword } from '../src/lib/auth';
import { HttpError } from '../src/lib/auth';

describe('تنظيف المدخلات', () => {
  it('يقبل نصًا عاديًا ويقصّ الفراغات', () => {
    expect(cleanText('  شركة أفق  ', 50)).toBe('شركة أفق');
  });

  it('يرفض وسوم HTML/سكربت', () => {
    expect(() => cleanText('<script>alert(1)</script>')).toThrow(HttpError);
    expect(() => cleanText('مرحبا <img src=x onerror=alert(1)>')).toThrow(HttpError);
  });

  it('يرفض النص الأطول من الحد', () => {
    expect(() => cleanText('ا'.repeat(20), 10)).toThrow(HttpError);
  });

  it('يزيل أحرف التحكم', () => {
    expect(cleanText('شركة\u0000\u0007 اختبار')).toBe('شركة اختبار');
  });

  it('يقبل رقمًا داخل النطاق ويرفض خارجه وغير الرقمي', () => {
    expect(cleanNumber('1,500', 0, 10_000)).toBe(1500);
    expect(cleanNumber(null, 0, 10)).toBeNull();
    expect(() => cleanNumber('abc', 0, 10)).toThrow(HttpError);
    expect(() => cleanNumber(1e15, 0, 10)).toThrow(HttpError);
  });

  it('يقبل قيمة من القائمة ويرفض غيرها', () => {
    expect(cleanEnum('SA', ['SA', 'AE'] as const)).toBe('SA');
    expect(() => cleanEnum('US', ['SA', 'AE'] as const)).toThrow(HttpError);
  });
});

describe('كلمات السر', () => {
  it('الهاش الجديد bcrypt ويُتحقق منه', () => {
    const h = hashPassword('S3cret-pass!');
    expect(h.startsWith('bcrypt$')).toBe(true);
    expect(h).not.toContain('S3cret-pass!');
    expect(verifyPassword('S3cret-pass!', h).ok).toBe(true);
    expect(verifyPassword('wrong', h).ok).toBe(false);
  });

  it('كلمتان متطابقتان تنتجان هاشين مختلفين (salt)', () => {
    expect(hashPassword('same')).not.toBe(hashPassword('same'));
  });

  it('يرفض هاشًا تالفًا بدل أن يرمي استثناء', () => {
    expect(verifyPassword('x', 'bcrypt$not-a-hash').ok).toBe(false);
    expect(verifyPassword('x', 'garbage').ok).toBe(false);
  });

  it('يتعرف على صيغة scrypt القديمة ويطلب ترقيتها', () => {
    // salt:hash تجريبي بصيغة scrypt (64 بايت)
    const legacy = 'a1b2c3d4:' + 'ab'.repeat(64);
    const res = verifyPassword('whatever', legacy);
    expect(res.ok).toBe(false);
    expect(res.needsRehash).toBe(false); // كلمة سر خاطئة ⇒ لا ترقية
  });
});


describe('الجلسة الموقّعة', () => {
  const secret = process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 32
    ? process.env.AUTH_SECRET
    : 'dev-secret-change-me-in-production-0123456789';
  const sign = (payload: Record<string, unknown>) => {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    return body + '.' + createHmac('sha256', secret).update(body).digest('base64url');
  };
  const base = { uid: 'u1', role: 'ANALYST', name: 'مستخدم', email: 'a@b.sa' };

  it('يقبل توكنًا صادرًا عن المنصة ويحمل مدة 8 ساعات', () => {
    const t = createToken(base);
    const s = verifyToken(t);
    expect(s?.uid).toBe('u1');
    expect(s?.exp).toBeGreaterThan(Date.now() + SESSION_TTL - 5000);
  });

  it('يرفض توكنًا منتهي الصلاحية', () => {
    expect(verifyToken(sign({ ...base, exp: Date.now() - 1000 }))).toBeNull();
  });

  it('يرفض توقيعًا معدّلًا أو توقيعًا بطول مختلف', () => {
    const t = createToken(base);
    expect(verifyToken(t.slice(0, -2) + 'xx')).toBeNull();
    expect(verifyToken(sign({ ...base, exp: Date.now() + 1000 }).replace(/\.[^.]+$/, '.short'))).toBeNull();
  });

  it('يرفض توكنًا بلا uid أو بصيغة غير صالحة', () => {
    expect(verifyToken(sign({ ...base, uid: '', exp: Date.now() + 1000 }))).toBeNull();
    expect(verifyToken('not-a-token')).toBeNull();
    expect(verifyToken(undefined)).toBeNull();
  });
});
