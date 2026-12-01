#!/usr/bin/env python3
"""تصميم قوائم DEMO-002 (رفض) بنموذج متماسك يحل معادلات المحرك تلقائيًا.

القصة: شركة تجارة جملة تتراجع مبيعاتها 80→62 مليون خلال 3 سنوات تاريخية، تنزلق لخسائر متتالية،
يتحول تدفقها التشغيلي للسالب في آخر سنتين (2024، 2025)، وتغطية خدمة الدين DSCR تهبط تحت الصفر،
مع تمويل الخسائر بدين قصير الأجل متصاعد. الملكية تبقى موجبة (تتآكل من 28 إلى ~12 مليون) حتى
يأتي الرفض من البوابات المالية (تدفق سالب / DSCR / ICR / الرافعة) لا من انهيار الملكية.

المشتق لكل سنة: re من مطابقة الربح (np = Δre + div)، رأس المال العامل من أيام التحصيل/المخزون/السداد،
cfo بالطريقة غير المباشرة (np + da − ΔWC)، newdebt من Δالدين + prin، cash من مطابقة النقد،
وonca سدادة توازن الميزانية (تُطبع للتأكد أنها تبقى قريبة من قيمتها الأولى).
الفحوص: توازن ≤10، نقد ≤1% من الإيراد، ربح ≤2%، LTM = إيراد آخر سنة.
يكتب data/demo_reject_statements.json بصيغة [{kind, year, label, fields}] جاهزة للبذر.
"""
import json
import os

H = [2023, 2024, 2025]   # تاريخية
F = [2026, 2027, 2028]   # توقعات
ALL = H + F
LABELS = {2023: 'سنة 1', 2024: 'سنة 2', 2025: 'سنة 3', 2026: 'توقع 1', 2027: 'توقع 2', 2028: 'توقع 3'}

# التشغيل المُعطى (ريال)
OPS = {
    2023: dict(rev=80_000_000, cogs=60_000_000, sga=14_000_000, da=2_000_000, other=400_000, int=1_200_000, tax=0, capex=4_000_000, prin=4_000_000, div=0),
    2024: dict(rev=70_000_000, cogs=55_000_000, sga=13_500_000, da=2_100_000, other=500_000, int=1_400_000, tax=0, capex=3_000_000, prin=4_000_000, div=0),
    2025: dict(rev=62_000_000, cogs=49_500_000, sga=12_800_000, da=2_000_000, other=600_000, int=1_600_000, tax=0, capex=2_000_000, prin=4_000_000, div=0),
    2026: dict(rev=58_000_000, cogs=45_800_000, sga=11_800_000, da=1_800_000, other=600_000, int=1_700_000, tax=0, capex=1_500_000, prin=3_500_000, div=0),
    2027: dict(rev=56_000_000, cogs=43_800_000, sga=11_400_000, da=1_700_000, other=500_000, int=1_700_000, tax=0, capex=1_200_000, prin=3_500_000, div=0),
    2028: dict(rev=54_000_000, cogs=41_600_000, sga=11_000_000, da=1_600_000, other=500_000, int=1_600_000, tax=0, capex=1_200_000, prin=3_500_000, div=0),
}
# أيام التحصيل (من الإيراد) / المخزون (من التكلفة) / السداد (من التكلفة) — تتدهور مع تراجع الشركة
DAYS = {
    2023: dict(ar=55, inv=60, ap=70), 2024: dict(ar=60, inv=65, ap=65), 2025: dict(ar=70, inv=75, ap=60),
    2026: dict(ar=80, inv=80, ap=55), 2027: dict(ar=85, inv=85, ap=50), 2028: dict(ar=88, inv=88, ap=48),
}
# بنود ثابتة/معطاة في الميزانية
FIX = {
    2023: dict(sti=1_500_000, oca=1_000_000, ocl=1_500_000, oncl=2_000_000, cap=20_000_000, std=5_000_000, cltd=3_000_000, ltd=20_000_000),
    2024: dict(sti=1_200_000, oca=1_000_000, ocl=1_600_000, oncl=2_000_000, cap=20_000_000, std=7_000_000, cltd=3_500_000, ltd=20_500_000),
    2025: dict(sti=1_000_000, oca=800_000, ocl=1_700_000, oncl=2_000_000, cap=20_000_000, std=9_000_000, cltd=4_000_000, ltd=22_000_000),
    2026: dict(sti=900_000, oca=800_000, ocl=1_800_000, oncl=2_000_000, cap=20_000_000, std=10_500_000, cltd=4_000_000, ltd=24_000_000),
    2027: dict(sti=900_000, oca=800_000, ocl=1_800_000, oncl=2_000_000, cap=20_000_000, std=12_000_000, cltd=4_500_000, ltd=25_000_000),
    2028: dict(sti=900_000, oca=800_000, ocl=1_800_000, oncl=2_000_000, cap=20_000_000, std=13_000_000, cltd=5_000_000, ltd=26_000_000),
}
NFA0 = 30_000_000      # صافي الأصول الثابتة أول سنة (بعد ذلك: nfa = prev + capex − da)
RE0 = 6_000_000        # أرباح محتجزة قبل أول سنة
ONCA0 = 3_000_000      # أصول غير متداولة أخرى (ثابتة؛ السدادة تُطبع للتأكد)
NEWEQ = {y: 0 for y in ALL}
K = 1_000              # تقريب رأس المال العامل والتدفق التشغيلي لأقرب ألف


def k(x):
    return int(round(x / K) * K)


def np_of(s):
    return s['rev'] - s['cogs'] - s['sga'] - s['da'] - s['other'] - s['int'] - s['tax']


def debt(s):
    return s['std'] + s['cltd'] + s['ltd']


def solve():
    rows, prev = {}, None
    for y in ALL:
        o, b, d = OPS[y], FIX[y], DAYS[y]
        s = dict(o)
        s.update(b)
        s['neweq'], s['newdebt'], s['div'] = NEWEQ[y], 0, o['div']
        np_ = np_of(s)
        s['ar'], s['inv'], s['ap'] = k(o['rev'] * d['ar'] / 365), k(o['cogs'] * d['inv'] / 365), k(o['cogs'] * d['ap'] / 365)
        s['re'] = (RE0 if prev is None else prev['re']) + np_ - o['div']
        s['nfa'] = NFA0 if prev is None else prev['nfa'] + o['capex'] - o['da']
        wc = s['ar'] + s['inv'] + s['sti'] - s['ap']
        if prev is None:
            s['cfo'] = k(np_ + o['da'])
            s['newdebt'] = o['prin']
            s['onca'] = ONCA0
            liab_eq = s['ap'] + debt(s) + s['ocl'] + s['oncl'] + s['cap'] + s['re']
            s['cash'] = liab_eq - (s['sti'] + s['ar'] + s['inv'] + s['oca'] + s['nfa'] + s['onca'])
        else:
            wc_prev = prev['ar'] + prev['inv'] + prev['sti'] - prev['ap']
            # الطريقة غير المباشرة: التدفق التشغيلي يشمل تغيّر كل بنود رأس المال العامل (بما فيها oca/ocl)
            s['cfo'] = k(np_ + o['da'] - (wc - wc_prev) - (s['oca'] - prev['oca']) + (s['ocl'] - prev['ocl']))
            s['newdebt'] = debt(s) - debt(prev) + o['prin']
            s['cash'] = prev['cash'] + s['cfo'] - o['capex'] - o['prin'] + s['newdebt'] + s['neweq'] - o['div']
            liab_eq = s['ap'] + debt(s) + s['ocl'] + s['oncl'] + s['cap'] + s['re']
            s['onca'] = liab_eq - (s['cash'] + s['sti'] + s['ar'] + s['inv'] + s['oca'] + s['nfa'])
        rows[y] = s
        prev = s
    return rows


def verify(rows):
    problems = []
    for i, y in enumerate(ALL):
        s = rows[y]
        assets = s['cash'] + s['sti'] + s['ar'] + s['inv'] + s['oca'] + s['nfa'] + s['onca']
        liab_eq = s['ap'] + debt(s) + s['ocl'] + s['oncl'] + s['cap'] + s['re']
        if abs(assets - liab_eq) > 10:
            problems.append(f'{y}: ميزانية {assets - liab_eq:,.0f}')
        if abs(s['onca'] - ONCA0) > 50_000:
            problems.append(f'{y}: سدادة onca انحرفت ({s["onca"]:,.0f}) — البنود غير متماسكة')
        if s['cap'] + s['re'] <= 0:
            problems.append(f'{y}: ملكية سالبة')
        if s['cash'] <= 0:
            problems.append(f'{y}: نقد سالب')
        if i > 0:
            p = rows[ALL[i - 1]]
            implied = s['cfo'] - s['capex'] - s['prin'] + s['newdebt'] + s['neweq'] - s['div']
            if abs(implied - (s['cash'] - p['cash'])) > 0.01 * s['rev']:
                problems.append(f'{y}: نقد {implied - (s["cash"] - p["cash"]):,.0f}')
            if abs(np_of(s) - ((s['re'] - p['re']) + s['div'])) > 0.02 * s['rev']:
                problems.append(f'{y}: ربح')
    return problems


def report(rows):
    print(f"{'سنة':<6}{'إيراد':>9}{'ربح':>9}{'cfo':>9}{'نقد':>9}{'ملكية':>9}{'دين':>9}{'DSCR':>7}{'ICR':>7}{'CR':>6}")
    for y in ALL:
        s = rows[y]
        ebitda = s['rev'] - s['cogs'] - s['sga']
        ebit = ebitda - s['da']
        svc = s['int'] + s['prin']
        cr = (s['cash'] + s['sti'] + s['ar'] + s['inv'] + s['oca']) / (s['ap'] + s['std'] + s['cltd'] + s['ocl'])
        m = 1e6
        print(f"{y:<6}{s['rev']/m:>9.1f}{np_of(s)/m:>9.1f}{s['cfo']/m:>9.1f}{s['cash']/m:>9.1f}{(s['cap']+s['re'])/m:>9.1f}{debt(s)/m:>9.1f}{ebitda/svc:>7.2f}{ebit/s['int']:>7.2f}{cr:>6.2f}")


if __name__ == '__main__':
    rows = solve()
    report(rows)
    problems = verify(rows)
    if problems:
        print('فشل:', problems)
        raise SystemExit(1)
    print('كل الفحوص متوازنة ✓ (ميزانية ≤10، نقد ≤1%، ربح ≤2%، ملكية ونقد موجبان، onca مستقرة)')
    out = [{'kind': 'تاريخية' if y in H else 'توقعات', 'year': y, 'label': LABELS[y], 'fields': rows[y]} for y in ALL]
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'demo_reject_statements.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print('كُتب:', os.path.normpath(path))
