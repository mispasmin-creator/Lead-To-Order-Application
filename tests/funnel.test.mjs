import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=readFileSync(new URL('../deploy/Code.gs',import.meta.url),'utf8');
const admin={role:'Admin'},date='2026-01-12',jan={from:'2026-01-01',to:'2026-01-31'};
const row=fields=>({values:Object.assign(Array(45).fill(''),{0:date},fields),planned:{}});
const lead=(id,yes='Yes')=>row({1:id,2:'RKL',4:'Sam',5:'Alpha',20:yes});
const crr=(id,extra={})=>row({1:id,2:'RKL',3:'Alpha',8:'Sam',...extra});
const nbd=(id,extra={})=>row({1:id,3:'RKL',7:'Sam',8:'Alpha',...extra});
const offer=(id,no,extra={})=>row({1:id,2:'RKL',3:'Alpha',5:no,32:'Sam',...extra});
const order=(id,extra={})=>({'DO-Delivery Order No.':id,'Party Names':'Alpha','Firm Name':'RKL ORDER','Marketing Mangager Name':'Sam',Timestamp:date,...extra});
function app(sheets={},orders=[],user=admin){
 const ctx={user,getSheet:n=>({rows:structuredClone(sheets[n]||[])}),getOrders:()=>orders};
 runInNewContext(code+`
 ME_=user;
 direct_list_=getSheet;
 o2cClosed_=()=>false;
 o2cCfg_=()=>({key:'test',url:'stub'});
 o2cFetch_=getOrders;
 `,ctx);
 return {run:(filters=jan)=>ctx.aiCheckedTool_('business_funnel',filters),ctx};
}
const sample={
 Lead:[lead('L1'),lead('L1'),lead('L2','No')],
 Crr:[crr('E1',{27:'Order Received'}),crr('E1',{4:'Product B',27:'Order Received'}),crr('P',{9:'Yes'})],
 'Nbd Enquiry':[nbd('E2'),nbd('E3'),nbd('E3')],
 'Offer Fms':[offer('E1','O1'),offer('E1','O1'),offer('E1','O2'),offer('E2','O3',{0:'2026-02-15'}),offer('orphan','O4')]
};
test('synthetic funnel counts distinct opportunities, parallel outcomes and independent orders',()=>{
 const {data:d,sources}=app(sample,[order('D1'),order('D1'),order('D2'),order('D3',{order_cancelled_at:date})]).run();
 assert.equal(d.enquiries,4);
 assert.equal(d.enquiries_with_recorded_order,2);
 assert.equal(d.crr_parallel_orders,1);
 assert.deepEqual(Array.from(d.stages,s=>[s.numerator,s.denominator,s.percentage]),[[1,2,50],[2,4,50],[1,3,33.33],[2,3,66.67],[1,2,50]]);
 assert.equal(d.diagnostics.offers.unmatched,1);
 assert.equal(d.independent_o2c.distinct_orders,2);
 assert.equal(d.confirmed_orders_linked_to_crm,null);
 assert.equal(d.direct_orders_without_enquiry,null);
 assert.equal(d.lead_origin_orders,null);
 assert.equal(sources.length,5);
});
test('same enquiry ID in different firms cannot transfer an outcome',()=>{
 const d=app({Crr:[crr('A',{27:'Order Received'}),crr('A',{2:'PURAB'})],'Offer Fms':[offer('A','1',{2:'PURAB'})]}).run().data;
 assert.equal(d.enquiries,2);
 assert.equal(d.stages.at(-1).percentage,0);
});
test('source collision survives date filtering and explicit NBD offer reference resolves it',()=>{
 const s={Crr:[crr('X',{0:'2025-12-01'})],'Nbd Enquiry':[nbd('X')],'Offer Fms':[offer('X','Q1')]};
 const d=app(s).run().data;
 assert.equal(d.diagnostics.offers.ambiguous,1);
 assert.equal(d.stages.at(-2).percentage,null);
 s['Nbd Enquiry']=[nbd('X',{20:'Q1'})];
 assert.equal(app(s).run().data.stages.at(-2).percentage,100);
});
test('missing IDs, party disagreement, conflicting records and outcomes have separate diagnostics',()=>{
 const d=app({Lead:[lead('')],Crr:[crr(''),crr('B'),crr('D'),crr('D',{3:'Other'}),crr('X',{9:'Yes',27:'Order Not Received'})],
  'Offer Fms':[offer('B','Q',{3:'Other'}),offer('','Q2'),offer('B','')]},[order(''),order('X'),order('X',{'Party Names':'Other'})]).run().data;
 assert.equal(d.diagnostics.leads.missing_identifiers,1);
 assert.equal(d.diagnostics.enquiries.missing_identifiers,1);
 assert.equal(d.diagnostics.enquiries.ambiguous_records,1);
 assert.equal(d.diagnostics.enquiries.conflicting_outcomes,1);
 assert.equal(d.diagnostics.offers.missing_identifiers,2);
 assert.equal(d.diagnostics.offers.unmatched,1);
 assert.equal(d.independent_o2c.issues.ambiguous_records,1);
 assert.equal(d.independent_o2c.issues.missing_identifiers,1);
});
test('IST boundaries use first entity timestamp and invalid periods fail closed',()=>{
 const a=app({Crr:[crr('A',{0:'2025-12-31T18:30:00Z'}),crr('B',{0:'2026-01-31T18:30:00Z'}),crr('C',{0:'unknown'}),crr('D',{0:'2025-12-30'}),crr('D')]});
 assert.equal(a.run().data.enquiries,1);
 assert.equal(a.run().data.diagnostics.enquiries.undated,1);
 assert.ok(a.run({from:'2026-02-30'}).error);
 assert.ok(a.run({from:jan.to,to:jan.from}).error);
 assert.equal(app().run().data.stages[0].percentage,null);
});
test('permissions apply before returning metrics, unavailable stages remain null',()=>{
 const u={role:'User',modules:'AI Assistant, Crr, Order to Collection',firms:'RKL',salesPerson:'Sam'};
 const d=app({Crr:[crr('A'),crr('B',{8:'Jo'}),crr('C',{2:'PURAB'})]},[order('D1'),order('D2',{'Marketing Mangager Name':'Jo'}),order('D3',{'Firm Name':'PURAB ORDER'})],u).run().data;
 assert.equal(d.enquiries,1);
 assert.equal(d.lead_records,null);
 // canSheet_ does not grant O2C to salesperson-bound logins.
 assert.equal(d.independent_o2c.distinct_orders,null);
 const scoped=app({},[order('D1'),order('D2',{'Firm Name':'PURAB ORDER'})],{...u,salesPerson:''}).run().data;
 assert.equal(scoped.independent_o2c.distinct_orders,1);
 assert.equal(d.stages.at(-1).percentage,null);
 assert.equal(d.diagnostics.offers,null);
});
test('H08 blocks a failed O2C read instead of inventing an order count',()=>{
 const a=app(sample);
 a.ctx.o2cFetch_=()=>{throw Error('offline')};
 const out=a.run();
 assert.ok(out.error);
 assert.equal(out.data,undefined);
 assert.equal(out.sources.at(-1).status,'unavailable');
});
test('unassigned offers cannot inherit ownership across firms',()=>{
 const u={role:'User',modules:'AI Assistant, Crr, Nbd Enquiry, Offer Fms',firms:'RKL, PURAB',salesPerson:'Sam'};
 const d=app({Crr:[crr('A')],'Offer Fms':[offer('A','Q1',{2:'PURAB',32:''}),offer('A','Q2',{32:''})]},[],u).run().data;
 assert.equal(d.diagnostics.offers.unmatched,0);
 assert.equal(d.diagnostics.offers.linked_enquiries,1);
});
test('a missing offer number cannot count as verified absence of an offer',()=>{
 const d=app({Crr:[crr('A')],'Offer Fms':[offer('A','')]}).run().data;
 assert.equal(d.offer_link_unknown,1);
 assert.equal(d.enquiries_without_linked_offer,0);
 assert.equal(d.stages.at(-2).percentage,null);
});
