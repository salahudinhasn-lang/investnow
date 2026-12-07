import { requireWriter, HttpError } from '@/lib/auth';
import { assertApplicationAccess } from '@/lib/authz';
import { handle, readJson } from '@/lib/api';
import { buildEngineInput } from '@/lib/mapping';
import { runEngine } from '@/lib/engine/engine';
import { parsePolicyJson, defaultPolicyJson } from '@/lib/policy-validation';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireWriter('ANALYST', 'REVIEWER', 'COMMITTEE', 'POLICY_MANAGER');
    const { id } = await params;
    await assertApplicationAccess(s, id, { write: true });
    const body = await readJson<{ policyJson?: string; inputOverrides?: Record<string, unknown> }>(req, 256 * 1024);
    const policyJson = parsePolicyJson(body.policyJson ?? defaultPolicyJson());
    const input = await buildEngineInput(id, { policy: policyJson });
    if (!input) throw new HttpError(404, 'الطلب غير موجود');
    // تجاوزات المدخلات (ما-لو على مستوى الشركة/الطلب)
    if (body.inputOverrides) {
      for (const [k, v] of Object.entries(body.inputOverrides)) {
        if (k in input.company) (input.company as unknown as Record<string, unknown>)[k] = v;
        else if (k in input.application) (input.application as unknown as Record<string, unknown>)[k] = v;
      }
    }
    return runEngine(input);
  });
}
