const fs=require('fs');const b=JSON.parse(fs.readFileSync('data/valuation_questions.json','utf8'));
const want=['regulatory_advantage','revenue_model','tax_regime','recurring_revenue_share','churn','contract_length_months','esop','founder_equity','market_share','entry_barriers','replication_cost','employees_count','total_raised','pre_money_valuation','capex_ttm','working_capital','opex_ttm','sam','som','target_customers'];
b.sections.forEach(s=>s.questions.forEach(q=>{ if(want.includes(q.id)) console.log(q.id,'|',q.type,'|',JSON.stringify(q.options?.map(o=>o.value))||'','|',q.label);}));
