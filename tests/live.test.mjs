import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {execute} from '../src/live.ts';

function setup() {
  const calls = [];
  const view = {id:'a', name:'sample.pdf', page:1, pages:12,
    text: async page => { calls.push(page); return 'x'.repeat(2000) + 'Hello'; },
    jump: page => { view.page = page; }};
  return {view,calls,call:(op,args)=>execute(()=>view,op,{id:'a',...args})};
}
test('bounded text and literal case-insensitive search read only requested pages', async()=>{
  const {call,calls}=setup();
  assert.equal((await call('pdf_text',{page:1})).text.length,1000);
  assert.deepEqual(await call('pdf_text',{page:1,offset:2000}),{id:'a',page:1,text:'Hello',next:null});
  const result=await call('pdf_search',{page:2,query:'hello'});
  assert.equal(result.matches[0].page,2);
  assert.equal(result.next,7);
  assert.deepEqual(calls,[1,1,2,3,4,5,6]);
});
test('jump updates live state and rejects stale or invalid targets',async()=>{
  const {call}=setup();
  await call('pdf_jump',{page:4});
  assert.equal((await call('pdf_state')).page,4);
  await assert.rejects(call('pdf_jump',{page:9,id:'b'}),/stale/);
  await assert.rejects(call('pdf_jump',{page:0}),/page/);
});
test('document replaced during extraction never returns previous text',async()=>{
  const {view}=setup(); let active=view;
  const result=execute(()=>active,'pdf_text',{id:'a',page:1}); active=null;
  await assert.rejects(result,/stale/);
});
function worker() {
  let now=1000,state=null;
  const run=vm.runInNewContext(readFileSync('public/automation.js','utf8')+';run',{Date:{now:()=>now}});
  function call(operation,input,runId='req') {
    const reply=run({operation,input,state,runId});
    state=JSON.parse(JSON.stringify(reply.state));
    return typeof reply.output==='string'?JSON.parse(reply.output):reply.output;
  }
  return {call,state:()=>state,tick:ms=>{now+=ms;}};
}
test('one active owner only: different view cannot take over, leave, or claim work',()=>{
  const {call,state}=worker();
  assert.equal(call('register',{token:'a'}).owner,true);
  assert.equal(call('register',{token:'b'}).owner,false);
  call('leave',{token:'b'});
  assert.equal(state().views[0].token,'a');
  assert.equal(call('pdf_state','').awaitEditor,'req');
  assert.equal(call('claim',{token:'b',id:'req'}).claimed,false);
  assert.equal(call('claim',{token:'a',id:'req'}).claimed,true);
  assert.equal(call('claim',{token:'a',id:'req'}).claimed,false);
  call('leave',{token:'a'});
  assert.equal(call('register',{token:'b'}).owner,true);
  call('answer',{token:'a',id:'req',result:{page:9}});
  assert.equal(state().response,undefined);
  assert.equal(call('pdf_jump','{"token":"a","page":3}').error,'stale');
});
test('busy and duplicate calls cannot replace work; result requires the same token',()=>{
  const {call,state,tick}=worker();
  call('register',{token:'a'});
  assert.equal(call('pdf_state','{}').error,'stale');
  call('pdf_state','');
  assert.equal(call('pdf_state','','other').error,'busy');
  call('claim',{token:'a',id:'req'});
  call('answer',{token:'a',id:'req',result:{page:2}});
  assert.equal(JSON.parse(state().response.output).token,'a');
  assert.equal(call('pdf_result','{"token":"b","ticket":"req"}').error,'stale');
  assert.equal(call('pdf_result','{"token":"a","ticket":"req"}').page,2);
  assert.equal(call('pdf_state','').page,2);
  assert.equal(state().request,undefined);
  tick(60000);
  assert.equal(call('pdf_state','').error,'stale');
  assert.equal(call('register',{token:'b'}).owner,true);
  assert.equal(state().response,undefined);
});
test('renewing a view does not renew outstanding tool deadlines',()=>{
  const {call,tick,state}=worker();call('register',{token:'a'});call('pdf_state','');
  for(let n=0;n<16;n++){tick(2000);call('register',{token:'a'});}
  assert.equal(state().request,undefined);
  assert.equal(call('claim',{token:'a',id:'req'}).claimed,false);
});
