import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client';
const dir = mkdtempSync(join(tmpdir(), 'ctw-'));
process.env.DATABASE_URL = 'file:' + join(dir, 'test.db');
delete process.env.VERCEL;
delete process.env.TURSO_DATABASE_URL;
delete process.env.TURSO_AUTH_TOKEN;
const owner = 'browser';
const checkout = {
  id: 'cs_test',
  status: 'complete',
  mode: 'payment',
  payment_status: 'paid',
  currency: 'usd',
  amount_total: 599,
  metadata: {
    order: 'order'
  }
} as const;
after(async () => {
  const {
    db
  } = await import('../lib/server');
  await db.$disconnect();
  rmSync(dir, {
    recursive: true
  });
});
test('checkout and redemption ledger', async t => {
  const sql = createClient({
    url: process.env.DATABASE_URL!
  });
  for (const migration of readdirSync('prisma/migrations').filter(x => /^\d/.test(x)).sort()) {
    await sql.executeMultiple(readFileSync('prisma/migrations/' + migration + '/migration.sql', 'utf8'));
  }
  sql.close();
  const {
    db
  } = await import('../lib/server');
  const {
    fulfill,
    redeem,
    seal,
    unseal,
    stripe
  } = await import('../lib/payment');
  const balance = async () => (await db.session.findUniqueOrThrow({
    where: {
      sessionToken: owner
    }
  })).credits;
  await db.session.create({
    data: {
      sessionToken: owner
    }
  });
  await db.purchase.create({
    data: {
      id: 'order',
      draft: 'hash',
      owner,
      checkout: checkout.id,
      plan: 'five_pack'
    }
  });
  await t.test('rejects incorrect identity, pending payments, wrong amount and currency', async () => {
    await assert.rejects(fulfill(checkout, 'other'), {
      status: 403
    });
    for (const patch of [{
      id: 'unknown'
    }, {
      metadata: {
        order: 'other'
      }
    }, {
      status: 'open'
    }, {
      mode: 'subscription'
    }, {
      payment_status: 'unpaid'
    }, {
      amount_total: 199
    }, {
      currency: 'eur'
    }]) {
      await assert.rejects(fulfill({
        ...checkout,
        ...patch
      } as Parameters<typeof fulfill>[0]));
    }
    await assert.rejects(redeem(owner, 'first', 'a'), {
      status: 402
    });
    assert.equal(await db.redemption.count(), 0);
    assert.equal(await balance(), 0);
  });
  await t.test('signed webhook and browser return share a single grant', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
    const secret = process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
    const {
      POST
    } = await import('../app/api/webhooks/stripe/route');
    const payload = JSON.stringify({
      type: 'checkout.session.completed',
      data: {
        object: checkout
      }
    });
    const signature = stripe().webhooks.generateTestHeaderString({
      payload,
      secret
    });
    const webhook = (body: string) => POST(new Request('http://localhost', {
      method: 'POST',
      body,
      headers: {
        'stripe-signature': signature
      }
    }));
    assert.equal((await webhook(payload + ' ')).status, 400);
    assert.equal(await balance(), 0);
    assert.equal((await webhook(payload)).status, 200);
    await fulfill(checkout, owner);
    assert.equal((await webhook(payload)).status, 200);
    assert.equal(await balance(), 5);
  });
  await t.test('retry is free only for original owner and draft', async () => {
    await redeem(owner, 'first', 'a');
    await redeem(owner, 'first', 'a');
    await assert.rejects(redeem(owner, 'first', 'b'), {
      status: 409
    });
    await assert.rejects(redeem('other', 'first', 'a'), {
      status: 409
    });
    assert.equal(await balance(), 4);
    for (let i = 0; i < 4; i++) await redeem(owner, String(i), 'a');
    await assert.rejects(redeem(owner, 'extra', 'a'), {
      status: 402
    });
    await redeem(owner, 'first', 'a');
    assert.equal(await balance(), 0);
  });
  await t.test('only one request can claim the last credit', async () => {
    await db.session.update({
      where: {
        sessionToken: owner
      },
      data: {
        credits: 1
      }
    });
    const results = await Promise.allSettled([redeem(owner, 'race1', 'a'), redeem(owner, 'race2', 'a')]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(await balance(), 0);
    assert.equal(await db.redemption.count({
      where: {
        id: {
          startsWith: 'race'
        }
      }
    }), 1);
  });
  await t.test('unlimited remains unlimited', async () => {
    await db.purchase.create({
      data: {
        id: 'all',
        draft: 'hash',
        owner,
        checkout: 'cs_all',
        plan: 'unlimited'
      }
    });
    await fulfill({
      ...checkout,
      id: 'cs_all',
      amount_total: 1499,
      metadata: {
        order: 'all'
      }
    });
    await redeem(owner, 'extra', 'a');
    assert.equal(await balance(), 999999);
  });
  await t.test('cached passes require the browser secret', () => {
    const data = Buffer.from('private');
    const cache = seal(data, 'secret');
    assert.deepEqual(unseal(cache, 'secret'), data);
    assert.throws(() => unseal(cache, 'other'));
  });
});
