import { bytes, handle, Failure } from '@/lib/server';
import { stripe, fulfill } from '@/lib/payment';
export function POST(req: Request) {
  return handle(async () => {
    if (!process.env.STRIPE_WEBHOOK_SECRET || !process.env.STRIPE_SECRET_KEY) throw new Failure('Webhook unavailable.', 503);
    const raw = await bytes(req);
    let event;
    try {
      event = stripe().webhooks.constructEvent(raw, req.headers.get('stripe-signature') || '', process.env.STRIPE_WEBHOOK_SECRET!);
    } catch {
      throw new Failure('Invalid signature.');
    }
    if (event.type === 'checkout.session.completed' && event.data.object.payment_status === 'paid') await fulfill(event.data.object);
    return Response.json({
      received: true
    });
  });
}
