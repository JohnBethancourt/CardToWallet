import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { createClient } from '@libsql/client';
import sharp from 'sharp';
import { sample } from '../lib/model';
async function smoke() {
  const dir = mkdtempSync(join(tmpdir(), 'ctw-smoke-'));
  const port = '43179';
  const origin = 'http://127.0.0.1:' + port;
  const url = 'file:' + join(dir, 'smoke.db');
  const env = {
    ...process.env,
    VERCEL: "0",
    APP_URL: origin,
    DATABASE_URL: url,
    TURSO_DATABASE_URL: '',
    TURSO_AUTH_TOKEN: '',
    PASSKIT_CERT_BASE64: '',
    OPENAI_API_KEY: '',
    STRIPE_SECRET_KEY: 'sk_test_fake',
    STRIPE_WEBHOOK_SECRET: 'whsec_test',
    NEXT_TELEMETRY_DISABLED: '1'
  };
  execFileSync('node_modules/.bin/prisma', ['migrate', 'deploy'], {
    env,
    stdio: 'pipe'
  });
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', port], {
    env,
    stdio: ['ignore', 'pipe', 'inherit']
  });
  const stopped = once(server, 'exit');
  try {
    let ready = false;
    server.stdout.on('data', b => {
      if (b.toString().includes('Ready in')) ready = true;
    });
    for (let i = 0; i < 150 && !ready && server.exitCode === null; i++) await wait(100);
    assert.ok(ready, 'Production server failed to start');
    for (const path of ['/', '/app', '/business']) assert.equal((await fetch(origin + path)).status, 200);
    let cookie = '';
    async function post(route: string, status: number, data: unknown = {}, source = origin) {
      const body = data instanceof FormData ? data : JSON.stringify(data);
      const headers: Record<string, string> = {
        origin: source,
        cookie
      };
      if (typeof body === 'string') headers['Content-Type'] = 'application/json';
      const res = await fetch(origin + '/api/' + route, {
        method: 'POST',
        body,
        headers
      });
      const result = await res.json();
      assert.equal(res.status, status, route + ': ' + JSON.stringify(result).slice(0, 100));
      cookie = res.headers.get('set-cookie')?.split(';')[0] || cookie;
      return result;
    }
    await post('session', 403, {}, 'https://other.invalid');
    await post('generate', 401);
    assert.deepEqual(await post('session', 200), {
      credits: 0,
      mock: true,
      vision: false
    });
    const payload = {
      ...sample,
      requestId: crypto.randomUUID(),
      plan: 'single'
    };
    await post('create-checkout', 503, payload);
    await post('generate', 400, {
      ...payload,
      card: {}
    });
    assert.equal((await post('generate', 200, payload)).mock, true);
    assert.equal((await post('session', 200)).credits, 0);
    const form = new FormData();
    form.set('image', new Blob([new Uint8Array(await sharp({
      create: {
        width: 4,
        height: 4,
        channels: 3,
        background: 'white'
      }
    }).png().toBuffer())], {
      type: 'image/png'
    }), 'test.png');
    await post('extract', 503, form);
    await post('webhooks/stripe', 400);
    assert.equal((await fetch(origin + '/api/checkout-success?session_id=cs_unknown', {
      headers: {
        cookie
      }
    })).status, 403);
    await post('business', 400, {
      email: 'bad'
    });
    for (const email of ['TEST@example.com', 'test@example.com']) await post('business', 200, {
      email
    });
    const sql = createClient({
      url
    });
    assert.equal((await sql.execute('SELECT email FROM Signup')).rows.length, 1);
    assert.equal((await sql.execute('SELECT id FROM Redemption')).rows.length, 0);
    sql.close();
    if (process.env.MOBILE_TEST === "1") await (await import("./mobile")).mobile(origin);
    console.log('Production smoke passed on ' + origin);
  } finally {
    server.kill('SIGTERM');
    await stopped;
    rmSync(dir, {
      recursive: true
    });
  }
}
smoke().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
