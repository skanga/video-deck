import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Exercise the actual helper without loading the browser/build dependencies.
const source = fs.readFileSync(new URL('../../scripts/lib.mjs', import.meta.url), 'utf8');
const declaration = source.match(/export async function contactSheet\([\s\S]*?\n\}/)[0];

async function render(caption) {
  let html, screenshot, closed = false;
  const contactSheet = vm.runInNewContext(`(${declaration.replace('export ', '')})`, {
    fs: {readFileSync: () => Buffer.from('png')},
  });
  const browser = {newPage: async () => ({
    setContent: async value => { html = value; },
    screenshot: async options => { screenshot = options.path; },
    close: async () => { closed = true; },
  })};
  assert.equal(await contactSheet(browser, [['frame.png', caption]], 'sheet.png'), 'sheet.png');
  assert.equal(screenshot, 'sheet.png');
  assert.equal(closed, true);
  assert.ok(html.includes('src="data:image/png;base64,cG5n"'));
  return html;
}

test('contact sheet escapes all five HTML special characters', async () => {
  const html = await render(`A & B < C > D "quoted" 'single'`);
  assert.ok(html.includes('<figcaption>A &amp; B &lt; C &gt; D &quot;quoted&quot; &#39;single&#39;</figcaption>'));
});

test('caption markup cannot create elements or close the caption', async () => {
  const html = await render('</figcaption><script>alert(1)</script><img src=x onerror="alert(2)">');
  assert.ok(html.includes('&lt;/figcaption&gt;&lt;script&gt;alert(1)&lt;/script&gt;&lt;img src=x onerror=&quot;alert(2)&quot;&gt;'));
  assert.equal((html.match(/<img /g) ?? []).length, 1);
  assert.equal((html.match(/<\/figcaption>/g) ?? []).length, 1);
  assert.ok(!html.includes('<script>'));
});

test('entity-looking text remains literal rather than being decoded', async () => {
  const html = await render('&lt;b&gt; &#39; &amp;');
  assert.ok(html.includes('<figcaption>&amp;lt;b&amp;gt; &amp;#39; &amp;amp;</figcaption>'));
});

test('ordinary captions and string coercion retain their behavior', async () => {
  for (const caption of ['frame 30 · 1.00s', '', 42]) {
    assert.ok((await render(caption)).includes(`<figcaption>${caption}</figcaption>`));
  }
});
