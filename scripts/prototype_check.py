# -*- coding: utf-8 -*-
"""تحقق سريع: حساب مؤشرات 19 تاريخية للحالة الذهبية ومطابقة درجة المحور المستهدفة 6.47"""
import json, math

d = json.load(open('/home/z/my-project/upload/reference_data.json'))
hist = d['demo']['financial']['hist']
years = ['E', 'F', 'G']  # 2023, 2024, 2025
st = [hist[y] for y in years]

def np_(s): return s['rev'] - s['cogs'] - s['sga'] - s['da'] - s['other'] - s['int'] - s['tax']
def ebitda(s): return s['rev'] - s['cogs'] - s['sga']
def ebit(s): return ebitda(s) - s['da']
def debt(s): return s['std'] + s['cltd'] + s['ltd']
def eq_(s): return s['cap'] + s['re']
def ca(s): return s['cash'] + s['sti'] + s['ar'] + s['inv'] + s['oca']
def cl(s): return s['ap'] + s['std'] + s['cltd'] + s['ocl'] + s['oncl']

ind = {}
ind['CAGR'] = [(st[-1]['rev'] / st[0]['rev']) ** (1 / (len(st) - 1)) - 1]
ind['SalesGrowth'] = [st[-1]['rev'] / st[-2]['rev'] - 1]
ind['GPM'] = [(s['rev'] - s['cogs']) / s['rev'] for s in st]
ind['NPM'] = [np_(s) / s['rev'] for s in st]
ind['ROA'] = [np_(s) / (ca(s) + s['nfa'] + s['onca']) for s in st]
ind['ROE'] = [np_(s) / eq_(s) if eq_(s) > 0 else -9.99 for s in st]
ind['SGA'] = [s['sga'] / s['rev'] for s in st]
ind['CR'] = [ca(s) / cl(s) for s in st]
ind['QR'] = [(ca(s) - s['inv']) / cl(s) for s in st]
ind['NWC'] = [(ca(s) - cl(s)) / s['rev'] for s in st]
ar_avg = [(st[i]['ar'] + st[i+1]['ar']) / 2 for i in range(len(st)-1)]
inv_avg = [(st[i]['inv'] + st[i+1]['inv']) / 2 for i in range(len(st)-1)]
ap_avg = [(st[i]['ap'] + st[i+1]['ap']) / 2 for i in range(len(st)-1)]
ar_d = [ar_avg[i] / st[i+1]['rev'] * 365 for i in range(len(ar_avg))]
inv_d = [inv_avg[i] / st[i+1]['cogs'] * 365 for i in range(len(inv_avg))]
ap_d = [ap_avg[i] / st[i+1]['cogs'] * 365 for i in range(len(ap_avg))]
ind['AR'] = ar_d  # أيام التحصيل لكل انتقال سنة
ind['INV'] = inv_d
ind['AP'] = ap_d
ind['CCC'] = [ar_d[i] + inv_d[i] - ap_d[i] for i in range(len(ar_d))]
ind['CFO'] = [s['cfo'] / s['rev'] for s in st]
ind['LEV'] = [debt(s) / ebitda(s) if ebitda(s) > 0 else 99 for s in st]
ind['GEAR'] = [debt(s) / eq_(s) if eq_(s) > 0 else 99 for s in st]
ind['ICR'] = [ebit(s) / s['int'] if s['int'] > 0 else 99 for s in st]
ind['DSCR'] = [ebitda(s) / (s['int'] + s['prin']) if (s['int'] + s['prin']) > 0 else 99 for s in st]

w3 = [0.5, 0.3, 0.2]
def baseline(vals):
    vals = list(vals)[::-1]  # الأحدث أولًا
    n = len(vals)
    if n >= 3: return sum(w * v for w, v in zip(w3, vals[:3]))
    if n == 2: return 0.6 * vals[0] + 0.4 * vals[1]
    return vals[0]

# درجات: الجداول — المؤشرات -> صف الجدول
table = {r['index']: r for r in d['demo']['tables']['hist_policy_aligned']}
# mapping: key -> table row index
row_of = {'CAGR': 1, 'SalesGrowth': 1, 'GPM': 2, 'NPM': 3, 'ROA': 4, 'ROE': 5, 'SGA': 6,
          'CR': 7, 'QR': 8, 'NWC': 9, 'AR': 10, 'AP': 11, 'INV': 12, 'CCC': 13, 'CFO': 14,
          'LEV': 15, 'GEAR': 16, 'ICR': 17, 'DSCR': 18}
w_of = {'CAGR': .05, 'SalesGrowth': .06, 'GPM': .07, 'NPM': .07, 'ROA': .03, 'ROE': .02,
        'SGA': .04, 'CR': .05, 'QR': .05, 'NWC': .03, 'AR': .03, 'AP': .02, 'INV': .02,
        'CCC': .04, 'CFO': .12, 'LEV': .08, 'GEAR': .06, 'ICR': .08, 'DSCR': .08}

def grade(key, value):
    r = table[row_of[key]]
    cuts = [c for c in r['cuts'] if c is not None]
    if r['direction'] == 1:
        return 1 + sum(1 for c in cuts if c < value)
    return 1 + sum(1 for c in cuts if c >= value)

print(f"{'مؤشر':<12} {'الأساس':>10} {'الدرجة':>6} {'قيم السنوات'}")
total_w, total_s = 0.0, 0.0
for key in w_of:
    vals = ind[key]
    b = baseline(vals)
    g = grade(key, b)
    total_w += w_of[key]; total_s += w_of[key] * g
    fmt = ['%.4f' % v for v in vals]
    print(f"{key:<12} {b:>10.4f} {g:>6} {fmt}")
print(f"\nمجموع الأوزان = {total_w:.4f}  درجة المحور التاريخي = {total_s/total_w:.4f}  (المستهدف ≈ 6.47)")

# التوقعات
fc = d['demo']['financial']['forecast']
fy = [fc['C'], fc['D'], fc['E']]
wF = [0.5, 0.3, 0.2]
def npf(s): return np_(s)
def ebitdaf(s): return ebitda(s)
fin = {}
fin['CAGR'] = [(fy[-1]['rev'] / st[-1]['rev']) ** (1 / len(fy)) - 1]
fin['SalesGrowth'] = [(fy[-1]['rev'] / fy[0]['rev']) ** (1 / (len(fy) - 1)) - 1]
fin['GPM'] = [(s['rev'] - s['cogs']) / s['rev'] for s in fy]
fin['NPM'] = [npf(s) / s['rev'] for s in fy]
fin['ROA'] = [npf(s) / (ca(s) + s['nfa'] + s['onca']) for s in fy]
fin['ROE'] = [npf(s) / eq_(s) for s in fy]
fin['SGA'] = [s['sga'] / s['rev'] for s in fy]
fin['CR'] = [ca(s) / cl(s) for s in fy]
fin['QR'] = [(ca(s) - s['inv']) / cl(s) for s in fy]
fin['NWC'] = [(ca(s) - cl(s)) / s['rev'] for s in fy]
far = [fy[i]['ar'] / fy[i]['rev'] * 365 for i in range(3)]  # توقع: رصيد نهاية السنة
finv = [fy[i]['inv'] / fy[i]['cogs'] * 365 for i in range(3)]
fap = [fy[i]['ap'] / fy[i]['cogs'] * 365 for i in range(3)]
fin['AR'], fin['INV'], fin['AP'] = far, finv, fap
fin['CCC'] = [far[i] + finv[i] - fap[i] for i in range(3)]
fin['CFO'] = [s['cfo'] / s['rev'] for s in fy]
fin['LEV'] = [debt(s) / ebitdaf(s) for s in fy]
fin['GEAR'] = [debt(s) / eq_(s) for s in fy]
fin['ICR'] = [ebit(s) / s['int'] if s['int'] > 0 else 99 for s in fy]
fin['DSCR'] = [ebitdaf(s) / (s['int'] + s['prin']) for s in fy]

ftable = {r['index']: r for r in d['demo']['tables']['forecast_policy_aligned']}
wF_of = {'CAGR': .03, 'SalesGrowth': .03, 'GPM': .05, 'NPM': .05, 'ROA': .02, 'ROE': .02,
         'SGA': .03, 'CR': .05, 'QR': .05, 'NWC': .03, 'AR': .03, 'AP': .02, 'INV': .02,
         'CCC': .04, 'CFO': .14, 'LEV': .08, 'GEAR': .07, 'ICR': .10, 'DSCR': .14}

# تذبذب السنوات التاريخية 3: انحراف المجتمع / |المتوسط|
def pop_cv(vals):
    m = sum(vals) / len(vals)
    var = sum((v - m) ** 2 for v in vals) / len(vals)
    return (var ** 0.5) / abs(m) if m != 0 else 0

# فجوة التفاؤل: نمو المبيعات أو الهامش الصافي
fc_NPM_base = sum(w * v for w, v in zip(wF, fin['NPM']))
hist_NPM_base = baseline(ind['NPM'])
gap_growth = fin['SalesGrowth'][0] - ind['SalesGrowth'][0]
gap_npm = fc_NPM_base - hist_NPM_base
gap = max(0, max(gap_growth, gap_npm))
conf = 1.0 if gap <= 0.10 else (0.85 if gap <= 0.25 else (0.70 if gap <= 0.50 else 0.50))
print(f"\nفجوة التفاؤل: نمو {gap_growth:.4f}، هامش {gap_npm:.4f} ⇒ conf = {conf}")

tw, ts = 0.0, 0.0
print(f"\n{'مؤشر متوقع':<12} {'القيمة':>9} {'خام':>4} {'مرجع':>4} {'معدل':>4}")
for key in wF_of:
    vals = fin[key]
    b = sum(w * v for w, v in zip(wF, vals[:3]))
    r_ = ftable[row_of[key]]
    cuts = [c for c in r_['cuts'] if c is not None]
    raw = 1 + (sum(1 for c in cuts if c < b) if r_['direction'] == 1 else sum(1 for c in cuts if c >= b))
    ref_g = grade(key, baseline(ind[key]))
    adj = ref_g + (raw - ref_g) * conf if raw > ref_g else raw
    tw += wF_of[key]; ts += wF_of[key] * adj
    print(f"{key:<12} {b:>9.4f} {raw:>4} {ref_g:>4} {adj:>4}")
print(f"درجة المحور المتوقع = {ts/tw:.4f} (المستهدف ≈ 6.76)")

# النوعي
opts = d['demo']['options']; answers = d['demo']['answers']; questions = d['questions']
def qgrade(qid, label):
    for o in opts[str(qid)]:
        if o['label'] == label: return o['grade']
    return None
axes = {'الإدارة': [], 'أداء الشركة': [], 'التاريخ الائتماني': [], 'القانوني والنظامي': []}
for q in questions:
    if q['weight'] == 0: continue
    a = answers[str(q['id'])]
    g = qgrade(q['id'], a['answer'])
    v = 1 if a['verification'] == 'متحقق' else (0.5 if a['verification'] == 'جزئي' else 0)
    axes[q['section']].append((q['weight'], g, v, q['id']))
print()
for name, items in axes.items():
    tw2 = sum(w for w, g, v, qid in items if g is not None)
    ts2 = sum(w * v * g for w, g, v, qid in items if g is not None and v > 0)
    cov = sum(w * v for w, g, v, qid in items if g is not None) / tw2 if tw2 else 0
    print(f"{name}: درجة = {ts2/tw2:.4f}  تغطية تحقق = {cov:.2%}")
