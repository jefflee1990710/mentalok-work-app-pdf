import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument,PDFName,PDFArray,PDFDict} from 'pdf-lib';
import {execute} from '../src/live.ts';
import {readFileSync} from 'node:fs';

const rect=[10,50,70,70];
test('selection, revision and page must still match at commit; no direct agent write',async()=>{
  const view={id:'doc',page:1,pages:2,revision:0,marks:[],selection:()=>({key:'one',page:1,text:'hello',rects:[rect]}),changed(){},review(){this.pending=true;}};
  const call=(op,args={})=>execute(()=>view,op,{id:'doc',...args});
  const selected=await call('pdf_selection');
  assert.equal(selected.selection,'one');
  const args={selection:'one',revision:0,page:1,note:'筆記'};
  await assert.rejects(call('pdf_highlight',{...args,selection:'other'}),/selection/);
  await assert.rejects(call('pdf_highlight',{...args,page:2}),/selection/);
  assert.equal((await call('pdf_highlight',args)).revision,1);
  await assert.rejects(call('pdf_highlight',args),/revision/);
  assert.equal(view.marks.length,1);
  assert.equal((await call('pdf_marks')).items[0].note,'筆記');
  await assert.rejects(call('pdf_save_copy',{revision:0}),/revision/);
  assert.equal((await call('pdf_save_copy',{revision:1})).status,'awaiting user');
  assert.equal(view.pending,true);
});
test('output contains standard PDF highlight with Unicode note, no changes to source',async()=>{
  const {annotate}=await import('../src/export.ts');
  const pdf=await PDFDocument.create();pdf.addPage();const source=await pdf.save();
  const copy=await annotate(source,[{page:1,rects:[rect],note:'筆記'}]);
  const doc=await PDFDocument.load(copy);
  const mark=doc.getPage(0).node.lookup(PDFName.of('Annots'),PDFArray).lookup(0,PDFDict);
  assert.equal(mark.get(PDFName.of('Subtype')).toString(),'/Highlight');
  assert.equal(mark.get(PDFName.of('Contents')).decodeText(),'筆記');
  assert.equal(mark.get(PDFName.of('QuadPoints')).size(),8);
  assert.equal((await PDFDocument.load(source)).getPage(0).node.Annots(),undefined);
});
test('all 12 locales include every UI label',()=>{
  const labels=JSON.parse(readFileSync('src/labels.json','utf8'));
  assert.equal(Object.keys(labels).length,12);
  for(const row of Object.values(labels)) {
    assert.equal(row.length,labels.en.length);assert.ok(row.every(x=>x.trim()));
  }
});
