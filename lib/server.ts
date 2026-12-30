import { PrismaClient } from '@prisma/client';
import { PrismaLibSQL } from '@prisma/adapter-libsql';
import { createHash, randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import { z } from 'zod';
const env = process.env;
if (env.VERCEL === "1" && (!env.TURSO_DATABASE_URL?.startsWith("libsql://") || !env.TURSO_AUTH_TOKEN || !env.APP_URL?.startsWith('https://'))) throw Error('Set persistent Turso credentials and HTTPS APP_URL on Vercel');
const globalDB = globalThis as typeof globalThis & {
  client?: PrismaClient;
};
export const db = globalDB.client ??= new PrismaClient({
  adapter: new PrismaLibSQL({
    url: env.TURSO_DATABASE_URL || env.DATABASE_URL?.replace(/^file:\.\//, 'file:./prisma/') || 'file:./prisma/dev.db',
    authToken: env.TURSO_AUTH_TOKEN
  }, {
    timestampFormat: 'unixepoch-ms'
  })
});
export const origin = env.APP_URL || 'http://localhost:3000';
export const digest = (s: string) => createHash('sha256').update(s).digest('hex');
export class Failure extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}
export async function handle(fn: () => Promise<Response>) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Failure) return Response.json({
      error: e.message
    }, {
      status: e.status
    });
    if (e instanceof z.ZodError || e instanceof SyntaxError) return Response.json({
      error: 'Check your fields and try again.'
    }, {
      status: 400
    });
    console.error('Request failed', e instanceof Error ? e.constructor.name : 'unknown');
    return Response.json({
      error: 'Service unavailable. Please retry shortly.'
    }, {
      status: 503
    });
  }
}
export async function session(create = false) {
  const jar = await cookies();
  const key = origin.startsWith('https:') ? '__Host-ctw' : 'ctw';
  let token = jar.get(key)?.value;
  let current = token && z.uuid().safeParse(token).success ? await db.session.findUnique({
    where: {
      sessionToken: digest(token)
    }
  }) : null;
  if (!current || !token) {
    if (!create) throw new Failure('Session missing. Refresh this page.', 401);
    token = randomUUID();
    current = await db.session.create({
      data: {
        sessionToken: digest(token)
      }
    });
    jar.set(key, token, {
      httpOnly: true,
      secure: key.startsWith('__'),
      sameSite: 'lax',
      path: '/',
      maxAge: 31536000
    });
  }
  return {
    ...current,
    token
  };
}
export async function guard(req: Request, name: string, max = 30) {
  if (req.headers.get('origin') !== origin) throw new Failure('Incorrect request origin.', 403);
  const now = Math.floor(Date.now() / 1000);
  const ip = env.TRUST_PROXY === 'true' ? req.headers.get('x-forwarded-for')?.split(',')[0] : 'local';
  const id = digest([name, ip, Math.floor(now / 600)].join('|'));
  const bucket = await db.bucket.upsert({
    where: {
      id
    },
    create: {
      id,
      expires: now + 600
    },
    update: {
      count: {
        increment: 1
      }
    }
  });
  if (bucket.count > max) throw new Failure('Too many attempts. Try again in 10 minutes.', 429);
  if (bucket.count === 1) await db.bucket.deleteMany({
    where: {
      expires: {
        lt: now
      }
    }
  });
}
export async function bytes(req: Request, max = 600000) {
  const reader = req.body?.getReader();
  if (!reader) throw new Failure('Missing body.');
  const parts = [];
  let total = 0;
  while (true) {
    const {
      value,
      done
    } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) {
      await reader.cancel();
      throw new Failure('File too large.', 413);
    }
    parts.push(Buffer.from(value));
  }
  return Buffer.concat(parts);
}
export async function json(req: Request) {
  if (!req.headers.get('content-type')?.startsWith('application/json')) throw new Failure('Expected JSON.');
  return JSON.parse((await bytes(req)).toString());
}
