import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const code=readFileSync(new URL('../deploy/Code.gs',import.meta.url),'utf8');
const grant={username:'sam',person:'Sam',number:'919999999999',verified:true,optIn:true};
const now=new Date('2026-01-10T03:30:00Z');
test('template draft matches the rendered preview, variable order and static link',()=>{
 const draft=JSON.parse(readFileSync(new URL('../docs/daily-sales-plan.template.json',import.meta.url)));
 const {ctx,cfg}=setup();
 assert.equal(draft.name,cfg.name);
 assert.equal(draft.components[0].text,runInNewContext('BRIEF_BODY_',ctx));
 assert.equal(draft.components[0].example.body_text[0].length,11);
 assert.equal(draft.components[1].buttons[0].url,cfg.url);
});
function setup(){
 const props={BRIEF_APP_URL:'https://example.org/',BRIEF_RECIPIENTS:JSON.stringify([grant])};
 const headings=['Username','Password','Name','Role','Modules','Active','Updated At','Firms','Sales Person','WhatsApp Number'];
 const login=[headings,['sam','','Sam','User','Crr','TRUE','','RKL','Sam','9999999999']];
 const rows=[],sent=[];
 const ctx={admin:{role:'Admin',active:true},Utilities:{
  formatDate:(d,tz)=>{assert.equal(tz,'Asia/Kolkata');return new Date(+d+19800000).toISOString().slice(0,16).replace('T',' ')},
  Charset:{UTF_8:1},computeHmacSha256Signature:()=>Array(32).fill(1)
 },SpreadsheetApp:{flush(){}},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})}};
 runInNewContext(code+'\nME_=admin;function current(){return ME_}function headers(){return WA_LOG_HEADERS}',ctx);
 ctx.ss_=()=>({getSheetByName:n=>({getDataRange:()=>n==='Login'?{getValues:()=>login}:{getDisplayValues:()=>[ctx.headers(),...rows]}})});
 ctx.aiProp_=k=>props[k]||'';
 ctx.waCfg_=()=>({phone:'123',token:'mock',lang:'en'});
 ctx.waTemplate_=(...args)=>{sent.push(args);return 'wamid.mock'};
 ctx.waLog_=r=>rows.push(r);
 const crr=(id,firm,person)=>({values:Object.assign(Array(65).fill(''),{1:id,2:firm,3:'Alpha',8:person,24:'2020-01-01'}),planned:{}});
 ctx.direct_list_=n=>{
  assert.equal(n,'Crr');
  return {rows:[crr('E1','RKL','Sam'),crr('E2','PURAB','Sam'),crr('E3','RKL','Other')]};
 };
 const cfg=ctx.briefConfig_();
 const run=(dry=false,date=now)=>ctx.briefRun_({...cfg,enabled:true,approved:true},dry,date);
 return {ctx,props,cfg,rows,sent,login,run};
}
test('disabled by default, approval and IST window are independent gates',()=>{
 const {ctx,cfg,run,sent}=setup();
 assert.equal(ctx.dailyBriefingTick(),undefined);
 assert.equal(ctx.briefRun_({...cfg,enabled:true},false,now),undefined);
 assert.equal(run(false,new Date(+now-60000)),undefined);
 assert.equal(run(false,new Date(+now+1800000)),undefined);
 assert.equal(sent.length,0);
});
test('admin dry run uses real personal engine, scopes, verified zeros and no writes',()=>{
 const {ctx,sent,rows}=setup();
 const d=ctx.briefingPreview({send:true,username:'other'});
 assert.equal(d.url,'https://example.org/#daily-plan');
 const r=d.results[0];
 assert.equal(r.status,'Ready');
 assert.match(r.message,/Overdue actions: 1/);
 assert.match(r.message,/Due today: 0/);
 assert.match(r.message,/Hot leads: Outside scope/);
 assert.match(r.message,/E1/);
 assert.doesNotMatch(r.message,/E2|E3|999999/);
 assert.equal(ctx.current(),ctx.admin);
 assert.equal(sent.length+rows.length,0);
 ctx.admin.role='User';
 assert.throws(()=>ctx.briefingPreview(),/Admin/);
});
test('inactive, ambiguous, reassigned or nonconsenting recipients are skipped',()=>{
 for(const mutate of [
  a=>a.login[1][5]='FALSE',a=>a.login.push([...a.login[1]]),
  a=>a.login.push(['jo','','Jo','User','Crr','TRUE','','RKL','Jo',grant.number]),
  a=>a.login[1][8]='Other',a=>a.cfg.grants[0].verified=false,
  a=>a.cfg.grants[0].optIn=false,a=>a.login[1][4]='Dashboard',
  a=>a.login[1][9]='9999999998']){
  const a=setup();mutate(a);
  assert.match(a.run(true,new Date()).results[0].status,/Skipped/);
  assert.equal(a.sent.length,0);
 }
});
test('data failure never produces a zero briefing and restores identity',()=>{
 const {ctx}=setup();
 ctx.direct_list_=()=>{throw Error('private')};
 const d=ctx.briefingPreview();
 assert.equal(d.results[0].message,undefined);
 assert.doesNotMatch(JSON.stringify(d),/private/);
 assert.equal(ctx.current(),ctx.admin);
});
function scheduled(){
 const a=setup();
 a.ctx.dailyPlan=()=>({mapped:true,day:'2026-01-10',warnings:[],top:[],kpis:{overdue:0,today:0,hot:0,visits:0,offers:0}});
 return a;
}
test('simulated acceptance reserves once and uses eleven template variables',()=>{
 const {run,sent,rows}=scheduled();
 run();run();
 assert.equal(sent.length,1);
 assert.equal(sent[0][0],grant.number);
 assert.equal(sent[0][1].length,11);
 assert.equal(sent[0][3],'daily_sales_plan_v1');
 assert.deepEqual(rows.map(r=>r[6]),['Reserved','Accepted']);
});
test('unknown outcome and unavailable log block repeat sends',()=>{
 const a=scheduled();
 let calls=0;
 a.ctx.waTemplate_=()=>{calls++;throw Error('timeout')};
 a.run();a.run();
 assert.equal(calls,1);
 assert.equal(a.rows.at(-1)[6],'Unknown');
 const b=scheduled();b.ctx.briefEvents_=()=>null;b.run();
 assert.equal(b.sent.length,0);
});
test('explicit rate limit allows one delayed retry only',()=>{
 const a=scheduled();
 let calls=0;
 a.ctx.waTemplate_=()=>{calls++;throw Error('WhatsApp error (429): rate limited')};
 a.run();a.run();
 assert.equal(calls,1);
 for(let i=0;i<2;i++){a.rows.at(-1)[7]=String(+now-1);a.run();}
 assert.equal(calls,2);
});
test('simulated signed receipts advance accepted delivery without regression',()=>{
 const a=scheduled();a.run();
 a.props.BRIEF_ENABLED='true';a.props.BRIEF_APP_SECRET='mock';
 const event=(status,signature='sha256='+'01'.repeat(32))=>a.ctx.briefReceipt_({signature,raw:JSON.stringify({
  object:'whatsapp_business_account',entry:[{changes:[{value:{metadata:{phone_number_id:'123'},statuses:[{id:'wamid.mock',status}]}}]}]
 })});
 event('read','invalid');event('delivered');event('sent');event('read');event('failed');
 assert.deepEqual(a.rows.map(r=>r[6]),['Reserved','Accepted','delivered','read']);
});
