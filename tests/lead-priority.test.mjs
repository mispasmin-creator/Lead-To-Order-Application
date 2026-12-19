import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=readFileSync(new URL('../deploy/Code.gs',import.meta.url),'utf8');
const user={role:'User',modules:'Lead, Field Visit, AI Assistant',firms:'RKL',salesPerson:'Sam'};
const lead=(extra={})=>({values:Object.assign(Array(26).fill(''),{1:'LE-1',2:'RKL',4:'Sam',5:'Alpha'},extra)});
const visit=(extra={})=>Object.assign(Array(53).fill(''),{1:'FV-1',2:'Lead',3:'LE-1',4:'RKL',5:'Alpha',6:'Sam',9:'done',11:'2026-01-08',19:'Met buyer',26:'2026-01-16',27:'Hot'},extra);
function app(rows=[],visits=[],account=user){
 const calls=[];
 const ctx={account,read:n=>{calls.push(n);return {rows:structuredClone(rows)}},
  sheet(n){
   calls.push(n);
   if(!visits)throw Error('Unavailable');
   return {getLastRow:()=>ctx.header+visits.length,getRange:()=>({getValues:()=>visits,getDisplayValues:()=>visits})};
  }};
 runInNewContext(code+`
 ME_=account;
 this.header=DIRECT_SCHEMA['Field Visit'].header;
 direct_sheet_=sheet;
 direct_list_=read;
 ss_=()=>({getSheetByName:()=>null});
 Date.now=()=>Date.parse('2026-01-10T10:00:00Z');
 const NativeDate=Date;
 Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[NativeDate.now()]))}};
 `,ctx);
 return {ctx,calls,list:()=>ctx.originalList({sheet:'Lead'}),ai:(args={})=>ctx.aiCheckedTool_('lead_priorities',args)};
}
test('UI and AI agree on six verified factors without OpenAI or order queries',()=>{
 const a=app([lead({9:'350',19:'Connected',23:'2026-01-10'})],[visit()]);
 const p=a.list().rows[0].priority;
 assert.equal(p.coverage,100);
 assert.equal(p.factors.length,6);
 assert.equal(p.score,96);
 assert.equal(p.priority,'Hot');
 assert.match(p.next,/today/);
 const answer=a.ai({priority:'Hot'});
 assert.equal(answer.data.total,1);
 assert.equal(answer.data.leads[0].score,p.score);
 assert.equal(answer.sources.length,2);
 assert.deepEqual([...new Set(a.calls)],['Lead','Field Visit']);
});
test('unknown values and missing dates do not lower the score or imply Nurture',()=>{
 const a=app([lead({9:'unknown',19:'Connected',23:'12/01/26'}),lead({1:'LE-2'})]);
 const [one,none]=a.list().rows.map(r=>r.priority);
 assert.equal(one.score,100);
 assert.equal(one.coverage,15);
 assert.equal(one.priority,'Insufficient data');
 assert.equal(none.score,null);
 assert.equal(none.coverage,0);
 assert.equal(a.ai().data.insufficient,2);
});
test('all five bands use the normalized available weights',()=>{
 const {ctx}=app();
 for(const [size,status,expected,priority] of [
  ['650','Connected',100,'Hot'],['350','Call Back Later',73,'High Priority'],
  ['200','Busy',45,'Warm'],['100','Not Reachable',23,'Low Priority'],['100','Wrong Number',10,'Nurture']
 ]){
  const p=ctx.leadPriority_(lead({9:size,19:status}),null,ctx.leadDay_('2026-01-10'));
  assert.equal(p.score,expected);
  assert.equal(p.coverage,30);
  assert.equal(p.priority,priority);
 }
});
test('closed, cancelled and converted records remain in history and never enter AI ranking',()=>{
 const rows=[{18:'Cancel'},{18:'Closed'},{20:'Yes'},{18:'Enquiry Received'},{18:'Converted'}].map((v,i)=>lead({...v,1:'L'+i}));
 const a=app([...rows,lead()],[visit({28:'Yes'})]);
 assert.ok(a.list().rows.every(r=>r.priority===null));
 assert.equal(a.ai().data.total,0);
});
test('firm, salesperson, source, party and visit ID must agree before using a visit',()=>{
 for(const extra of [{2:'Other'},{3:'LE-2'},{4:'PURAB'},{5:'Other'},{6:'Jo'},{1:''},{51:'Send Back'},{11:'2026-02-01'}]){
  const a=app([lead(),lead({1:'LE-2',2:'PURAB'}),lead({1:'LE-3',4:'Jo'})],[visit(extra)]);
  const d=a.ai().data;
  assert.equal(d.total,1);
  assert.equal(d.leads[0].coverage,0);
 }
});
test('duplicates and tied dates never pick an arbitrary visit',()=>{
 for(const [rows,visits] of [
  [[lead(),lead({4:'Jo'})],[visit()]],
  [[lead()],[visit(),visit()]],
  [[lead()],[visit(),visit({1:'FV-2',27:'Cold'})]]
 ])assert.equal(app(rows,visits).list().rows[0].priority.coverage,0);
});
test('most recent outcome wins, past shutdown dates are ignored, open visits are separate',()=>{
 const a=app([lead()],[visit(),visit({1:'FV-2',11:'2026-01-09',27:'Cold',26:'2026-01-01'}),visit({1:'FV-3',9:'',8:'2026-01-15'})]);
 const r=a.list().rows[0];
 assert.equal(r.visit.no,'FV-3');
 assert.equal(r.priority.coverage,35);
 assert.equal(r.priority.score,36);
 assert.match(r.priority.next,/scheduled/);
});
test('denied modules are not read and H08 blocks provider errors',()=>{
 const denied=app([lead()],[],{...user,modules:'AI Assistant'});
 assert.ok(denied.ai().error);
 assert.deepEqual(denied.calls,[]);
 const limited=app([lead()],[visit()],{...user,modules:'Lead, AI Assistant'});
 assert.equal(limited.ai().data.leads[0].coverage,0);
 assert.deepEqual(limited.calls,['Lead']);
 const failed=app([lead()],null);
 assert.ok(failed.list().priorityWarning);
 assert.ok(failed.ai().error);
});
test('IST day boundary and active lead ordering',()=>{
 const a=app([lead({1:'LE-2',19:'Connected'}),lead({9:'200',19:'Busy',23:'2026-01-10T18:30:00Z'})]);
 const d=a.ai().data;
 assert.equal(d.leads[0].id,'LE-1');
 assert.equal(d.leads[0].factors.find(f=>f.key==='followup').value,'2026-01-11');
 assert.equal(d.leads[1].eligible,false);
});
