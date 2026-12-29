import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const code=readFileSync(new URL('../deploy/Code.gs',import.meta.url),'utf8');
const user={username:'sam',role:'User',active:true,firms:'RKL',salesPerson:'Sam',
 modules:'Lead, Crr, Nbd Enquiry, Offer Fms, Field Visit, Customer Visit, AI Assistant, Order to Collection'};
const admin={...user,role:'Admin'};
const manager={...user,salesPerson:''};
const row=fields=>Object.assign(Array(55).fill(''),fields);
function app(u=user){
 const a={u,Utilities:{formatDate:()=> '2026-01-10',base64DecodeWebSafe:s=>Buffer.from(s,'base64url'),newBlob:b=>({getDataAsString:()=>b.toString()})}};
 runInNewContext(code+'\nME_=u; function actor(){return ME_}',a);
 return a;
}
const enquiry=(firm='RKL',name='Sam')=>row({1:'E1',2:firm,3:'Alpha',4:'Product',8:name});
const offer=row({1:'E1',2:'RKL',3:'Alpha',5:'O1'});
function offers(crr,nbd=[],u=user){
 const a=app(u);
 a.direct_list_=n=>({rows:(n==='Crr'?crr:n==='Nbd Enquiry'?nbd:[offer]).map(values=>({values}))});
 return a;
}
test('PR02 unassigned offers require one visible exact parent across both sources',()=>{
 const nbd=row({1:'E1',3:'RKL',7:'Sam',8:'Alpha'});
 for(const a of [offers([]),offers([enquiry('PURAB')]),offers([enquiry('RKL','Jo')]),
  offers([enquiry(),enquiry('RKL','Jo')]),offers([enquiry()], [nbd]),offers([enquiry(),enquiry('')]),
  offers([enquiry()],[],{...user,modules:'Offer Fms'})]){
  assert.equal(a.originalList({sheet:'Offer Fms'}).rows.length,0);
  assert.throws(()=>a.personGuard_({sheet:'Offer Fms',fields:{2:'E1',3:'RKL',4:'Alpha'}}));
 }
 assert.equal(offers([], [nbd]).recordOk_('Offer Fms',offer),true);
});
test('PR02 products cannot come from a wrong firm or ambiguous parent, direct assignments remain visible',()=>{
 const other=enquiry('PURAB');other[4]='Hidden';
 const a=offers([other,enquiry()]);
 assert.equal(a.originalList({sheet:'Offer Fms'}).rows[0].items[0].name,'Product');
 assert.equal(a.recordOk_('Offer Fms',row({1:'E1',2:'RKL',3:'Alpha Ltd'})),false);
 const b=offers([other]);
 const assigned={values:row({...offer,32:'Sam'})};
 assert.equal(b.recordOk_('Offer Fms',assigned.values),true);
 b.offerItems_([assigned]);assert.equal(assigned.items,undefined);
 const c=offers([enquiry(),enquiry()],[],admin);
 assert.equal(c.originalList({sheet:'Offer Fms'}).rows[0].items,undefined);
});
const number='919999999999';
function messaging(actor=user,recipient=user,options={}){
 const a=app(actor),sent=[];
 const field=row({1:'FV-1',4:options.firm||'RKL',5:'Alpha',6:'Sam'});
 const visit=row({1:'VIS-1',2:'Alpha',3:'Sam'});
 a.waReady_=()=>true;a.waBook_=()=>({sam:number});
 const people=[{...recipient,numbers:[number]}];
 a.briefDirectory_=()=>options.shared?[...people,...people]:people;
 a.direct_sheet_=n=>{
  const v=n==='Field Visit'?field:visit;
  return {getLastRow:()=>100,getRange:(r,c,h,w)=>({getDisplayValues:()=>w===1?(options.duplicate?[[v[1]],[v[1]]]:[[v[1]]]):[v],getValues:()=>[v]})};
 };
 a.waTemplate_=to=>{sent.push(to);return 'mock'};
 a.waLog_=()=>{};
 return {a,field,visit,sent};
}
test('PR03 manual visit actions reject the wrong firm, module, salesperson and inactive session',()=>{
 for(const actor of [user,{...user,modules:'Lead'},{...user,salesPerson:'Jo'},{...user,active:false}]){
  const {a,sent}=messaging(actor,user,{firm:actor===user?'PURAB':'RKL'});
  assert.throws(()=>a.waFieldVisit({row:50,firm:'RKL',person:'Sam'}));
  assert.throws(()=>a.waVisit({row:50,firm:'RKL'}));
  assert.equal(sent.length,0);
 }
});
test('PR03 automation and admin cannot send to unauthorized, inactive or ambiguous recipients',()=>{
 for(const [recipient,opts] of [[{...user,firms:'PURAB'},{}],[{...user,active:false},{}],
  [{...user,modules:'Lead'},{}],[{...user,salesPerson:'Jo'},{}],[user,{shared:true}],[user,{duplicate:true}]]){
  const {a,field,sent}=messaging(null,recipient,opts);
  assert.equal(a.fvWaSend_(field,field,'Today').ok,false);
  assert.equal(a.actor(),null);
  assert.throws(()=>messaging(admin,recipient,opts).a.waFieldVisit({row:50}));
  assert.equal(sent.length,0);
 }
 assert.throws(()=>messaging(admin,user).a.waVisit({row:50}));
});
test('PR03 valid field and all-firm routine reminders use the verified number and restore actor',()=>{
 const f=messaging();assert.equal(f.a.waFieldVisit({row:50}).sent,true);
 assert.deepEqual(f.sent,[number]);assert.equal(f.a.actor(),user);
 const c=messaging(admin,{...user,firms:''});
 assert.equal(c.a.waVisit({row:50}).sent,true);assert.deepEqual(c.sent,[number]);
 c.a.rsVisit_=()=>({v:c.visit});
 assert.equal(c.a.waVisitSessionOk_('VIS-1','919111111111'),false);
 assert.equal(c.a.waVisitSessionOk_('VIS-1',number),true);
});
const jwt=role=>'stub.'+Buffer.from(JSON.stringify({role})).toString('base64url')+'.mock';
test('PR04 privileged and unknown keys are rejected before transport',()=>{
 const a=app(manager);
 let key,token;
 a.aiProp_=n=>({O2C_SUPABASE_KEY:key,O2C_READER_JWT:token})[n]||'';
 for(key of [jwt('service_role'),'sb_secret_mock',jwt('postgres'),'invalid'])assert.throws(()=>a.o2cCfg_());
 key=jwt('anon');assert.equal(a.o2cCfg_().key,key);
 key='sb_publishable_mock';token=jwt('service_role');assert.throws(()=>a.o2cCfg_());
 token=jwt('fms_o2c_reader');assert.equal(a.o2cCfg_().token,token);
});
test('PR04 rehearsal is guarded, includes all adapter tables and rolls back',()=>{
 const sql=readFileSync(new URL('../deploy/security/pr04_hardening.sql',import.meta.url),'utf8');
 const tables=runInNewContext('Object.values(O2C_T)',app());
 for(const t of [...tables,'po_logistics_splits'])assert.ok(sql.includes("'"+t+"'"));
 assert.match(sql,/approved_change/);assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/REVOKE EXECUTE/);assert.match(sql,/NOBYPASSRLS/);
 assert.doesNotMatch(sql,/^COMMIT|GRANT (?:ALL|INSERT|UPDATE|DELETE)/im);assert.match(sql,/ROLLBACK;\s*$/);
});
const order=(id,firm='RKL ORDER',party='Alpha')=>({id,'Firm Name':firm,'Party Names':party,'Marketing Mangager Name':'Sam',
 'DO-Delivery Order No.':'DO1','PARTY PO NO (As Per Po Exact)':'PO1','Rate Of Material':10,Quantity:2,Timestamp:'2026-01-10'});
const dispatch=(po_id,party)=>({id:po_id+10,po_id,'Party Name':party,'Delivery Order No.':'DO1','Bill Number':'B1','Bill Date':'2026-01-11','Actual Truck Qty':2});
function orders(u=manager){
 const a=app(u),reads=[];
 const tables={'ORDER RECEIPT':[order(1),order(2,'PURAB ORDER','PRIVATE'),order(3,'OTHER RKL','PRIVATE')],
 DISPATCH:[dispatch(1,'Alpha'),dispatch(2,'PRIVATE'),dispatch(99,'PRIVATE'),{...dispatch(1,'PRIVATE'),'Delivery Order No.':'DO2'}],
 'POST DELIVERY':[{'Order No.':'DO1','Bill No.':'B1','Grn Number':'PRIVATE'}],
 'Material Return':[{'D.O Number':'DO1',remarks:'PRIVATE'}],
 po_retention_records:[{po_number:'PO1',remarks:'PRIVATE'}],
 po_pi_records:[{po_number:'PO1',firm_name:'RKL',actual_amount:5},{po_number:'PO1',firm_name:'PURAB',actual_amount:99,remarks:'PRIVATE'}],
 po_logistics_plans:[{po_id:1,mode:'road'},{po_id:2,mode:'PRIVATE'}],
 'SALE FORM 3':[{dispatch_id:12,Status:'PRIVATE'}]};
 a.o2cFetch_=t=>{reads.push(t);return structuredClone(tables[t]||[])};
 a.o2cClosed_=()=>false;
 a.o2cCfg_=()=>({key:'mock',url:'mock'});
 return {a,tables,reads,tool:(name,p={})=>a.aiCheckedTool_(name,p)};
}
test('PR05 module checks precede reads, legacy salesperson module denial remains',()=>{
 for(const u of [user,{...manager,modules:'AI Assistant'}]){
  const {a,reads,tool}=orders(u);assert.ok(tool('o2c_orders').error);
  assert.throws(()=>a.o2cWeekly({from:'2026-01-01'}));assert.equal(reads.length,0);
 }
});
test('PR05 reports and order tools use exact firm aliases and server ownership',()=>{
 const {a,tool}=orders();
 assert.equal(a.o2cWeekly({from:'2026-01-01',firm:'PURAB'}).rows.length,1);
 const r=tool('o2c_orders');
 assert.ok(r.data);assert.doesNotMatch(JSON.stringify(r),/PRIVATE/);
 assert.equal(orders({...manager,firms:'PMMPL'}).a.o2cFirmOk_('PMMPL (II)'),false);
 assert.equal(a.o2cFirmOk_('RKL ORDER'),true);
});
test('PR05 mixed-firm dispatch lines are excluded before bill aggregation',()=>{
 const {tool,tables}=orders();
 const d=tool('o2c_dispatches').data,b=tool('o2c_bills').data;
 assert.equal(d.count,1);assert.equal(b.total_value_basic,20);
 assert.doesNotMatch(JSON.stringify([d,b]),/PRIVATE/);
 tables['ORDER RECEIPT'].push(order(1,'PURAB'));
 assert.equal(tool('o2c_dispatches').data.count,0);
});
test('PR05 reference-only returns, retention and receipts are withheld on scoped requests',()=>{
 const {tool,reads}=orders();
 const s=tool('o2c_order_status',{do_no:'DO1'}).data;
 assert.equal(s.dispatches.length,1);assert.equal(s.material_returns,null);
 assert.equal(s.pi_payments,null);assert.equal(s.logistics_plans.length,1);
 assert.ok(tool('o2c_returns').error);
 const p=tool('o2c_payments').data;
 assert.equal(p.pi_count,1);assert.equal(p.received_total,5);assert.equal(p.retention_records,null);
 assert.doesNotMatch(JSON.stringify([s,p]),/PRIVATE/);
 assert.ok(!reads.some(t=>['Material Return','POST DELIVERY','po_retention_records'].includes(t)));
});
test('PR05 process dashboard labels unverified steps and keeps verified steps',()=>{
 const {tool}=orders();
 const out=tool('o2c_process').data;
 assert.equal(out.total_orders_lines,1);assert.equal(out.total_pending,null);
 assert.ok(out.steps.some(s=>s.pending===null));assert.ok(out.steps.some(s=>s.pending===0));
 assert.doesNotMatch(JSON.stringify(out),/PRIVATE/);
});
test('PR04 read-only transport uses the dedicated reader identity without forwarding redirects',()=>{
 const a=app(manager),reader=jwt('fms_o2c_reader');a.o2cClosed_=()=>false;
 a.aiProp_=n=>({O2C_SUPABASE_URL:'https://example.supabase.co',O2C_SUPABASE_KEY:'sb_publishable_mock',O2C_READER_JWT:reader})[n]||'';
 let calls=0;
 a.UrlFetchApp={fetch:(_,opts)=>{
  calls++;
  assert.equal(opts.method,'get');assert.equal(opts.followRedirects,false);
  assert.equal(opts.headers.Authorization,'Bearer '+reader);
  assert.equal(opts.headers.apikey,'sb_publishable_mock');
  return {getResponseCode:()=>403,getContentText:()=> 'private server details'};
 }};
 assert.throws(()=>a.o2cWeekly({from:'2026-01-01'}),e=>/403/.test(e.message)&&!e.message.includes('private'));
 assert.equal(calls,1);
});
test('PR05 unauthenticated and disabled contexts cannot invoke the shared data reader',()=>{
 for(const u of [null,{...manager,active:false}]){
  const {a,reads}=orders(u);
  assert.throws(()=>a.o2cGet_('ORDER RECEIPT',['id'],[]),/denied/);
  assert.deepEqual(reads,[]);
 }
});
test('PR05 unrestricted admin retains existing payment and return visibility',()=>{
 const {tool}=orders(admin);
 assert.equal(tool('o2c_payments').data.retention_records.length,1);
 assert.equal(tool('o2c_returns').data.count,1);
 assert.ok(tool('o2c_order_status',{do_no:'DO1'}).error);
});
test('PR02 denied existing offer cannot be reassigned through submitted fields',()=>{
 const a=offers([enquiry('PURAB')]);
 a.direct_sheet_=()=>({getLastRow:()=>80,getRange:()=>({getDisplayValues:()=>[offer]})});
 assert.throws(()=>a.personGuard_({sheet:'Offer Fms',row:50,fields:{33:'Sam'}}),/another sales person/);
});
