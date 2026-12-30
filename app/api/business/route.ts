import { guard, db, handle, json } from '@/lib/server';
import { z } from 'zod';
export function POST(req: Request) {
  return handle(async () => {
    await guard(req, 'signup', 10);
    const email = z.email().max(254).parse((await json(req))?.email).toLowerCase();
    await db.signup.upsert({
      where: {
        email
      },
      create: {
        email
      },
      update: {}
    });
    return Response.json({
      ok: true
    });
  });
}
