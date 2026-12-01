#!/usr/bin/env python3
"""ضبط بيانات الديمو القابلة للقبول في reference_data.json:
خفض توزيعة 2028 من 10م إلى 8م لتصبح التوزيعات ≤ 25% من صافي ربح التوقعات،
فتُلغى بوابة «توزيعات جوهرية» ويصبح قرار الديمو «قبولًا» (درجة ≥ 6).
كما يتحقق من توازن الميزانية ومطابقة النقد والربح لكل القوائم بعد التعديل.
"""
import json
import sys

PATH = 'data/reference_data.json'

def main():
    with open(PATH, encoding='utf-8') as f:
        d = json.load(f)
    fin = d['demo']['financial']

    changed = []
    st = fin['forecast']['E']
    if st.get('div') == 10_000_000:
        st['div'] = 8_000_000
        changed.append('2028 div: 10,000,000 -> 8,000,000')

    # تحقق شامل بعد التعديل
    problems = []
    for group in ('hist', 'forecast'):
        years = sorted(fin[group].values(), key=lambda s: s['year'])
        for i, s in enumerate(years):
            assets = s['cash'] + s['sti'] + s['ar'] + s['inv'] + s['oca'] + s['nfa'] + s['onca']
            liab_eq = s['ap'] + s['std'] + s['cltd'] + s['ocl'] + s['ltd'] + s['oncl'] + s['cap'] + s['re']
            if abs(assets - liab_eq) > 10:
                problems.append(f"{group} {s['year']}: فرق ميزانية {assets - liab_eq:,.0f}")
            if i > 0:
                prev = years[i - 1]
                implied = s['cfo'] - s['capex'] - s['prin'] + (s.get('newdebt') or 0) + (s.get('neweq') or 0) - (s.get('div') or 0)
                actual = s['cash'] - prev['cash']
                if abs(implied - actual) / s['rev'] > 0.01:
                    problems.append(f"{group} {s['year']}: مطابقة نقد {abs(implied - actual) / s['rev'] * 100:.2f}% > 1%")
                declared = (s['re'] - prev['re']) + (s.get('div') or 0)
                np_ = s['rev'] - s['cogs'] - s['sga'] - s['da'] - (s.get('other') or 0) - (s.get('int') or 0) - (s.get('tax') or 0)
                if abs(np_ - declared) / s['rev'] > 0.02:  # سماحية npTol نفسها في المحرك (فحص تنبيه)
                    problems.append(f"{group} {s['year']}: مطابقة ربح {abs(np_ - declared) / s['rev'] * 100:.2f}% > 2%")

    # إجمالي التوزيعات مقابل 25% من صافي أرباح التوقعات
    fc_np = sum(
        s['rev'] - s['cogs'] - s['sga'] - s['da'] - (s.get('other') or 0) - (s.get('int') or 0) - (s.get('tax') or 0)
        for s in fin['forecast'].values()
    )
    div_sum = sum((s.get('div') or 0) for g in ('hist', 'forecast') for s in fin[g].values())
    limit = 0.25 * fc_np
    print(f"صافي ربح التوقعات: {fc_np:,.0f} | إجمالي التوزيعات: {div_sum:,.0f} | الحد (25%): {limit:,.0f}")
    if div_sum > limit:
        problems.append(f"التوزيعات {div_sum:,.0f} > الحد {limit:,.0f}")

    if problems:
        print('مشاكل:')
        for p in problems:
            print(' -', p)
        sys.exit(1)

    if changed:
        with open(PATH, 'w', encoding='utf-8') as f:
            json.dump(d, f, ensure_ascii=False, indent=1)
        print('طُبّق:', '; '.join(changed))
    else:
        print('لا تغيير مطلوب')
    print('التحقق سليم: توازن ميزانية ومطابقة نقد وربح ضمن الحدود لكل السنوات')

if __name__ == '__main__':
    main()
