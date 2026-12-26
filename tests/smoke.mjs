import { chromium } from 'playwright-core';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const server=await preview({preview:{host:'127.0.0.1',port:4239,headers:{'Content-Security-Policy':"default-src 'self'; worker-src 'none'; connect-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self' blob: data:"}}});
const browser=await chromium.launch({channel:'chrome'});
try {
  const page=await browser.newPage({locale:'zh-TW'}); page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  await page.addInitScript(()=>{window.Worker=class {constructor(){console.error('worker forbidden');throw Error('worker forbidden')}};});
  const url=server.resolvedUrls.local[0];
  await page.goto(url);
  const producer=await browser.newPage();
  await producer.setContent('<p style="page-break-after:always">Hello WorkPDF</p><p>Second page</p>');
  const {PDFDocument,PDFName,PDFString}=await import('pdf-lib');
  const fixture=await PDFDocument.load(await producer.pdf());
  const outline=fixture.context.obj({Type:'Outlines',Count:1});
  const root=fixture.context.register(outline);
  const item=fixture.context.register(fixture.context.obj({Title:PDFString.of('Chapter 2'),Parent:root,Dest:[fixture.getPage(1).ref,'Fit']}));
  outline.set(PDFName.of('First'),item);outline.set(PDFName.of('Last'),item);
  fixture.catalog.set(PDFName.of('Outlines'),root);
  const buffer=Buffer.from(await fixture.save());
  await page.locator('input[type=file]').setInputFiles({name:'sample.pdf',mimeType:'application/pdf',buffer});
  await page.locator('canvas[data-ready]').waitFor();
  await page.getByRole('button',{name:'下一頁'}).click();
  await page.locator('canvas[data-ready="2"]').waitFor();
  const run=vm.runInNewContext(readFileSync('dist/automation.js','utf8')+';run');
  let state=null;
  function call(operation,input,runId) {const r=run({operation,input,state,runId});state=r.state;return r.output;}
  let saved=null,picks=0;
  await page.exposeFunction('dispatch',(method,args)=>{
    if(method==='system.setUnsaved'||method==='files.close'||method==='files.commitWrite')return true;
    if(method==='files.pickSave'){picks++;return {handle:'copy',name:'host-copy.pdf'};}
    if(method==='files.beginWrite')return 'copy-session';
    if(method==='files.writeChunk'){saved=Buffer.from(args.data,'base64');return true;}
    if(method==='files.readChunk') return {data:buffer.toString('base64'),done:true};
    if(method==='workflow.state') return state;
    if(method==='workflow.run') return call(args.operation,args.input);
    throw Error(method);
  });
  const install=()=>{window.mentalokWeb={getInfo:()=>({}),onOpen:fn=>{window.openPDF=fn;return ()=>{}},onLifecycle:fn=>{window.lifecycle=fn;return ()=>{}},invoke:window.dispatch};};
  await page.addInitScript(install);
  await page.reload();
  await page.evaluate(()=>window.openPDF({handle:'one',name:'host.pdf'}));
  async function until(predicate) {
    for(let n=0;n<80&&!predicate();n++) await new Promise(resolve=>setTimeout(resolve,50));
    assert.ok(predicate());
  }
  async function request(op,args) {
    const ticket=crypto.randomUUID(); const output=call(op,args?JSON.stringify(args):'',ticket);
    if (typeof output==='string') return JSON.parse(output);
    assert.equal(output.awaitEditor,ticket);
    await until(()=>state.response?.id===ticket);
    return JSON.parse(state.response.output);
  }
  await until(()=>state?.views?.length===1);
  const {token,pages}=await request('pdf_state'); assert.equal(pages,2);
  const second=await browser.newPage();let denied=0,reads=0;
  await second.exposeFunction('dispatch',(method)=>{
    if(method==='files.readChunk') return {data:buffer.toString('base64'),done:true};
    if(method==='workflow.run') {denied++;return {readonly:true};}
    if(method==='workflow.state') {reads++;return state;}
  });
  await second.addInitScript(install);await second.goto(url);
  await second.evaluate(()=>window.openPDF({handle:'two',name:'other.pdf'}));
  await until(()=>denied>0);
  assert.match((await request('pdf_text',{token,page:1})).text,/Hello WorkPDF/);
  assert.equal((await request('pdf_search',{token,page:1,query:'Second'})).matches[0].page,2);
  await page.getByRole('button',{name:'縮圖'}).click();
  await page.locator('.thumb canvas').first().waitFor();
  assert.equal(await page.locator('.thumb').count(),2);
  await page.getByRole('button',{name:'大綱'}).click();
  assert.deepEqual((await request('pdf_outline',{token})).items,[{title:'Chapter 2',page:2,depth:0}]);
  await page.getByRole('button',{name:/Chapter 2/}).waitFor();
  await page.locator('.textLayer span').first().evaluate(el=>window.getSelection().selectAllChildren(el));
  const selection=await request('pdf_selection',{token});assert.match(selection.text,/Hello/);
  const edit={token,page:1,selection:selection.selection,revision:0,note:'筆記'};
  assert.equal((await request('pdf_highlight',edit)).revision,1);
  await page.locator('article mark').first().waitFor();
  assert.equal((await request('pdf_highlight',edit)).error,'stale revision');
  assert.equal((await request('pdf_marks',{token})).items[0].note,'筆記');
  assert.equal((await request('pdf_save_copy',{token,revision:1})).status,'awaiting user');
  assert.equal(picks,0);
  await page.getByRole('button',{name:'另存副本'}).click();
  await until(()=>!!saved);
  assert.equal((await PDFDocument.load(saved)).getPage(0).node.Annots().size(),1);
  await request('pdf_jump',{token,page:2}); await page.locator('canvas[data-ready="2"]').waitFor();
  await second.locator('canvas[data-ready="1"]').waitFor();assert.equal(reads,0);
  await page.evaluate(()=>window.lifecycle('hidden'));await until(()=>state.views.length===0);
  await page.evaluate(()=>window.lifecycle('visible'));await until(()=>state.views.length===1);
  await page.evaluate(()=>window.openPDF({handle:'new',name:'host.pdf'}));
  await until(()=>state.views.length===1&&state.views[0].token!==token);
  assert.equal((await request('pdf_jump',{token,page:2})).error,'stale');
  assert.equal((await request('pdf_state')).page,1);
  assert.deepEqual(errors,[]); console.log('CSP, standalone, SDK open and tool round trips passed');
} finally {await browser.close();server.httpServer.close();}
