import Stripe from 'stripe';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { db, digest, Failure } from './server';
import { plans, planSchema, Plan } from './model';
export const stripe = () => new Stripe(process.env.STRIPE_SECRET_KEY!);
export const price = (plan: Plan) => process.env['STRIPE_PRICE_' + plan.toUpperCase()];
export function seal(data: Buffer, token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(digest('pass:' + token), 'hex'), iv);
  const body = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}
export function unseal(value: string, token: string) {
  const data = Buffer.from(value, 'base64');
  const cipher = createDecipheriv('aes-256-gcm', Buffer.from(digest('pass:' + token), 'hex'), data.subarray(0, 12));
  cipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]);
}
export async function fulfill(s: Pick<Stripe.Checkout.Session, "id" | "metadata" | "status" | "mode" | "payment_status" | "currency" | "amount_total">, owner?: string) {
  const order = await db.purchase.findUnique({
    where: {
      checkout: s.id
    }
  });
  if (!order || order.id !== s.metadata?.order || owner && order.owner !== owner) throw new Failure('Checkout belongs to another session.', 403);
  const plan = plans[planSchema.parse(order.plan)];
  if (s.status !== 'complete' || s.mode !== 'payment' || s.payment_status !== 'paid' || s.currency !== 'usd' || s.amount_total !== plan.price) throw new Failure('Payment not confirmed yet.', 409);
  await db.$transaction(async tx => {
    const claim = await tx.purchase.updateMany({
      where: {
        id: order.id,
        paid: false
      },
      data: {
        paid: true
      }
    });
    if (claim.count) {
      const granted = await tx.$executeRaw`UPDATE Session SET credits=min(999999,credits+${plan.count}) WHERE sessionToken=${order.owner}`;
      if (!granted) throw new Failure("Missing account.", 409);
    }
  });
}
export async function redeem(owner: string, id: string, draft: string) {
  await db.$transaction(async tx => {
    const inserted = await tx.$executeRaw`INSERT OR IGNORE INTO Redemption(id,owner,draft) VALUES (${id},${owner},${draft})`;
    if (!inserted) {
      const prior = await tx.redemption.findUnique({
        where: {
          id
        }
      });
      if (prior?.owner !== owner || prior.draft !== draft) throw new Failure('This request has already been used.', 409);
      return;
    }
    const debit = await tx.$executeRaw`UPDATE Session SET credits=CASE WHEN credits=999999 THEN credits ELSE credits-1 END WHERE sessionToken=${owner} AND credits>0`;
    if (!debit) throw new Failure('Choose a plan to continue.', 402);
  });
}
