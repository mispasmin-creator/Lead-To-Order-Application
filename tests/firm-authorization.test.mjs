import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=readFileSync(new URL('../deploy/Code.gs',import.meta.url),'utf8');
const modules=['Customer Kyc','Customer Visit','Campaign','Shutdown Inspection','Running Kiln Inspection','Followup for Shutdown'];
const restricted={username:'sam',role:'User',active:true,firms:'RKL',salesPerson:'',
 modules:[...modules,'Dashboard','Reports','AI Assistant','Lead'].join(',')};
const blocked=/firm ownership|firm mapping/i;

function fixture(user=restricted){
 const reads=[],writes=[];
 const ctx={user};
 runInNewContext(code+'\nME_=user;function schema(){return DIRECT_SCHEMA}',ctx);
 ctx.session_=()=>user;
 ctx.jsonApi_=x=>x;
 const schema=ctx.schema();
 const rows={};
 for(const n of modules){
  const c=schema[n],v=Array(c.width).fill('');
  v[c.id-1]='SO-1';
  v[n==='Running Kiln Inspection'||n==='Customer Kyc'?1:2]='Example';
  if(n==='Customer Kyc')v[2]='Sam';
  if(n==='Customer Visit')v[3]='Sam';
  rows[n]=[{values:v}];
 }
 ctx.direct_list_=n=>{reads.push(n);return {rows:structuredClone(rows[n]||[])}};
 ctx.direct_sheet_=n=>{reads.push(n);return {getLastRow:()=>100,getRange:()=>({getDisplayValues:()=>[rows[n]?.[0].values||[]]})}};
 ctx.LockService={getScriptLock:()=>({waitLock(){},releaseLock(){}})};
 ctx.direct_save_=p=>{writes.push(p.sheet);return {duplicate:true}};
 const api=(action,payload)=>{
  const response=ctx.doPost({postData:{contents:JSON.stringify({action,payload,token:'test'})}});
  // doPost clears ME_ on exit. Restore the fixture for subsequent helper calls.
  runInNewContext('ME_=user',ctx);
  return response;
 };
 return {ctx,api,reads,writes,rows};
}
test('unmapped firms cannot read any of the six modules via lists, reports or dashboard',()=>{
 const {ctx,api,reads,rows}=fixture();
 for(const sheet of modules){
  assert.equal(ctx.firmOk_(sheet,rows[sheet][0].values),false,sheet);
  assert.equal(ctx.recordOk_(sheet,rows[sheet][0].values),false,sheet);
  for(const nextActions of [false,true]){
   const out=api('originalList',{sheet,nextActions,firm:'RKL',id:'SO-1'});
   assert.equal(out.ok,false,sheet);
   assert.match(out.error,blocked);
   assert.equal(out.data,undefined);
  }
 }
 assert.deepEqual(reads,[]);
});
test('client firm, same salesperson and matching customer never establish KYC or visit ownership',()=>{
 const {api,ctx,reads}=fixture({...restricted,salesPerson:'Sam'});
 for(const sheet of modules.slice(0,2)){
  assert.match(api('originalList',{sheet,firm:'RKL'}).error,blocked);
  const result=ctx.aiCheckedTool_('overview',{module:sheet,firm:'RKL'});
  assert.ok(result.error);
  assert.equal(result.data,undefined);
 }
 assert.deepEqual(reads,[]);
});
test('creates, edits and visit reviews fail before reading or writing unmapped sheets',()=>{
 const {api,reads,writes}=fixture();
 for(const sheet of modules){
  for(const row of [null,50]){
   const result=api('originalSave',{sheet,row,stage:0,firm:'RKL',fields:{2:'SO-1',3:'RKL'}});
   assert.match(result.error,blocked,sheet);
  }
 }
 assert.match(api('visitEdit',{sheet:'Customer Visit',row:50,fields:{3:'RKL'}}).error,blocked);
 assert.deepEqual(writes,[]);
 assert.deepEqual(reads,[]);
});
test('matching, conflicting and missing Campaign parents cannot grant a firm',()=>{
 const {ctx,rows}=fixture();
 for(const parents of [rows.Campaign,[...rows.Campaign,...rows.Campaign],[]]){
  rows.Campaign=parents;
  assert.throws(()=>ctx.listRows_('Followup for Shutdown'),blocked);
  assert.throws(()=>ctx.historyAccess_('Campaign'),blocked);
 }
});
test('health warns before any spreadsheet maintenance for inaccessible modules',()=>{
 const {ctx,reads}=fixture();
 const health=ctx.originalHealth();
 for(const sheet of modules){
  const item=health.find(x=>x.name===sheet);
  assert.equal(item.ok,false);
  assert.equal(item.writesEnabled,false);
  assert.match(item.error,blocked);
  assert.equal(reads.includes(sheet),false);
 }
});
test('admins and all-firm users retain normal module and parent checks',()=>{
 for(const u of [{...restricted,role:'Admin'},{...restricted,firms:'*'},{...restricted,firms:''}]){
  const {api,writes}=fixture(u);
  for(const sheet of modules){
   const out=api('originalList',{sheet});
   assert.equal(out.data?.rows.length,1,sheet+' '+out.error);
   assert.equal(api('originalSave',{sheet,stage:0,fields:{}}).ok,true);
  }
  assert.deepEqual(writes,modules);
 }
 const {api}=fixture({...restricted,firms:'*',modules:'Lead'});
 assert.equal(api('originalList',{sheet:'Customer Visit'}).ok,false);
});
test('mapped ownership requires both persisted and proposed firm to be authorized',()=>{
 const {ctx,rows}=fixture();
 const sheet='Lead',p={sheet,row:50,fields:{3:'RKL'}};
 for(const old of ['PURAB','']){
  rows.Lead=[{values:['','L1',old]}];
  assert.throws(()=>ctx.firmGuard_(p),/firm/i);
 }
 rows.Lead=[{values:['','L1','RKL']}];
 assert.doesNotThrow(()=>ctx.firmGuard_(p));
 for(const fields of [{3:''},{3:'PURAB'},{'03':'PURAB'},{3:'RKL','03':'PURAB'}])
  assert.throws(()=>ctx.firmGuard_({...p,fields}),/firm/i);
 assert.equal(ctx.recordOk_(sheet,['','L1','RKL']),true);
 assert.equal(ctx.recordOk_(sheet,['','L1','PURAB']),false);
});
