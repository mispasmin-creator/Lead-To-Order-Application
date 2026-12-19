import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=readFileSync(new URL('../deploy/Code.gs',import.meta.url),'utf8');
const user={username:'sam',active:true,role:'User',modules:'Nbd Enquiry, Lead, AI Assistant, Nbd Call Tracker',firms:'A',salesPerson:'Sam'};
const admin={...user,role:'Admin'};
const enquiry=(firm='A',person='Sam',id='E1')=>['',id,'',firm,'','','',person,'Alpha Steel'];
const lead=(firm='A',person='Sam')=>['','L1',firm,'',person,'Alpha Steel'];
const campaign=['','S1','Alpha Steel'];
const logs={
 'Nbd Call Log':[['2026-01-02','E1','Alpha Steel','sam','','','new note'],['2026-01-03','E1','Alpha Other','','','','wrong party']],
 'Call Track':[['2026-01-01','E1','','old note','','','','','','','Alpha Steel'],['2026-01-04','E1','','wrong legacy party','','','','','','','Alpha Other']],
 'Lead Call Log':[['','L1','Alpha Steel',1,'sam','','','','','lead note']],
 'Followup for Shutdown':[['','S1','Alpha Steel','shutdown contact']]
};
function app(account=user,overrides={}){
 const tables={'Nbd Enquiry':[enquiry()],Lead:[lead()],Campaign:[campaign],'Followup for Shutdown':logs['Followup for Shutdown'],...overrides};
 const reads=[];
 function sheet(name){
  reads.push(name);
  const rows=logs[name];
  return rows?{getLastRow:()=>rows.length+1,getRange:()=>({getDisplayValues:()=>structuredClone(rows)})}:null;
 }
 const ctx={account,sheet,Utilities:{
  base64DecodeWebSafe:t=>t,newBlob:t=>({getDataAsString:()=>JSON.stringify({u:'sam',iat:Date.now(),exp:t==='expired'?1:Date.now()+10000})})
 },read(name){
  reads.push(name);
  return {rows:tables[name].map((values,i)=>({row:i+2,values:[...values],planned:{}}))};
 }};
 // Keep the real dispatcher, session expiry, permission, parent and log logic.
 runInNewContext(code+`
 jsonApi_=v=>v;
 sign_=()=> 'valid';
 findUser_=()=>account;
 direct_list_=read;
 direct_sheet_=sheet;
 ss_=()=>({getSheetByName:sheet});
 direct_hash_=()=> 'revision';
 leadVisits_=openVisits_=()=>{};
 function aiHistory(id){
  ME_=account;
  try{return aiCheckedTool_('call_history',{enquiry_no:id});}finally{ME_=null;}
 }
 `,ctx);
 function api(payload,token='session.valid',action='callHistory'){
  return ctx.doPost({postData:{contents:JSON.stringify({action,payload,token})}});
 }
 return {api,reads,ai:ctx.aiHistory,list:sheet=>api({sheet},'session.valid','originalList')};
}
const request={enquiry:' e1 ',firm:'A',salesPerson:'Sam',role:'Admin'};
function denied(result){
 assert.equal(result.ok,false);
 assert.equal(result.data,undefined);
 assert.doesNotMatch(result.error,/Alpha|note|Sam|E1/);
}
test('authorized NBD users and admins get only matching calls, newest first',()=>{
 for(const u of [user,admin,{...user,modules:'Nbd Call Tracker'}]){
  const a=app(u);
  const r=a.api({...request,firm:'B',salesPerson:'Other'});
  assert.equal(r.ok,true,r.error);
  assert.deepEqual(Array.from(r.data.calls,c=>c.say),['new note','old note']);
  assert.equal(a.list(u.modules==='Nbd Call Tracker'?'Nbd Call Tracker':'Nbd Enquiry').ok,true);
 }
});
test('missing, invalid, expired and disabled sessions fail before reading records',()=>{
 const a=app();
 for(const token of ['',null,'invalid','session.invalid','expired.valid'])denied(a.api(request,token));
 assert.deepEqual(a.reads,[]);
 denied(app({...user,active:false}).api(request));
});
test('permissions must correspond to the requested history kind',()=>{
 for(const modules of ['Campaign','Followup for Shutdown','Lead','AI Assistant']){
  const a=app({...user,modules,firms:'',salesPerson:''});
  denied(a.api(request));
  assert.deepEqual(a.reads,[]);
 }
 denied(app().api({kind:'shutdown',enquiry:'S1'}));
 denied(app({...user,modules:'Nbd Enquiry'}).api({kind:'lead',enquiry:'L1'}));
 denied(app(admin).api({...request,kind:'unknown'}));
});
test('wrong or blank firm and wrong salesperson are denied despite forged payload',()=>{
 for(const values of [enquiry('B'),enquiry(''),enquiry('A','Jo'),enquiry('A','')]){
  const a=app(user,{'Nbd Enquiry':[values]});
  denied(a.api(request));
  assert.ok(a.ai('E1').error);
  assert.ok(!a.reads.includes('Nbd Call Log'));
 }
 denied(app({...user,salesPerson:''},{'Nbd Enquiry':[enquiry('B')]}).api(request));
});
test('missing and malformed identifiers and absent parents never read orphan logs',()=>{
 const a=app(admin,{'Nbd Enquiry':[]});
 for(const enquiry of [undefined,'','   ',{},['E1'],'E1'])denied(a.api({enquiry}));
 assert.ok(!a.reads.includes('Nbd Call Log'));
});
test('duplicates are ambiguous globally, including for admin and AI',()=>{
 for(const u of [user,admin]){
  const a=app(u,{'Nbd Enquiry':[enquiry(),enquiry('B','Jo',' e1 ')]});
  denied(a.api(request));
  assert.ok(a.ai('E1').error);
  for(const sheet of ['Nbd Enquiry','Nbd Call Tracker']){
   const r=a.list(sheet);
   assert.equal(r.ok,true,r.error);
   assert.doesNotMatch(JSON.stringify(r.data),/note/);
  }
 }
});
test('Lead API and embedded history enforce the same global identity checks',()=>{
 const p={kind:'lead',enquiry:'L1'};
 const a=app();
 assert.equal(a.api(p).data.calls[0].say,'lead note');
 assert.equal(a.list('Lead').data.rows[0].calls[0].say,'lead note');
 for(const Lead of [[lead(),lead('B','Jo')],[lead('B')],[lead('A','Jo')],[]]){
  const b=app(user,{Lead});
  denied(b.api(p));
  const r=b.list('Lead');
  assert.equal(r.ok,true,r.error);
  assert.doesNotMatch(JSON.stringify(r.data),/lead note/);
 }
});
test('shutdown history requires a unique Campaign and refuses unmapped firm scope',()=>{
 const p={kind:'shutdown',enquiry:'S1'};
 for(const u of [admin,{...user,modules:'Campaign',firms:'',salesPerson:''}]){
  const a=app(u);
  assert.match(a.api(p).data.calls[0].say,/shutdown contact/);
  assert.equal(a.list('Followup for Shutdown').data.rows.length,1);
 }
 const a=app({...user,modules:'Campaign',salesPerson:''});
 assert.match(a.api(p).error,/firm mapping/);
 denied(a.list('Followup for Shutdown'));
 denied(app(admin,{Campaign:[campaign,campaign]}).api(p));
 denied(app(admin,{Campaign:[]}).api(p));
});
test('AI history reuses authorized API lookup and preserves H08 sources',()=>{
 const a=app();
 const answer=a.ai('E1');
 assert.equal(answer.data.calls.length,2);
 assert.equal(answer.sources[0].status,'available');
 assert.ok(a.ai('missing').error);
 assert.ok(app({...user,modules:'AI Assistant'}).ai('E1').error);
});
