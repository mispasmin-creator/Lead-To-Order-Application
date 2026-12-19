import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=readFileSync(new URL('../deploy/Code.gs',import.meta.url),'utf8');
const admin={role:'Admin'},user={role:'User',modules:'Dashboard, AI Assistant, Lead, Crr',salesPerson:'Sam',firms:'RKL'};
const row=values=>({values:Object.assign(Array(65).fill(''),values),planned:{}});
const lead=(extra={})=>row({1:'LE-1',2:'RKL',4:'Sam',5:'Alpha',9:'650',11:'done',19:'Connected',23:'2026-01-07',...extra});
const crr=(extra={})=>row({1:'E1',2:'RKL',3:'Alpha',8:'Sam',24:'2026-01-10',...extra});
const offer=(extra={})=>row({2:'RKL',3:'Alpha',5:'OFF-1',8:'done',11:'2026-01-10',16:'2026-01-11',32:'Sam',...extra});
function app(tables={},account=admin){
 const reads=[];
 const ctx={account,read:n=>{
  reads.push(n);
  if(tables[n]===null)throw Error('private error');
  return {rows:structuredClone(tables[n]||[])};
 }};
 runInNewContext(code+`
 ME_=account;
 direct_list_=read;
 ss_=()=>({getSheetByName:()=>null});
 direct_sheet_=()=>({getLastRow:()=>0});
 const BaseDate=Date;
 Date=class extends BaseDate{constructor(...args){super(...(args.length?args:['2026-01-10T10:00:00Z']))}};
 `,ctx);
 return {ctx,reads,batch:(n,...rows)=>ctx.nbaBatch_(n,{rows}),ask:(args={})=>ctx.aiCheckedTool_('next_best_actions',args),
  list:sheet=>ctx.originalList({sheet,nextActions:true}).nextActions};
}
test('dashboard and AI use identical scored lead recommendations without calling OpenAI',()=>{
 const a=app({Lead:[lead(),lead({1:'L2',18:'Cancel'}),lead({1:'L3',20:'Yes'})]},user);
 const batch=a.list('Lead'),ai=a.ask({module:'Lead'});
 assert.equal(batch.items.length,1);
 const x=batch.items[0];
 assert.equal(x.id,'LE-1');
 assert.equal(x.owner,'Sam');
 assert.equal(x.customer,'Alpha');
 assert.equal(x.stage,'Call Tracker');
 assert.equal(x.priority,'Urgent');
 assert.equal(x.delayDays,3);
 assert.match(x.reason,/Hot lead 100/);
 assert.equal(JSON.stringify(ai.data.actions[0]),JSON.stringify(x));
 assert.ok(ai.sources.every(s=>s.status==='available'));
});
test('CRR applies recorded deadlines and suppresses completed and cancelled enquiries',()=>{
 const a=app();
 for(const [date,priority] of [['2026-01-09','Urgent'],['2026-01-10','High'],['2026-01-12','Normal'],['2026-01-19','Low']]){
  const x=a.batch('Crr',crr({24:date})).items[0];
  assert.equal(x.priority,priority);
  assert.equal(x.due,date);
 }
 for(const fields of [{27:'Order Received'},{9:'Yes'},{13:'Closed'},{25:'done'}])assert.equal(a.batch('Crr',crr(fields)).items.length,0);
 assert.equal(a.batch('Crr',crr({27:'Order Not Received',28:'2026-01-10'})).items[0].stageIndex,4);
});
test('NBD history is evidence but an inferred legacy date is never a deadline',()=>{
 const a=app();
 const r=row({0:'2026-01-01',1:'N1',3:'RKL',4:'Hot',7:'Sam',8:'Alpha'});
 a.ctx.nbdFollow_([r],{n1:[{at:'2026-01-01'}]});
 const x=a.batch('Nbd Enquiry',r).items[0];
 assert.equal(x.priority,'High');
 assert.equal(x.due,null);
 assert.equal(x.delayDays,null);
 assert.match(x.reason,/1 call/);
 a.ctx.nbdFollow_([r],{n1:[{src:'App',next:'01/09/2026'}]});
 assert.equal(a.batch('Nbd Enquiry',r).items[0].delayDays,1);
 r.values[35]='No';
 assert.equal(a.batch('Nbd Enquiry',r).items.length,0);
});
test('independent approvals do not inherit salesperson ownership or progress past rejection',()=>{
 const a=app();
 const batch=a.batch('Offer Fms',offer(),offer());
 assert.equal(batch.items.length,2);
 assert.deepEqual(Array.from(batch.items,x=>x.route),['Accounts Approval','Sales Approval']);
 assert.ok(batch.items.every(x=>x.owner===null&&x.salesperson==='Sam'));
 assert.equal(a.batch('Offer Fms',offer({14:'Rejected'})).items.length,0);
 assert.equal(a.batch('Offer Fms',offer({27:'done'})).items.length,0);
 assert.equal(a.batch('Offer Fms',offer({14:'Approved',19:'Approved',21:'2026-01-09'})).items[0].stageIndex,4);
});
test('an explicit approval route must resolve to one active permitted account',()=>{
 const a=app();
 runInNewContext("NBA_APPROVERS_.push({firm:'RKL',stage:'Accounts Approval',username:'amy'})",a.ctx);
 const headers=['Username','Password','Name','Role','Modules','Active','Firms'];
 const amy=['amy','','A','User','Offer Fms','True','RKL'];
 const login=[headers,amy];
 a.ctx.ss_=()=>({getSheetByName:()=>({getDataRange:()=>({getDisplayValues:()=>login})})});
 const owner=()=>a.batch('Offer Fms',offer()).items[0].owner;
 assert.equal(owner(),'amy');
 amy[6]='PURAB';assert.equal(owner(),null);
 amy[6]='RKL';amy[5]='False';assert.equal(owner(),null);
 amy[5]='True';login.push(amy);assert.equal(owner(),null);
});
test('module, firm, salesperson and unverified firm mapping restrictions',()=>{
 const a=app({Crr:[crr(),crr({1:'B',2:'PURAB'}),crr({1:'C',8:'Jo'})]},user);
 assert.equal(a.ask({module:'Crr'}).data.total,1);
 assert.equal(a.ask({module:'Crr',sales_person:'Jo'}).data.total,0);
 assert.ok(a.ask({module:'Campaign'}).error);
 assert.deepEqual(a.reads,['Crr','Crr']);
 const b=app({}, {...user,salesPerson:'',modules:'Dashboard, Campaign'});
 const batch=b.batch('Campaign',row({1:'S',8:'2026-01-01'}));
 assert.equal(batch.items.length,0);
 assert.match(batch.warnings[0],/Firm mapping/);
});
test('duplicates, missing identifiers and ambiguous owners are never guessed',()=>{
 const b=app().batch('Crr',crr(),crr(),crr({2:'PURAB'}),crr({1:''}),crr({1:'Q'}),crr({1:'Q',8:'Jo'}));
 assert.equal(b.items.length,2);
 assert.equal(b.warnings.length,2);
});
test('campaign follow-up repeats until shutdown date, then uses the planned inspection',()=>{
 const a=app(),r=row({1:'SO1',2:'Alpha',9:'done',16:'2026-01-01',17:'called',21:'2026-01-11',22:'2026-01-20'});
 const x=a.batch('Campaign',r).items[0];
 assert.equal(x.stageIndex,2);
 assert.equal(x.due,'2026-01-11');
 assert.equal(x.firm,null);
 assert.equal(x.owner,null);
 r.values[19]='2026-01-20';
 assert.equal(a.batch('Campaign',r).items[0].stage,'Shutdown Inspection');
 r.values[23]='done';
 assert.equal(a.batch('Campaign',r).items.length,0);
});
test('customer visits, field reviews and sample recovery use their own stages',()=>{
 const a=app();
 const visit=row({1:'V1',2:'Alpha',3:'Sam',4:'2026-01-10'});
 assert.equal(a.batch('Customer Visit',visit).items[0].owner,'Sam');
 visit.values[5]='done';visit.values[16]='2026-01-18';visit.values[22]='HIGH';
 assert.equal(a.batch('Customer Visit',visit).items[0].priority,'High');
 const field=row({1:'F1',4:'RKL',5:'Alpha',6:'Sam',9:'done',48:'2026-01-12',27:'Hot'});
 assert.equal(a.batch('Field Visit',field).items[0].owner,null);
 const lost=row({1:'X1',3:'RKL',4:'Alpha',12:'Yes',22:'Sam',29:'2026-01-10'});
 assert.equal(a.batch('Order Not Received',lost).items[0].owner,'Sam');
 lost.values[13]='Closed';
 assert.equal(a.batch('Order Not Received',lost).items.length,0);
});
test('H08 blocks combined answers on provider failure',()=>{
 const a=app({Crr:null,Lead:[lead()]},user),r=a.ask();
 assert.ok(r.error);
 assert.equal(r.data,undefined);
 assert.ok(r.sources.some(x=>x.status==='unavailable'));
 assert.doesNotMatch(JSON.stringify(r),/private error/);
});
