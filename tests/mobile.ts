import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
export async function mobile(origin: string) {
  const browser = await chromium.launch({
    channel: 'chrome'
  });
  try {
    const page = await browser.newPage({
      viewport: {
        width: 375,
        height: 812
      },
      isMobile: true,
      hasTouch: true
    });
    page.setDefaultTimeout(5000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
    await page.goto(origin);
    await page.getByText('Create my pass').first().click();
    const button = (name: string) => page.getByRole('button', {
      name
    }).first().click();
    assert.equal(await page.locator('[capture]').getAttribute('capture'), 'environment');
    await page.getByLabel('Upload an image').setInputFiles({
      name: 'card.png',
      mimeType: 'image/png',
      buffer: await sharp({
        create: {
          width: 200,
          height: 120,
          channels: 3,
          background: 'black'
        }
      }).png().toBuffer()
    });
    await page.getByRole('img', {
      name: 'Your card photo'
    }).waitFor();
    await page.getByLabel('Organization').fill('Test Club');
    await page.getByLabel('Member name').fill('Test Member');
    await page.getByLabel('Barcode data').fill('00012345');
    await button('Continue');
    await button('Store Card');
    await page.getByLabel('Member name label').fill('Holder');
    await page.getByLabel('Logo').setInputFiles({
      name: 'logo.png',
      mimeType: 'image/png',
      buffer: await sharp({
        create: {
          width: 20,
          height: 20,
          channels: 3,
          background: 'red'
        }
      }).png().toBuffer()
    });
    await page.getByText('Remove logo').waitFor();
    assert.equal(await page.locator('.storeCard .member label').innerText().then(s => s.toLowerCase()), 'holder');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await button('Continue');
    await button('Continue');
    await button('Prepare free JSON');
    const pending = page.waitForEvent('download');
    await page.getByText('Download JSON').click();
    const data = JSON.parse(readFileSync(await (await pending).path(), 'utf8'));
    assert.equal(data.card.barcodeData, '00012345');
    assert.equal(data.design.style, 'storeCard');
    assert.ok(data.design.logo.startsWith('data:image/png'));
    assert.deepEqual(errors, []);
    console.log('Mobile viewport flow passed');
  } finally {
    await browser.close();
  }
}
