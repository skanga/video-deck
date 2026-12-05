import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../helpers/browser.mjs';
import { openComp, shoot } from '../../scripts/lib.mjs';

const components = `
function Good(){return <div>good frame</div>}
function Later(){if(useCurrentFrame()===1)throw new Error('scene failed');return <Good/>}
function Initial(){throw new Error('initial failure')}
const comps=[['Good',Good],['Later',Later],['Initial',Initial]];`;

test('capture rejects scene errors and preserves healthy captures', { timeout: 20000 }, async t => {
  const {browser,url}=await fixture(t,components);
  const {page}=await openComp(browser,url,'Later');
  assert.ok((await shoot(page,0)).length > 0);
  await assert.rejects(shoot(page,1), /Later.*frame 1.*scene failed/s);
  await assert.rejects(shoot(page,2), /scene failed/);
});

test('initial scene errors reject composition loading promptly', { timeout: 15000 }, async t => {
  const {browser,url}=await fixture(t,components);
  await assert.rejects(openComp(browser,url,'Initial'), /initial failure/);
  assert.equal(browser.contexts().length, 0);
});

for (const src of ['/missing.png', '/corrupt.png']) {
  test(`capture rejects failed image ${src} introduced on a later frame`, {timeout:15000}, async t => {
    const {browser,url}=await fixture(t,`function ImageScene(){return useCurrentFrame() ? <img src="${src}"/> : <div>ready</div>} const comps=[['Image',ImageScene]];`);
    const {page}=await openComp(browser,url,'Image');
    await page.route('**/corrupt.png', route => route.fulfill({contentType:'image/png',body:'invalid bytes'}));
    await shoot(page,0);
    await assert.rejects(shoot(page,1), new RegExp(src.replace('.', '\\.')));
  });
}

for (const [kind, jsx] of [
  ['CSS background', `<div style={{width:10,height:10,backgroundImage:'url("/missing-bg.png")'}}/>`],
  ['SVG', `<svg width="10" height="10"><image href="/missing-bg.png" width="10" height="10"/></svg>`],
]) {
  test(`capture rejects a failed ${kind} image`, {timeout:15000}, async t => {
    const {browser,url}=await fixture(t,`function ImageScene(){return useCurrentFrame() ? ${jsx} : <div>ready</div>} const comps=[['Image',ImageScene]];`);
    const {page}=await openComp(browser,url,'Image');
    await shoot(page,0);
    await assert.rejects(shoot(page,1), /missing-bg\.png/);
  });
}

test('capture waits for a valid delayed image', {timeout:15000}, async t => {
  const {browser,url}=await fixture(t,`function ImageScene(){return useCurrentFrame() ? <img src="/valid.svg"/> : <div/>} const comps=[['Image',ImageScene]];`);
  const {page}=await openComp(browser,url,'Image');
  await page.route('**/valid.svg', async route => {
    await new Promise(resolve=>setTimeout(resolve,100));
    await route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="red"/></svg>'});
  });
  await shoot(page,1);
  assert.equal(await page.locator('img').evaluate(i=>i.naturalWidth),10);
});
