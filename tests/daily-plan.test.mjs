import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const code=readFileSync(new URL('../deploy/Code.gs',import.meta.url),'utf8');
test('personal plan prompts use verified personal tool in all three languages',()=>{
 for(const question of ['My daily plan','Mera aaj ka plan dikhao','मेरी आज की कार्य योजना दिखाओ']){
  const {ctx}=fixture();
  ctx.aiProp_=()=> 'test';
  ctx.aiAudit_=()=>{};
  ctx.aiSystem_=()=> '';
  ctx.Utilities={getUuid:()=> 'test'};
  ctx.aiCall_=(_,model,messages,mode)=>{
   assert.equal(mode,undefined);
   const last=messages.at(-1);
   if(last.role==='tool')assert.equal(JSON.parse(last.content).data.total,6);
   const message=last.role==='tool'?{content:'Verified plan'}:{tool_calls:[{id:'p',function:{name:'daily_plan',arguments:'{}'}}]};
   return {choices:[{message}]};
  };
  assert.match(ctx.aiAsk({question}).answer,/Verified plan/);
 }
});
const user={role:'User',username:'sam.login',salesPerson:'Sam',active:true,firms:'RKL',modules:'Lead, Crr, Offer Fms, Field Visit, AI Assistant'};
const admin={...user,role:'Admin',username:'admin',salesPerson:'',firms:''};
const row=v=>({values:Object.assign(Array(65).fill(''),v),planned:{}});
const crr=(id,due,v={})=>row({1:id,2:'RKL',3:'Alpha',8:'Sam',24:due,...v});
const lead=(id,next)=>row({1:id,2:'RKL',4:'Sam',5:'Alpha',9:'650',11:'done',19:'Connected',23:next});
const offer=(id,v={})=>row({2:'RKL',3:'Alpha',5:id,7:'2026-01-10',32:'Sam',...v});
const visit=row({1:'V1',4:'RKL',5:'Alpha',6:'Sam',8:'2026-01-17'});
const sample={Lead:[lead('L1','2026-01-09'),lead('L2','2026-01-12')],
 Crr:[crr('E1','2026-01-10'),crr('E1','2026-01-10'),crr('E2','2026-01-18'),crr('E3','2026-01-10',{8:'Other'}),crr('E4','2026-01-10',{2:'PURAB'})],
 'Offer Fms':[offer('O1')],'Field Visit':[visit]};
const directory=[['Username','Password','Name','Role','Modules','Active','Firms','Sales Person'],
 ['sam.login','','Sam','User',user.modules,'TRUE','RKL','Sam']];
function fixture(tables=sample,account=user,login=directory){
 const reads=[];
 const ctx={account,read(n,readOnly,funnel,actuals){
  reads.push([n,readOnly,actuals]);
  if(tables[n]===null)throw Error('upstream-private');
  return {rows:structuredClone(tables[n]||[])};
 },loginTab:{getLastRow:()=>login.length,getLastColumn:()=>login[0].length,
  getRange:(row,col,count,width)=>({getDisplayValues:()=>login.slice(row-1,row-1+count).map(r=>r.slice(col-1,col-1+width))})}};
 runInNewContext(code+`
 ME_=account;
 direct_list_=read;
 ss_=()=>({getSheetByName:n=>n==='Login'?loginTab:null});
 direct_sheet_=()=>({getLastRow:()=>0});
 const Base=Date;
 Date=class extends Base{constructor(...args){super(...(args.length?args:['2026-01-09T18:30:00Z']))}};
 `,ctx);
 return {ctx,reads,plan:p=>ctx.dailyPlan(p),ai:p=>ctx.aiCheckedTool_('daily_plan',p||{})};
}
test('personal plan uses logged-in ownership, deduplicated KPIs and IST date',()=>{
 const a=fixture(),d=a.plan();
 assert.equal(d.day,'2026-01-10');
 assert.deepEqual({...d.kpis},{overdue:1,today:2,hot:2,followups:4,enquiries:2,offers:1,visits:1,upcoming:2,completed:0});
 assert.equal(d.total,6);
 assert.equal(d.top.length,5);
 assert.equal(d.top[0].id,'L1');
 assert.ok(d.top.every(x=>x.reason&&x.username==='sam.login'));
 assert.equal(d.groups['High Priority'].length,1);
 assert.equal(Object.values(d.groups).flat().length,6);
 assert.equal(a.reads.every(([,ro,actuals])=>ro&&actuals),true);
});
test('unmapped users cannot get a team plan by forging identity or management flags',()=>{
 const a=fixture(sample,{...user,salesPerson:'',name:'Sam'});
 assert.throws(()=>a.plan({management:true}),/Admin/);
 const d=a.plan({username:'sam.login',salesPerson:'Sam',role:'Admin'});
 assert.equal(d.total,0);
 assert.equal(d.unverified.length,0);
 assert.match(d.warnings.join(' '),/No salesperson/);
 assert.throws(()=>fixture(sample,null).plan(),/log in/);
 assert.throws(()=>fixture(sample,{...user,active:false}).plan(),/log in/);
});
test('filters only narrow visible records and never widen access',()=>{
 const a=fixture();
 assert.equal(a.plan({date:'2026-01-10',sales_person:'Sam',module:'Crr',firm:'RKL',priority:'High'}).total,1);
 assert.equal(a.plan({sales_person:'Other'}).total,0);
 assert.equal(a.plan({firm:'PURAB'}).total,0);
 assert.throws(()=>a.plan({date:'2026-02-30'}),/Invalid/);
});
test('management keeps unresolved approvals and disabled owners out of workload',()=>{
 const a=fixture({...sample,'Offer Fms':[offer('O2',{8:'done',11:'2026-01-10',16:'2026-01-11'})]},admin);
 const d=a.plan({management:true});
 assert.equal(d.total,5);
 assert.equal(d.workload[0].username,'sam.login');
 assert.equal(d.workload[0].total,5);
 assert.equal(d.unverified.filter(x=>x.id==='O2').length,2);
 assert.equal(d.unverified.length,4);
 assert.equal(a.plan().total,0);
 const disabled=structuredClone(directory);disabled[1][5]='FALSE';
 assert.equal(fixture(sample,admin,disabled).plan({management:true}).total,0);
});
test('same name on two active accounts is not assigned in management',()=>{
 const extra=[...directory[1]];extra[0]='sam2';
 const d=fixture(sample,admin,[...directory,extra]).plan({management:true});
 assert.equal(d.total,0);
 assert.ok(d.unverified.length>0);
});
test('an explicit responsible username can be matched without a salesperson alias',()=>{
 const a=fixture({'Order Not Received':[row({1:'X',3:'RKL',4:'Alpha',22:'sam.login',29:'2026-01-08'})]},
  {...user,modules:'Order Not Received',salesPerson:''});
 assert.equal(a.plan().total,1);
});
test('unscheduled actions remain unscheduled and closed stages disappear on refresh',()=>{
 const data={Lead:[lead('L','')]};
 const a=fixture(data);
 assert.equal(a.plan().groups.Unscheduled.length,1);
 data.Lead[0].values[20]='Yes';
 assert.equal(a.plan().total,0);
});
test('raw Actual values count once per stage at the IST midnight boundary',()=>{
 const a=fixture({}, {...user,modules:'Crr'});
 const dates=['2026-01-09T18:29:59Z','2026-01-09T18:30:00Z','2026-01-10T18:29:59Z','2026-01-10T18:30:00Z','unverified'];
 const data=dates.map((t,i)=>crr(String(i),'2026-01-08',{25:t,27:'Order Received'}).values);
 data.push(data[1]);
 a.ctx.data=data;
 runInNewContext(`direct_hash_=()=>'';direct_rev_=trackerRevision_=()=>'';
 direct_sheet_=n=>({getLastRow:()=>DIRECT_SCHEMA[n].header+data.length,getRange:()=>({getDisplayValues:()=>data,getValues:()=>data})});
 // Restore the actual production row reader with synthetic spreadsheet cells.
 `+code.slice(code.indexOf('function direct_list_('),code.indexOf('function direct_maxSeq_(')),a.ctx);
 const d=a.plan();
 assert.equal(d.kpis.completed,2);
 assert.equal(d.total,0);
});
test('partial dashboard failures warn, AI withholds unverified answers',()=>{
 const a=fixture({...sample,Crr:null});
 const d=a.plan();
 assert.equal(d.kpis.enquiries,null);
 assert.match(d.warnings.join(' '),/Crr/);
 assert.ok(a.ai().error);
 assert.doesNotMatch(JSON.stringify(d),/upstream-private/);
});
test('AI receives the same personal summary without a management override',()=>{
 const a=fixture(),result=a.ai({management:true});
 assert.equal(result.data.total,a.plan().total);
 assert.equal(result.data.management,false);
 assert.equal(result.data.top.length,5);
 assert.ok(result.sources.every(s=>s.status==='available'));
});
