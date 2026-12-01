import pg from 'pg';
const REF = 'blhllhpxjxkjnxzsfghf';
const pw = encodeURIComponent(process.env.SB_PW);
const variants = [
  { name: 'postgres@aws-0-us-east-1:6543', cs: `postgresql://postgres:${pw}@aws-0-us-east-1.pooler.supabase.com:6543/postgres?connect_timeout=6` },
  { name: 'postgres.ref@aws-0-us-east-1:5432', cs: `postgresql://postgres.${REF}:${pw}@aws-0-us-east-1.pooler.supabase.com:5432/postgres?connect_timeout=6` },
];
for (const v of variants) {
  const c = new pg.Client({ connectionString: v.cs, ssl: { rejectUnauthorized: false } });
  try { await c.connect(); const r = await c.query('select 1 as ok'); console.log('✅', v.name, r.rows[0]); await c.end(); }
  catch (e) { console.log('❌', v.name, String(e.message).slice(0, 80)); try { await c.end(); } catch {} }
}
