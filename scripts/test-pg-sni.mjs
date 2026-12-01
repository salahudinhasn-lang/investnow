import pg from 'pg';
const REF = 'blhllhpxjxkjnxzsfghf';
const pw = encodeURIComponent(process.env.SB_PW);
const variants = [
  { name: 'SNI=db.ref + user=postgres.ref', host: 'aws-0-us-east-1.pooler.supabase.com', sni: `db.${REF}.supabase.co`, user: `postgres.${REF}` },
  { name: 'SNI=db.ref + user=postgres', host: 'aws-0-us-east-1.pooler.supabase.com', sni: `db.${REF}.supabase.co`, user: 'postgres' },
  { name: 'SNI=ref.pooler + user=postgres.ref', host: 'aws-0-us-east-1.pooler.supabase.com', sni: `${REF}.pooler.supabase.com`, user: `postgres.${REF}` },
];
for (const v of variants) {
  const cs = `postgresql://${v.user}:${pw}@${v.host}:6543/postgres?connect_timeout=6`;
  const c = new pg.Client({ connectionString: cs, ssl: { rejectUnauthorized: false, servername: v.sni } });
  try { await c.connect(); const r = await c.query('select version()'); console.log('✅', v.name, '→', String(r.rows[0].version).slice(0, 40)); await c.end(); }
  catch (e) { console.log('❌', v.name, String(e.message).slice(0, 90)); try { await c.end(); } catch {} }
}
