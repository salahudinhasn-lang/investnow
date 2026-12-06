const fs=require('fs');const b=JSON.parse(fs.readFileSync('data/valuation_questions.json','utf8'));
b.sections.forEach(s=>{console.log('##',s.id,s.title); console.log('   '+s.questions.map(q=>q.id+(q.field?'*':'')).join(', '));});
