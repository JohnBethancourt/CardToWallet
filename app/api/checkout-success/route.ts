import { db, session, handle, origin, Failure } from '@/lib/server';
import { stripe, fulfill } from '@/lib/payment';
export function GET(req: Request) {
  return handle(async () => {
    const {
      sessionToken
    } = await session();
    const id = new URL(req.url).searchParams.get('session_id');
    if (!id || !(await db.purchase.findFirst({
      where: {
        checkout: id,
        owner: sessionToken
      }
    }))) throw new Failure('Return in the browser you used at checkout.', 403);
    await fulfill(await stripe().checkout.sessions.retrieve(id), sessionToken);
    return Response.redirect(origin + '/app?paid=1', 303);
  });
}
