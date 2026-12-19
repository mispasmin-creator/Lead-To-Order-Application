import {React,useEffect,useState} from '../runtime.js';
import {call,isDemoMode} from '../services/api.js';
import {Icon} from './Icon.jsx';
import './DailyPlan.css';

const metrics=[
 ['overdue','Overdue actions','r'],['today','Due today','b'],['hot','Active hot leads','g'],
 ['followups','Customer follow-ups','a'],['enquiries','Pending enquiries','b'],['offers','Pending offers','a'],
 ['visits','Scheduled visits','g'],['upcoming','Next 7 days','b'],['completed','Actuals today','g']
];
const levels=['Urgent','High','Normal','Low'];
const key=x=>JSON.stringify([x.module,x.firm,x.id,x.stageIndex]);

export function PlanRows({rows,viewOnly,onOpen,ranked=false}){
 return <div className="d-flist">{rows.map((x,i)=>
  <button key={key(x)} type="button" className="d-fitem" onClick={()=>onOpen(x,viewOnly)}>
   {ranked&&<span className="d-fic">{i+1}</span>}
   <span className="d-fmain">
    <b>{x.action} · {x.customer||'Customer unavailable'}</b>
    <small><span className="d-fid">{x.id}</span> · {x.module} / {x.stage} · {x.firm||'Firm unavailable'}</small>
    <small>{x.username?x.owner:'Ownership unverified'} · {x.due?'Due '+x.due:'No verified due date'}</small>
    <small>{x.reason}</small>
   </span>
   <span className={'pill '+(x.priority==='Urgent'?'r':x.priority==='High'?'b':'')}>{x.priority}</span>
   <Icon name="right" size={14}/>
  </button>)}</div>;
}

export function BriefingPreview(){
 const [state,set]=useState({});
 async function preview(){
  set({busy:true});
  try{
   if(isDemoMode())throw Error('Verified Admin login required.');
   const data=await call('briefingPreview',{});
   if(!Array.isArray(data?.results))throw Error('Preview unavailable.');
   set({data});
  }catch(e){set({error:e.message});}
 }
 const d=state.data;
 return <details className="d-card">
  <summary>WhatsApp daily briefing · Admin preview</summary>
  <p>Dry run only. No messages or delivery log entries will be created.</p>
  <button type="button" disabled={state.busy} onClick={preview}>{state.busy?'Checking plans…':'Run preview'}</button>
  {state.error&&<p role="alert">{state.error}</p>}
  {d&&<>
   <p>{d.time} IST · {d.due?'Inside':'Outside'} delivery window · {d.enabled?'Enabled':'Disabled'} · {d.name} · {d.approved?'Approval configured':'Approval unconfirmed'}</p>
   <p>Ready means no duplicate found. Delivery also requires approved settings and an active scheduler.</p>
   {!d.results.length&&<p>No recipients configured.</p>}
   {d.results.map((r,i)=><details key={i}>
    <summary>{r.username} · {r.status}</summary>
    {r.message&&<><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{r.message}</p>
     <a href={d.url} target="_blank" rel="noreferrer">View My Daily Plan</a></>}
   </details>)}
  </>}
 </details>;
}

export function DailyPlan({isAdmin,filters,setFilters,onOpen}){
 const [state,setState]=useState({}),[refresh,setRefresh]=useState(0);
 const management=isAdmin&&Boolean(filters.management);
 const reload=()=>setRefresh(x=>x+1);
 useEffect(()=>{
  let active=true;
  if(isDemoMode()){setState({error:'Daily plans require a verified login.'});return}
  setState({});
  call('dailyPlan',filters).then(plan=>{
   if(!active)return;
   if(!plan?.kpis||!plan.groups||!Array.isArray(plan.top)||plan.management!==management)throw Error(plan?.error||'No verified plan available.');
   setState({plan});
  }).catch(e=>{if(active)setState({error:e.message})});
  return ()=>{active=false};
 },[filters,refresh,management]);
 useEffect(()=>{
  window.addEventListener('focus',reload);
  return ()=>window.removeEventListener('focus',reload);
 },[]);
 const {plan,error}=state;
 const change=(name,value)=>setFilters({...filters,[name]:value});
 return <section className="dash dash2 daily-plan">
  <div className="pagehead">
   <div><h1>{management?'Team workload':'My Daily Plan'}</h1>
    <span className="d-sub">{plan?.day||'Current day'} · IST · {management?'Admin view':'Personal actions'}</span>
   </div>
   <div className="headact">
    {isAdmin&&<button onClick={()=>setFilters({management:!management})}>{management?'My Daily Plan':'Team workload'}</button>}
    <button onClick={reload}><Icon name="refresh" size={15}/> Refresh</button>
   </div>
  </div>
  {isAdmin&&<BriefingPreview/>}
  {error?<div className="error" role="alert">{error} <button onClick={()=>setFilters({management})}>Reset filters</button></div>:
   !plan?<p role="status">Checking authorized workflows…</p>:<>
    <div className="toolbar">
     <label>Due date <input aria-label="Due date" type="date" value={filters.date||''} onChange={e=>change('date',e.target.value)}/></label>
     {[['firm','Firm',plan.options.firms],['sales_person','Salesperson',plan.options.people],['module','Module',plan.options.modules],['priority','Priority',levels]].map(([name,label,options])=>
      <select key={name} aria-label={label} value={filters[name]||''} onChange={e=>change(name,e.target.value)}>
       <option value="">{label} · All</option>
       {[...new Set([...options,filters[name]])].filter(Boolean).map(v=><option key={v}>{v}</option>)}
      </select>)}
     <button className="clearf" onClick={()=>setFilters({management})}>Clear filters</button>
    </div>
    {plan.warnings.length>0&&<div className="warnmsg" role="alert">{plan.warnings.join(' ')} Counts cover verified data only.</div>}
    <div className="d-kpis plan-kpis">{metrics.map(([k,label,color])=><article key={k} className={'k-'+color}>
     <div className="k-top">{label}</div><strong>{plan.kpis[k]??'—'}</strong>
    </article>)}</div>
    <p className="d-sub">Actuals today counts stages recorded today under the current owner, regardless of due date or priority. A dash means the source is unavailable.</p>
    {management&&<div className="d-card">
     <h3>Verified workload · {plan.total} actions</h3>
     <div className="table"><table><thead><tr>{['Owner','Login','Pending','Overdue','Today','High','Unscheduled'].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{plan.workload.map(s=><tr key={JSON.stringify([s.person,s.username])}>{[s.person,s.username,s.total,s.overdue,s.today,s.high,s.unscheduled].map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody>
     </table></div>
     <details><summary>Unverified ownership · {plan.unverified.length} excluded from workload</summary>
      <PlanRows rows={plan.unverified} viewOnly onOpen={onOpen}/>
     </details>
    </div>}
    <div className="d-card"><h3>Top five actions</h3>
     <p>{management?'Select an action to view its record.':'Select an action to open its existing workflow.'}</p>
     {plan.top.length?<PlanRows rows={plan.top} ranked viewOnly={management} onOpen={onOpen}/>:
      <p className="empty">No matching actions in the verified records.</p>}
    </div>
    <h2 className="d-title">All pending actions · {plan.total}</h2>
    {Object.entries(plan.groups).map(([label,items])=><details key={label} className="d-card">
     <summary>{label} · {items.length}</summary>
     <PlanRows rows={items} viewOnly={management} onOpen={onOpen}/>
    </details>)}
   </>}
 </section>;
}
