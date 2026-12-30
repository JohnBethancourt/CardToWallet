import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { sample, schema, formats } from '../lib/model';
import { configured, sign } from '../lib/pass';
test('validates fields and preserves barcode digits', () => {
  assert.equal(schema.parse(sample).card.barcodeData, '04826193');
  for (const barcodeData of ['', 'x'.repeat(33), 'a\nb', '🔑']) assert.throws(() => schema.parse({
    ...sample,
    card: {
      ...sample.card,
      barcodeData
    }
  }));
  for (const background of ['red', '#fff']) assert.throws(() => schema.parse({
    ...sample,
    design: {
      ...sample.design,
      background
    }
  }));
});
test('P12 with key, intermediate DER or PEM, signed pass contents and identity checks', async () => {
  delete process.env.PASSKIT_CERT_BASE64;
  assert.equal(configured(), false);
  const cwd = mkdtempSync(join(tmpdir(), 'ctw-pass-'));
  const run = (cmd: string) => execFileSync('openssl', cmd.split(' '), {
    cwd,
    stdio: 'pipe'
  });
  const base64 = (file: string) => readFileSync(join(cwd, file)).toString('base64');
  try {
    run('req -x509 -newkey rsa:2048 -nodes -subj /CN=TestCA -days 2 -keyout ca.key -out ca.pem');
    run('x509 -in ca.pem -outform DER -out ca.cer');
    run('req -newkey rsa:2048 -nodes -subj /CN=Pass/UID=pass.test/OU=TESTTEAM -keyout leaf.key -out leaf.csr');
    run('x509 -req -in leaf.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 1 -out leaf.pem');
    run('pkcs12 -export -inkey leaf.key -in leaf.pem -certfile ca.pem -out test.p12 -passout pass:example');
    Object.assign(process.env, {
      PASSKIT_CERT_BASE64: base64('test.p12'),
      PASSKIT_CERT_PASSWORD: 'example',
      PASSKIT_WWDR_BASE64: base64('ca.cer'),
      PASSKIT_TEAM_ID: 'TESTTEAM',
      PASSKIT_PASS_TYPE_ID: 'pass.test'
    });
    assert.ok(configured());
    const png = await sharp({
      create: {
        width: 60,
        height: 60,
        channels: 3,
        background: 'red'
      }
    }).png().toBuffer();
    const logo = 'data:image/png;base64,' + png.toString('base64');
    for (const barcodeType of formats) {
      const style = barcodeType === 'Code128' ? 'generic' : 'storeCard';
      const draft = schema.parse({
        card: {
          ...sample.card,
          barcodeType
        },
        design: {
          ...sample.design,
          style,
          logo,
          labels: {
            ...sample.design.labels,
            memberName: 'Holder'
          }
        }
      });
      const archive = await sign(draft, 'serial');
      writeFileSync(join(cwd, 'test.zip'), archive);
      execFileSync('unzip', ['-oq', 'test.zip'], {
        cwd
      });
      const read = (name: string) => readFileSync(join(cwd, name));
      const pass = JSON.parse(read('pass.json').toString());
      assert.equal(pass[style].primaryFields[0].label, 'Holder');
      assert.equal(pass[style].secondaryFields[0].value, sample.card.memberId);
      assert.equal(pass.backgroundColor, 'rgb(8, 86, 216)');
      assert.equal(pass.serialNumber, 'serial');
      assert.equal(pass.barcodes[0].format, 'PKBarcodeFormat' + barcodeType);
      assert.equal(pass.barcodes[0].message, '04826193');
      const manifest = JSON.parse(read('manifest.json').toString());
      for (const name of ['pass.json', 'logo@2x.png', 'icon@3x.png']) assert.ok(manifest[name]);
      for (const name of Object.keys(manifest)) assert.equal(manifest[name], createHash('sha1').update(read(name)).digest('hex'));
      run('smime -verify -binary -inform DER -in signature -content manifest.json -noverify');
      process.env.PASSKIT_WWDR_BASE64 = base64('ca.pem');
    }
    process.env.PASSKIT_TEAM_ID = 'WRONG';
    await assert.rejects(sign(sample, 'x'), /identity/);
    process.env.PASSKIT_CERT_PASSWORD = 'incorrect';
    await assert.rejects(sign(sample, 'x'));
  } finally {
    rmSync(cwd, {
      recursive: true
    });
  }
});
