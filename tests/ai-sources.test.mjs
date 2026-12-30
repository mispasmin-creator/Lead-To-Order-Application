import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=readFileSync(new URL('../deploy/Code.gs',import.meta.url),'utf8');
const user={role:'User',modules:'AI Assistant, Lead, Crr, Order to Collection'};
const lead=(firm,person)=>({values:['','LD-1',firm,'',person]});
function app({sheets={},account=user,provider}={}){
 const reads=[],audit=[],messages=[];
 const ctx={
  account,Utilities:{getUuid:()=> 'test',formatDate:()=> '2026-12-19'},
  UrlFetchApp:{fetch(url){
   reads.push(url.split('/').pop().split('?')[0]);
   const [status,body]=provider(url);
   return {getResponseCode:()=>status,getContentText:()=>body};
  }},
  read(n){
   reads.push(n);
   if(!(n in sheets))throw Error('provider-private-detail');
   return {rows:sheets[n]};
  },
  log:(...args)=>audit.push(args)
 };
 runInNewContext(code+`
 ME_=account;
 listRows_=read;
 // These H08 tests exercise the business branch independently of classification.
 aiIntent_=()=>({intent:'data'});
 aiSystem_=()=> 'test';
 aiProp_=()=> 'stub';
 aiAudit_=log;
 o2cClosed_=()=>false;
 o2cCfg_=()=>({url:'https://example.supabase.co',key:'stub'});
 `,ctx);
 function ask(name,args={}){
  let rounds=0;
  ctx.aiCall_=(_,model,history)=>{
   const first=rounds++===0;
   if(!first)messages.push(JSON.parse(history.at(-1).content));
   const message=first&&name?{tool_calls:[{id:'1',function:{name,arguments:JSON.stringify(args)}}]}:{content:'model output'};
   return {choices:[{message}]};
  };
  return ctx.aiAsk({question:'Test',history:[{role:'assistant',content:'Invented prior total 999'}]});
 }
 return {ask,reads,audit,messages,ctx};
}

const read=(r,name,status)=>r.sources.some(s=>s.source.endsWith(name)&&s.status===status);
test('verified sheet rows stay scoped by firm and salesperson',()=>{
 const a=app({account:{...user,firms:'A',salesPerson:'Sam'},sheets:{Lead:[lead('A','Sam'),lead('B','Sam'),lead('A','Jo')]}});
 const r=a.ask('overview',{module:'Lead'});
 assert.equal(a.messages[0].data[0].total_records,1);
 assert.ok(read(r,'Google Sheets / Lead','available'));
 assert.doesNotMatch(r.answer,/Sources checked|Google Sheets/);
 assert.ok(Number.isFinite(Date.parse(r.sources[0].checkedAt)));
});
test('successful empty reads allow a verified zero',()=>{
 const a=app({sheets:{Lead:[]},provider:()=>[200,'[]']});
 a.ask('overview',{module:'Lead'});
 a.ask('o2c_orders');
 assert.equal(a.messages[0].data[0].total_records,0);
 assert.equal(a.messages[1].data.orders_count,0);
});
test('sheet failure or malformed results never reach the model',()=>{
 for(const sheets of [{},{Lead:null},{Lead:[{}]}]){
  const a=app({sheets}),r=a.ask('overview',{module:'Lead'});
  assert.match(r.answer,/Data unavailable/);
  assert.ok(read(r,'Lead','unavailable'));
  assert.doesNotMatch(r.answer,/999|private-detail|model output|zero records/);
  assert.equal(a.messages.length,0);
 }
});
test('partial overview names both sources, blocks totals and resets for retry',()=>{
 const a=app({sheets:{Crr:[]}});
 const r=a.ask('overview');
 assert.match(r.answer,/Partial data available/);
 assert.ok(read(r,'Lead','unavailable'));
 assert.ok(read(r,'Crr','available'));
 assert.equal(a.messages.length,0);
 assert.equal(a.audit[0][3],'Partial');
 assert.equal(a.ask('overview',{module:'Crr'}).sources.length,1);
});
test('Supabase provider errors and invalid bodies are not empty data',()=>{
 for(const response of [[503,'private-detail'],[200,''],[200,'{}'],[200,'[null]']]){
  const a=app({provider:()=>response}),r=a.ask('o2c_orders');
  assert.ok(read(r,'Supabase / ORDER RECEIPT','unavailable'));
  assert.doesNotMatch(r.answer,/private-detail|model output/);
  assert.equal(a.messages.length,0);
 }
});
test('a caught secondary Supabase failure still blocks a combined answer',()=>{
 const a=app({provider:url=>url.includes('retention')?[500,'error']:[200,'[]']});
 const r=a.ask('o2c_payments');
 assert.match(r.answer,/Partial data available/);
 assert.ok(read(r,'po_retention_records','unavailable'));
 assert.equal(a.messages.length,0);
});
test('unauthorized tools disclose no source names and issue no reads',()=>{
 const a=app({account:{...user,modules:'AI Assistant'}});
 for(const name of ['overview','team_directory','o2c_orders','call_history','offer_mails','checklist_tasks']){
  const r=a.ask(name,{module:'Lead'});
  assert.equal(r.sources.length,0);
  assert.doesNotMatch(r.answer,/Lead|Supabase|model output/);
 }
 assert.deepEqual(a.reads,[]);
});
test('an ungrounded model response is not returned as business evidence',()=>{
 assert.doesNotMatch(app().ask(null).answer,/model output/);
});
test('a missing order is a verified empty lookup',()=>{
 const a=app({provider:()=>[200,'[]']});
 const r=a.ask('o2c_order_status',{do_no:'DO-test'});
 assert.equal(a.messages[0].data.found,false);
 assert.equal(r.sources[0].status,'available');
});
test('a failed read in a later tool round invalidates earlier evidence',()=>{
 const a=app({sheets:{Lead:[]}});
 const tools=['Lead','Crr'];
 a.ctx.aiCall_=()=>({choices:[{message:{tool_calls:[{id:'x',function:{
  name:'overview',arguments:JSON.stringify({module:tools.shift()})
 }}]}}]});
 const r=a.ctx.aiAsk({question:'Compare modules'});
 assert.match(r.answer,/Partial data available/);
 assert.equal(r.sources.length,2);
});
test('missing field visit tab cannot trigger automatic sheet creation during AI reads',()=>{
 const a=app({account:{...user,modules:'AI Assistant, Field Visit'}});
 let writes=0;
 a.ctx.ss_=()=>({getSheetByName:()=>null});
 a.ctx.fvSheetCreate_=()=>{writes++};
 a.ctx.listRows_=a.ctx.direct_list_;
 const r=a.ask('overview',{module:'Field Visit'});
 assert.equal(writes,0);
 assert.ok(read(r,'Field Visit','unavailable'));
});
test('restricted KYC queries never read unscoped rows',()=>{
 const a=app({account:{...user,firms:'A',modules:'AI Assistant, Customer Kyc'}});
 const r=a.ask('overview',{module:'Customer Kyc'});
 assert.deepEqual(a.reads,[]);
 assert.equal(r.sources.length,0);
 assert.equal(a.messages.length,0);
});
