import { db, guard, session, handle, origin, Failure, json, digest } from '@/lib/server';
import { configured, sign } from '@/lib/pass';
import { schema, planSchema, plans } from '@/lib/model';
import { price, seal, stripe } from '@/lib/payment';
import { z } from 'zod';
export function POST(req: Request) {
  return handle(async () => {
    await guard(req, 'checkout', 8);
    const {
      sessionToken: owner,
      token,
      credits
    } = await session();
    if (credits) throw new Failure('Use your available credits first.', 409);
    const body = await json(req);
    const requestId = z.uuid().parse(body?.requestId);
    const plan = planSchema.parse(body.plan),
      draft = schema.parse(body);
    if (!configured() || !price(plan) || !process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) throw new Failure('Checkout unavailable. No payment taken.', 503);
    const hash = digest(JSON.stringify(draft));
    const serial = digest(owner + requestId);
    const id = digest(serial + plan + hash);
    const signed = await sign(draft, serial).catch(() => {
      throw new Failure('Pass signing failed. No payment taken.', 503);
    });
    const api = stripe();
    const item = await api.prices.retrieve(price(plan)!);
    if (item.currency !== 'usd' || item.unit_amount !== plans[plan].price || item.type !== 'one_time' || !item.active) throw new Failure('Price configuration error.', 503);
    await db.purchase.updateMany({
      where: {
        createdAt: {
          lt: new Date(Date.now() - 86400000)
        },
        signed: {
          not: null
        }
      },
      data: {
        signed: null
      }
    });
    const order = await db.purchase.upsert({
      where: {
        id
      },
      update: {},
      create: {
        id,
        owner,
        plan,
        draft: digest(serial + hash),
        signed: seal(signed, token)
      }
    });
    if (order.paid || Date.now() - order.createdAt.getTime() > 23 * 3600000) throw new Failure("Checkout closed. Reload or select a plan again.", 409);
    const checkout = await api.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [{
        price: item.id,
        quantity: 1
      }],
      metadata: {
        order: order.id
      },
      success_url: origin + '/api/checkout-success?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: origin + '/app?cancel=1'
    }, {
      idempotencyKey: order.id
    });
    if (!checkout.url) throw new Failure('Checkout unavailable.', 503);
    await db.purchase.update({
      where: {
        id: order.id
      },
      data: {
        checkout: checkout.id
      }
    });
    return Response.json({
      url: checkout.url
    });
  });
}
