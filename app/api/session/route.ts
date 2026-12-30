import { guard, session, handle } from '@/lib/server';
import { configured } from '@/lib/pass';
export function POST(req: Request) {
  return handle(async () => {
    await guard(req, 'session', 100);
    const {
      credits
    } = await session(true);
    return Response.json({
      credits,
      mock: !configured(),
      vision: !!process.env.OPENAI_API_KEY
    });
  });
}
