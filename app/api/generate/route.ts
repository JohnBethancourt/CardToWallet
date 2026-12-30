import { guard, db, digest, session, handle, Failure, json } from '@/lib/server';
import { configured, sign } from '@/lib/pass';
import { redeem, unseal } from '@/lib/payment';
import { schema } from '@/lib/model';
import { z } from 'zod';
export function POST(req: Request) {
  return handle(async () => {
    await guard(req, 'generate');
    const {
      sessionToken: owner,
      token,
      credits
    } = await session();
    const body = await json(req),
      draft = schema.parse(body);
    const id = z.uuid().parse(body.requestId);
    const hash = digest(JSON.stringify(draft));
    const serial = digest(owner + id);
    const cached = await db.purchase.findFirst({
      where: {
        owner,
        draft: digest(serial + hash),
        paid: true,
        signed: {
          not: null
        },
        createdAt: {
          gt: new Date(Date.now() - 86400000)
        }
      }
    });
    if (!cached && !configured()) return Response.json({
      mock: true,
      notice: 'MOCK ONLY — unsigned JSON, not an Apple Wallet pass. No payment or credits used.',
      ...draft
    });
    if (!credits && !(await db.redemption.findFirst({
      where: {
        id,
        owner,
        draft: hash
      }
    }))) throw new Failure('Payment required.', 402);
    const data = cached?.signed ? unseal(cached.signed, token) : await sign(draft, serial).catch(() => {
      throw new Failure('Signing failed. No credits used.', 503);
    });
    await redeem(owner, id, hash);
    return new Response(new Uint8Array(data), {
      headers: {
        'Content-Type': 'application/vnd.apple.pkpass',
        'Content-Disposition': 'attachment; filename="membership.pkpass"',
        'Cache-Control': 'no-store'
      }
    });
  });
}
