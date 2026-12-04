import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {build} from 'esbuild';
import {ROOT, launch, serve} from '../../scripts/lib.mjs';

let browser, server, url, dir;
before(async () => {
  await fs.mkdir(path.join(ROOT, 'out/tests'), {recursive:true});
  dir = await fs.mkdtemp(path.join(ROOT, 'out/tests/ui-edges-'));
  await build({stdin:{contents:`
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {flushSync} from 'react-dom';
    import {Cursor, Bars} from './src/kit/ui';
    import {ChatWindow} from './src/kit/screens';
    const root=createRoot(document.getElementById('root'));
    window.renderCase=(kind,props)=>flushSync(()=>root.render(
      kind==='cursor' ? <div style={{position:'relative',width:800,height:300}}>
        {props.target!==false && <button data-target="button" style={{position:'absolute',left:200,top:100,width:100,height:40}}>Target</button>}
        <Cursor x={10} y={20} to={props.to}/>
      </div> : kind==='bars' ? <Bars {...props}/> :
      <ChatWindow r={{x:0,y:0,w:800,h:500}} channel="test" messages={props.messages} enter={props.enter} follow/>
    ));
  `,loader:'tsx',resolveDir:ROOT},bundle:true,format:'esm',outfile:path.join(dir,'main.js'),logLevel:'error'});
  await fs.writeFile(path.join(dir,'index.html'), '<div id="root"></div><script type="module" src="/main.js"></script>');
  ({server,url}=await serve(dir));
  browser=await launch();
});
after(async () => {
  await browser?.close();
  if(server) await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
  if(dir) await fs.rm(dir,{recursive:true,force:true});
});
async function pageFor(t) {
  const page=await browser.newPage();
  t.after(()=>page.close());
  await page.goto(url);
  await page.waitForFunction(()=>window.renderCase);
  return page;
}

for(const props of [{}, {to:'missing'}, {to:'button',target:false}]) {
  test(`cursor clears stale aim: ${JSON.stringify(props)}`,async t=>{
    const page=await pageFor(t);
    await page.evaluate(()=>window.renderCase('cursor',{to:'button'}));
    assert.notEqual(await page.locator('svg').evaluate(el=>el.style.left),'10px');
    await page.evaluate(props=>window.renderCase('cursor',props),props);
    assert.deepEqual(await page.locator('svg').evaluate(el=>[el.style.left,el.style.top]),['10px','20px']);
    if (!props.to) await page.screenshot({path:path.join(ROOT,'out/tests/cursor-reset.png')});
  });
}

for(const [name,data,width,expected] of [
  ['empty',[],600,[]], ['zero',[0,0],600,['0px','0px']],
  ['narrow',[1,2],300,['0px','0px']], ['normal',[1,2],600,['110px','220px']],
  ['fractional',[0.1,0.2],600,['110px','220px']],
]) {
  test(`bars have valid widths: ${name}`,async t=>{
    const page=await pageFor(t);
    await page.evaluate(({data,width})=>window.renderCase('bars',{data:data.map((value,i)=>({label:'row '+i,value})),width,t:1}),{data,width});
    const widths=await page.locator('#root > div > div > div:nth-child(2)').evaluateAll(elements=>elements.map(el=>el.style.width));
    assert.deepEqual(widths,expected);
    if (name==='normal') await page.screenshot({path:path.join(ROOT,'out/tests/bars-normal.png')});
  });
}

test('chat remeasures rows removed and reintroduced while following',async t=>{
  const page=await pageFor(t);
  // Track state updates directly through layout: a reintroduced hidden row must
  // first be unconstrained so its intrinsic height can be measured again.
  const result=await page.evaluate(async()=>{
    const messages=[{who:'A',text:'First'},{who:'B',text:'Second'}];
    window.renderCase('chat',{messages});
    window.renderCase('chat',{messages:messages.slice(0,1)});
    // Count layout measurements when growing back to the original length. If the
    // shorter heights array was stored, even identical heights require an update.
    const descriptor=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'offsetHeight');
    let reads=0;
    Object.defineProperty(HTMLElement.prototype,'offsetHeight',{configurable:true,get(){reads++;return descriptor.get.call(this);}});
    try { window.renderCase('chat',{messages}); } finally {Object.defineProperty(HTMLElement.prototype,'offsetHeight',descriptor);}
    return reads;
  });
  assert.ok(result>=4, `expected measurement and settling render, got ${result} reads`);
  await page.screenshot({path:path.join(ROOT,'out/tests/chat-resized.png')});
});
