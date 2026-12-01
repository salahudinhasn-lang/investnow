// اكتشاف منطقة مشروع Supabase عبر الاتصال الفعلي بالـpooler
// كلمة المرور تُقرأ من متغير البيئة SB_PW فقط ولا تُخزن في أي ملف
import pg from 'pg';

const REF = 'blhllhpxjxkjnxzsfghf';
const REGIONS = [
  'us-east-1', 'us-east-2', 'us-west-1', 'us-west-2',
  'eu-central-1', 'eu-west-1', 'eu-west-2', 'eu-west-3', 'eu-north-1',
  'ap-southeast-1', 'ap-southeast-2', 'ap-northeast-1', 'ap-south-1', 'sa-east-1',
];

const pw = process.env.SB_PW;
if (!pw) { console.error('SB_PW مفقود'); process.exit(1); }
const encoded = encodeURIComponent(pw);

const HOSTS = [];
  for (const v of ['aws-0', 'aws-1']) for (const r of REGIONS) HOSTS.push(`${v}-${r}.pooler.supabase.com`);
for (const host of HOSTS) {
  const cs = `postgresql://postgres.${REF}:${encoded}@${host}:6543/postgres?connect_timeout=6`;
  const client = new pg.Client({ connectionString: cs, ssl: { rejectUnauthorized: false } });
  const t = setTimeout(() => { client.end().catch(() => {}); }, 8000);
  try {
    await client.connect();
    const r = await client.query('select current_user, version()');
    clearTimeout(t);
    console.log(`✅ النجاح من ${host}: user=${r.rows[0].current_user}`);
    await client.end();
    console.log(`HOST=${host}`);
    process.exit(0);
  } catch (e) {
    clearTimeout(t);
    const msg = String(e.message || e).slice(0, 90);
    console.log(`${host}: ${msg}`);
    try { await client.end(); } catch {}
  }
}
console.log('NO_REGION_FOUND');
process.exit(2);
