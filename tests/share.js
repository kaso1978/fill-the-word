'use strict';
// Home's share icon: opens a sheet offering a QR code of the app's URL, a
// copy-link button and (where the browser has navigator.share) the native
// share sheet. Checks the QR renders, copy puts the URL on the clipboard,
// taps inside the sheet don't dismiss it, and Escape / the backdrop do.
const H = require('./lib/harness');

module.exports = { name: 'share the app', run };

async function run(browser, url) {
  const notes = [];
  const { page, ctx, errors, screen } = await H.open(browser, { url });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const sheet = () => screen.locator('[role="dialog"][aria-label="Share Fill the Word"]');

  await screen.locator('button[aria-label="Share the app"]').click();
  await H.sleep(300);
  const opened = (await sheet().count()) === 1;
  const shownUrl = opened ? await sheet().locator('span').nth(1).innerText() : '';

  await sheet().locator('button', { hasText: 'Show QR code' }).click();
  await H.sleep(300);
  const qr = screen.locator('[data-qr="app"]');
  // The QR is an SVG data URL on the element's background.
  const qrInfo = (await qr.count()) === 1 ? await qr.evaluate((el) => {
    const bg = getComputedStyle(el).backgroundImage;
    const svg = decodeURIComponent((bg.match(/data:image\/svg\+xml,([^"]+)/) || [])[1] || '');
    return { vb: (svg.match(/viewBox="([^"]+)"/) || [])[1], cells: (svg.match(/M/g) || []).length };
  }) : null;
  // A version-3+ code (29x29 or larger, +8 quiet zone) with a plausible number of dark cells.
  const qrOk = !!qrInfo && /^0 0 (\d+) \1$/.test(qrInfo.vb || '') && +qrInfo.vb.split(' ')[2] >= 37 && qrInfo.cells > 200;
  const stillOpenAfterQrTap = (await sheet().count()) === 1;

  await sheet().locator('button', { hasText: 'Copy link' }).click();
  await H.sleep(300);
  const copiedLabel = (await sheet().locator('button', { hasText: 'Link copied!' }).count()) === 1;
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  const clipOk = clip === shownUrl && /^https?:\/\//.test(clip);

  await page.keyboard.press('Escape');
  await H.sleep(300);
  const escCloses = (await sheet().count()) === 0;

  // Reopen: QR is collapsed again, and the backdrop closes it.
  await screen.locator('button[aria-label="Share the app"]').click();
  await H.sleep(300);
  const qrResets = (await screen.locator('[data-qr="app"]').count()) === 0;
  const box = await screen.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + 30);
  await H.sleep(300);
  const backdropCloses = (await sheet().count()) === 0;
  await ctx.close();

  notes.push(`opened ${opened} (url ${shownUrl}); qr ${JSON.stringify(qrInfo)}; copy label ${copiedLabel}, clipboard match ${clipOk}; esc ${escCloses}, qr resets ${qrResets}, backdrop ${backdropCloses}`);
  return {
    pass: opened && qrOk && stillOpenAfterQrTap && copiedLabel && clipOk && escCloses && qrResets && backdropCloses && errors.length === 0,
    detail: notes.join('; '),
    errors,
  };
}
