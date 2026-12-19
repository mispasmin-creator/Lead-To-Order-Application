import {React,useState,useEffect,useMemo} from '../runtime.js';
import {ProfileChip} from './ProfileChip.jsx';
import {Icon} from './Icon.jsx';
import {flowData,Conversion,Sankey,Trend} from './FlowCharts.jsx';
import {Pipeline,TaskDonut,Ageing,DeptStack,LeadSources} from './DashCharts.jsx';
import {RANGES,rangeStart,inRange,personCol} from './DashReports.jsx';
import {call,lastList,isDemoMode} from '../services/api.js';
import {MailReport} from './MailReport.jsx';
import {NextActions} from './NextActions.jsx';
import {Scorecard,Coverage} from './DashTeam.jsx';
import {makeCanon} from './WeeklyReport.jsx';
import schema from '../originalSchema.json';
const lc=(r,c)=>String(r.values[c-1]||'').trim().toLowerCase();const closedT=(r,t)=>lc(r,t.enquiry)==='yes'||lc(r,t.action)==='cancel';
const pending=(r,s)=>s.call&&s.call.status&&r.follow?r.follow.open:s.tracker?Boolean(r.values[s.tracker.after-1])&&!closedT(r,s.tracker):Boolean(r.values[s.planned-1]&&(s.call&&s.call.status?!(s.call.closeOn||['no','order received']).includes(String(r.values[s.call.status-1]||'').trim().toLowerCase()):!r.values[s.actual-1]));
const complete=(r,s)=>s.call&&s.call.status&&r.follow?r.follow.closed:s.tracker?closedT(r,s.tracker):s.call&&s.call.status?(s.call.closeOn||['no','order received']).includes(String(r.values[s.call.status-1]||'').trim().toLowerCase()):Boolean(r.values[s.actual-1]);
// overdue = due date before today (a step due today is "due today", not overdue)
const today0=()=>{const d=new Date();d.setHours(0,0,0,0);return d.getTime()};
const overdue=(r,s)=>pending(r,s)&&(s.tracker?Date.parse(r.values[s.tracker.next-1])<today0():Boolean(r.planned?.[s.planned])&&Date.parse(r.planned[s.planned])<today0());
const LABEL={Lead:'Leads','Crr':'CRR enquiries','Nbd Enquiry':'NBD enquiries','Offer Fms':'Offers','Customer Kyc':'Customers (KYC)','Customer Visit':'Marketing visits',Campaign:'Campaigns','Shutdown Inspection':'Shutdown inspections','Running Kiln Inspection':'Kiln inspections','Followup for Shutdown':'Shutdown follow-ups','Order Not Received':'Lost orders','Complaint Tracker':'Complaints','Field Visit':'Field visits'};
const ICON={Lead:'user','Crr':'doc','Nbd Enquiry':'mail','Offer Fms':'tag','Customer Kyc':'id','Customer Visit':'truck',Campaign:'flame','Shutdown Inspection':'search','Running Kiln Inspection':'factory','Followup for Shutdown':'clock','Order Not Received':'alert','Complaint Tracker':'chat','Field Visit':'pin'};
const partyOf=cfg=>{const i=cfg.headers.findIndex(h=>/party name|name of (the )?company|party names|customer name/i.test(h||''));return i<0?null:i+1};
// due time of a pending step (tracker = next call date, else planned date)
const dueAt=(r,s)=>{const t=s.tracker?Date.parse(r.values[s.tracker.next-1]):Date.parse(r.planned?.[s.planned]||r.values[s.planned-1]);return isNaN(t)?null:t};
function snapshot(names,results){
 const data={},cached=[],failed=[],actions=[],blocked=[];
 names.forEach((name,i)=>{
  const result=results?.[i];
  if(result?.status==='fulfilled'){
   data[name]=result.value.rows;
   if(result.value.nextActions)actions.push(result.value.nextActions);
   return;
  }
  if(results)failed.push(name);
  if(result?.reason?.firmBlocked){blocked.push(name);return}
  const last=lastList(name);
  if(last){
   data[name]=last.rows;
   cached.push(name+' ('+new Date(last.syncedAt).toLocaleString('en-IN')+')');
  }
 });
 return {data,cached,failed,actions,blocked,loading:!results};
}
export function Dashboard({goTo,only,userName,onData,user,onLogout}){
 const requested=only||Object.keys(schema),demo=isDemoMode();
 const [{data,cached,failed,actions,blocked,loading},setView]=useState(()=>snapshot(requested));
 const [firm,setFirm]=useState('All firms'),[range,setRange]=useState('all'),[person,setPerson]=useState('All sales persons');
 const NAMES=Object.keys(data),wait=!NAMES.length||demo;
 const status=demo?'Demo mode (offline)':!requested.length?'No modules assigned':loading?'Checking connection…':
  failed.length===requested.length?'Connection Failed':failed.length?'Partial connection':'Connected';
 async function load(){
  if(demo||!requested.length)return;
  setView(snapshot(requested));
  const results=await Promise.allSettled(requested.map(sheet=>call('originalList',{sheet,nextActions:true},{fresh:true})));
  setView(snapshot(requested,results));
  results.forEach((r,i)=>{if(r.status==='fulfilled')onData?.(requested[i],r.value.rows)});
 }
 useEffect(()=>{load()},[]);
 const firms=useMemo(()=>Array.from(new Set(Object.entries(data).flatMap(([n,rows])=>schema[n].firmColumn?rows.map(r=>r.values[schema[n].firmColumn-1]):[]).filter(Boolean))).sort(),[data]);
 const personOf=(n,r)=>{const pc=personCol(schema[n]);return pc?String(r.values[pc-1]||'').trim():''};
 const canon=useMemo(()=>makeCanon(NAMES.flatMap(n=>(data[n]||[]).map(r=>personOf(n,r)))),[data]);
 const persons=useMemo(()=>Array.from(new Set(NAMES.flatMap(n=>(data[n]||[]).map(r=>canon(personOf(n,r)))).filter(Boolean))).sort(),[data]);
 const firmOk=(n,r)=>{const cfg=schema[n];return !cfg.firmColumn||firm==='All firms'||r.values[cfg.firmColumn-1]===firm};
 const mine=(n,r)=>person==='All sales persons'||canon(personOf(n,r))===person;
 const keep=(n,r)=>firmOk(n,r)&&mine(n,r);
 const rep=useMemo(()=>{const start=rangeStart(range);
  const sheets=[];let P=0,C=0,O=0,T=0;
  NAMES.forEach(n=>{
   const cfg=schema[n],all=data[n]||[];
   const rows=all.filter(r=>keep(n,r)&&inRange(cfg,r,start));
   let p=0,c=0,o=0;
   cfg.stages.forEach((s,i)=>{if(!s.actual&&!s.tracker)return;const sp=rows.filter(r=>pending(r,s)).length,sc=rows.filter(r=>complete(r,s)).length,so=rows.filter(r=>overdue(r,s)).length;p+=sp;c+=sc;o+=so});
   sheets.push({name:n,group:cfg.group,total:rows.length,pending:p,completed:c,overdue:o,rows});T+=rows.length;P+=p;C+=c;O+=o;
  });
  return {sheets,T,P,C,O};
 },[data,firm,person,range]);
 const {sheets,T,P,C,O}=rep;
 const rowsOf=n=>(sheets.find(x=>x.name===n)||{rows:[]}).rows;
 const flow=useMemo(()=>{
  const start=rangeStart(range);
  return flowData(n=>data[n]||[],(n,r)=>keep(n,r)&&inRange(schema[n],r,start));
 },[data,firm,person,range]);
 const trk=P+C||1,pct=Math.round(C/trk*100);
 // ---- action lists: every pending step with its due date (overdue = before today, due today = today)
 const work=useMemo(()=>{const t0=new Date();t0.setHours(0,0,0,0);const T0=t0.getTime(),T1=T0+864e5,out=[];
  sheets.forEach(sh=>{const cfg=schema[sh.name],pc=partyOf(cfg),sc=personCol(cfg);cfg.stages.forEach((s,i)=>{if(!s.actual&&!s.tracker)return;sh.rows.forEach(r=>{if(!pending(r,s))return;const d=dueAt(r,s);if(d===null||d>=T1)return;
   out.push({sheet:sh.name,i,stage:s.name,id:r.values[cfg.id-1],party:pc?r.values[pc-1]:'',person:sc?r.values[sc-1]:'',due:d,late:d<T0?Math.floor((T0-d)/864e5)+1:0});})});});
  const late=out.filter(x=>x.late).sort((a,b)=>b.late-a.late),today=out.filter(x=>!x.late);return {late,today};},[sheets]);
 const pctOver=P?Math.round(O/P*100):0;
 const kpis=[
  {k:'Total records',v:T,s:NAMES.length+' modules',t:'g',ic:'dashboard'},
  {k:'Pending tasks',v:P,s:'Awaiting action',t:'a',ic:'clock',bar:trk?P/trk:0},
  {k:'Due today',v:work.today.length,s:'To be done today',t:'b',ic:'flame',go:'today'},
  {k:'Overdue',v:O,s:pctOver+'% of pending',t:'r',ic:'alert',bar:P?O/P:0,go:'late'},
  {k:'Completed',v:C,s:pct+'% completion rate',t:'g',ic:'check',bar:pct/100}];
 const team=useMemo(()=>{const start=rangeStart(range),rows={},ranged={};Object.keys(data).forEach(n=>{rows[n]=data[n].filter(r=>firmOk(n,r));ranged[n]=rows[n].filter(r=>inRange(schema[n],r,start))});return {rows,ranged,since:start}},[data,firm,range]);
 const lateSteps=(n,r)=>schema[n].stages.filter(s=>(s.actual||s.tracker)&&overdue(r,s)).length;
 const hr=new Date().getHours(),greet=hr<12?'Good morning':hr<17?'Good afternoon':'Good evening';
 const [list,setList]=useState('late');
 const items=work[list]||[];
 const open=x=>goTo(x.sheet,x.i,x.id);
 return <section className="dash dash2">
  <div className="pagehead"><div><h1>{greet}{userName?', '+userName:''} 👋</h1><span className="d-sub">{new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})} · {range==='all'?'All time':RANGES.find(x=>x[0]===range)[1]}{person!=='All sales persons'?' · '+person:''}{firm!=='All firms'?' · '+firm:''} · <span role="status">{status==='Connected'&&<i className="d-livedot"/>}{status}</span></span></div>
   <div className="headact"><select aria-label="Date range" value={range} onChange={e=>setRange(e.target.value)}>{RANGES.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>{persons.length>0&&<select aria-label="Sales person" value={person} onChange={e=>setPerson(e.target.value)}>{['All sales persons',...persons].map(p=><option key={p}>{p}</option>)}</select>}{firms.length>0&&<select aria-label="Firm" value={firm} onChange={e=>setFirm(e.target.value)}>{['All firms',...firms].map(f=><option key={f}>{f}</option>)}</select>}<button onClick={load} disabled={loading}>{loading&&!demo&&requested.length>0?'Loading…':<><Icon name="refresh" size={15}/> Refresh</>}</button>{user&&<ProfileChip user={user} onLogout={onLogout}/>}</div></div>
  {failed.length>0&&<div className="error" role="alert">Unavailable modules: {failed.join(', ')}. {NAMES.length>0?'Totals cover displayed data only.':'No verified data available.'}</div>}
  {blocked.length>0&&<div className="warnmsg" role="alert">Firm ownership unverified for {blocked.join(', ')}. Ask an administrator to verify the firm mapping.</div>}
  {!demo&&cached.length>0&&<p className="d-sub">Cached data - Last successful sync: {cached.join(', ')}</p>}
  {wait?<p className="empty">{demo?'Demo mode - No business data loaded.':!requested.length?'No modules assigned':loading?'Loading...':'Data unavailable. Try Refresh.'}</p>:<>
  <div className="d-kpis d-kpis5">{kpis.map(x=><article key={x.k} className={'k-'+x.t+(x.go?' k-click':'')} onClick={x.go?()=>setList(x.go):undefined} role={x.go?'button':undefined} tabIndex={x.go?0:undefined}>
   <div className="k-top"><span>{x.k}</span><i className="k-ic"><Icon name={x.ic} size={17}/></i></div><strong>{x.v}</strong><small>{x.s}</small>{x.bar!==undefined&&<div className="k-bar"><div style={{width:Math.min(100,Math.round(x.bar*100))+'%'}}/></div>}</article>)}</div>

   <NextActions batches={actions} failed={failed} loading={loading} goTo={goTo}/>
   <h2 className="d-title">Today's work</h2>
   <div className="d-card d-focus"><div className="d-fh"><div><h3>Today's focus</h3><p>Oldest pending work first · click a row to open the record</p></div>
    <div className="d-seg"><button className={list==='late'?'on r':''} onClick={()=>setList('late')}>Overdue <b>{work.late.length}</b></button><button className={list==='today'?'on b':''} onClick={()=>setList('today')}>Due today <b>{work.today.length}</b></button></div></div>
    {items.length?<div className="d-flist">{items.slice(0,12).map((x,k)=><button key={k} className="d-fitem" onClick={()=>open(x)}>
     <span className="d-fic"><Icon name={ICON[x.sheet]} size={15}/></span>
     <div className="d-fmain"><b>{x.party||x.id}</b><small><span className="d-fid">{x.id}</span> · {LABEL[x.sheet]} → {x.stage}{x.person?' · '+x.person:''}</small></div>
     {x.late?<span className="pill r">{x.late} {x.late===1?'day':'days'} late</span>:<span className="pill b">Today</span>}<Icon name="right" size={15} className="d-go"/></button>)}
     {items.length>12&&<p className="d-more">+{items.length-12} more</p>}</div>
    :<div className="d-allgood"><Icon name="check" size={22}/><b>{list==='late'?'No overdue work':'Nothing due today'}</b><span>{failed.length||loading?'Based on displayed modules':'All caught up! 🎉'}</span></div>}</div>
   {NAMES.length===requested.length&&<>
   <h2 className="d-title">Team</h2>
   <div className="d-card"><h3>Sales person scorecard</h3><p>Click a name to filter the whole dashboard · visits today and overdue are as of now, the rest follow the date range</p>{<Scorecard {...team} canon={canon} personOf={personOf} isOverdue={lateSteps} person={person} onPick={p=>setPerson(p||'All sales persons')}/>}</div>
   {data['Customer Kyc']&&data['Customer Visit']&&<Coverage kyc={rowsOf('Customer Kyc')} visits={(data['Customer Visit']||[]).filter(r=>mine('Customer Visit',r))} canon={canon} onOpen={id=>goTo('Customer Kyc',0,id)}/>}

   <h2 className="d-title">Conversion</h2><Conversion f={flow}/>

   <h2 className="d-title">Sales graphs</h2>
   <div className="d-card"><h3>Enquiry outcomes</h3><p>CRM status includes parallel orders. Lead origin and confirmed order links are unavailable. {flow.excluded>0&&`Excluded missing or conflicting identities: ${flow.excluded}.`}</p><Sankey f={flow}/></div>
   <div className="d-pair">
    <div className="d-card"><h3>Sales pipeline</h3><p>How many records are at each point</p>{<Pipeline f={flow}/>}</div>
    <div className="d-card"><h3>New entries per month</h3><p>Last 6 months</p>{<Trend rowsOf={rowsOf}/>}</div>
    <div className="d-card"><h3>Lead sources</h3><p>Where the leads came from</p>{<LeadSources rows={rowsOf('Lead')}/>}</div>
    <div className="d-card"><h3>Task status</h3><p>All tracked steps · hover for the share</p>{<TaskDonut done={C} onTime={Math.max(0,P-O)} late={O}/>}</div>
    <div className="d-card"><h3>How old is the overdue work?</h3><p>Overdue tasks by number of days late</p>{<Ageing late={work.late}/>}</div>
    <div className="d-card"><h3>Pending work by department</h3><p>Open tasks, split into on time and overdue</p>{<DeptStack sheets={sheets}/>}</div>
   </div>

   </>}
   <MailReport/>
  </>}

 </section>
}
