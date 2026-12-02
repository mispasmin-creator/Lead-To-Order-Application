import {React,useState,useEffect,useMemo} from '../runtime.js';
import {ProfileChip} from './ProfileChip.jsx';
import {Icon} from './Icon.jsx';
import {flowData,Sankey,Conversion,Trend} from './FlowCharts.jsx';
import {SalesReport,RANGES,rangeStart,inRange,personCol} from './DashReports.jsx';
import {call} from '../services/api.js';
import {Goals} from './Goals.jsx';
import schema from '../originalSchema.json';
const now=()=>Date.now();
const lc=(r,c)=>String(r.values[c-1]||'').trim().toLowerCase();const closedT=(r,t)=>lc(r,t.enquiry)==='yes'||lc(r,t.action)==='cancel';
const pending=(r,s)=>s.tracker?Boolean(r.values[s.tracker.after-1])&&!closedT(r,s.tracker):Boolean(r.values[s.planned-1]&&(s.call&&s.call.status?!(s.call.closeOn||['no','order received']).includes(String(r.values[s.call.status-1]||'').trim().toLowerCase()):!r.values[s.actual-1]));
const complete=(r,s)=>s.tracker?closedT(r,s.tracker):s.call&&s.call.status?(s.call.closeOn||['no','order received']).includes(String(r.values[s.call.status-1]||'').trim().toLowerCase()):Boolean(r.values[s.actual-1]);
// overdue = due date before today (a step due today is "due today", not overdue)
const today0=()=>{const d=new Date();d.setHours(0,0,0,0);return d.getTime()};
const overdue=(r,s)=>pending(r,s)&&(s.tracker?Date.parse(r.values[s.tracker.next-1])<today0():Boolean(r.planned?.[s.planned])&&Date.parse(r.planned[s.planned])<today0());
const LABEL={Lead:'Leads','Crr':'CRR enquiries','Nbd Enquiry':'NBD enquiries','Offer Fms':'Offers','Nbd Call Tracker':'Calls','Customer Kyc':'Customers (KYC)','Customer Visit':'Marketing visits',Campaign:'Campaigns','Shutdown Inspection':'Shutdown inspections','Running Kiln Inspection':'Kiln inspections','Followup for Shutdown':'Shutdown follow-ups','Order Not Received':'Lost orders','Complaint Tracker':'Complaints','Field Visit':'Field visits'};
const ICON={Lead:'user','Crr':'doc','Nbd Enquiry':'mail','Offer Fms':'tag','Nbd Call Tracker':'phone','Customer Kyc':'id','Customer Visit':'truck',Campaign:'flame','Shutdown Inspection':'search','Running Kiln Inspection':'factory','Followup for Shutdown':'clock','Order Not Received':'alert','Complaint Tracker':'chat','Field Visit':'pin'};
const FIRM_COLS_ALL=['Lead','Crr','Nbd Enquiry','Offer Fms','Nbd Call Tracker','Order Not Received','Complaint Tracker','Field Visit'];
const partyOf=cfg=>{const i=cfg.headers.findIndex(h=>/party name|name of (the )?company|party names/i.test(h||''));return i<0?null:i+1};
// due time of a pending step (tracker = next call date, else planned date)
const dueAt=(r,s)=>{const t=s.tracker?Date.parse(r.values[s.tracker.next-1]):Date.parse(r.planned?.[s.planned]||r.values[s.planned-1]);return isNaN(t)?null:t};
const ago=t=>{const d=Math.floor((Date.now()-t)/864e5);return d<=0?'Today':d===1?'Yesterday':d<30?d+' days ago':new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short'})};
function Bar({label,value,max,color}){return <div className="d-bar"><span>{label}</span><div className="d-bg"><div style={{width:(max?value/max*100:0)+'%',background:color}}/></div><b>{value}</b></div>}
export function Dashboard({goTo,only,userName,onData,user,onLogout}){
 const NAMES=only||Object.keys(schema);const FIRM_COLS=FIRM_COLS_ALL.filter(n=>NAMES.includes(n));
 const [data,setData]=useState({}),[errors,setErrors]=useState({}),[loading,setLoading]=useState(true),[firm,setFirm]=useState('All firms'),[range,setRange]=useState('all'),[person,setPerson]=useState('All sales persons');
 async function load(){setLoading(true);const names=NAMES;const res=await Promise.allSettled(names.map(n=>call('originalList',{sheet:n})));const d={},e={};res.forEach((r,i)=>{if(r.status==='fulfilled')d[names[i]]=r.value?.rows||[];else e[names[i]]=r.reason?.message||'Failed'});setData(d);setErrors(e);setLoading(false);if(onData)Object.keys(d).forEach(n=>onData(n,d[n]))}
 useEffect(()=>{load()},[]);
 const firms=useMemo(()=>Array.from(new Set(Object.entries(data).flatMap(([n,rows])=>schema[n].firmColumn?rows.map(r=>r.values[schema[n].firmColumn-1]):[]).filter(Boolean))).sort(),[data]);
 const persons=useMemo(()=>Array.from(new Set(NAMES.flatMap(n=>{const pc=personCol(schema[n]);return pc?(data[n]||[]).map(r=>String(r.values[pc-1]||'').trim()):[]}).filter(Boolean))).sort(),[data]);
 const keep=(n,r)=>{const cfg=schema[n];if(cfg.firmColumn&&firm!=='All firms'&&r.values[cfg.firmColumn-1]!==firm)return false;if(person!=='All sales persons'){const pc=personCol(cfg);if(!pc||String(r.values[pc-1]||'').trim()!==person)return false}return true};
 const rep=useMemo(()=>{const start=rangeStart(range);
  const sheets=[],stages=[];let P=0,C=0,O=0,T=0;
  NAMES.forEach(n=>{
   const cfg=schema[n],all=data[n]||[];
   const rows=all.filter(r=>keep(n,r)&&inRange(cfg,r,start));
   let p=0,c=0,o=0;
   cfg.stages.forEach((s,i)=>{if(!s.actual&&!s.tracker)return;const sp=rows.filter(r=>pending(r,s)).length,sc=rows.filter(r=>complete(r,s)).length,so=rows.filter(r=>overdue(r,s)).length;p+=sp;c+=sc;o+=so;stages.push({sheet:n,group:cfg.group,stage:s.name,i,pending:sp,completed:sc,overdue:so})});
   sheets.push({name:n,group:cfg.group,total:rows.length,pending:p,completed:c,overdue:o,rows});T+=rows.length;P+=p;C+=c;O+=o;
  });
  const groups={};sheets.forEach(s=>{const g=groups[s.group]||(groups[s.group]={name:s.group,total:0,pending:0,overdue:0});g.total+=s.total;g.pending+=s.pending;g.overdue+=s.overdue});
  const byFirm={};NAMES.forEach(n=>{const cfg=schema[n];if(!cfg.firmColumn)return;(data[n]||[]).filter(r=>keep(n,r)&&inRange(cfg,r,start)).forEach(r=>{const f=r.values[cfg.firmColumn-1]||'—';(byFirm[f]||(byFirm[f]={}))[n]=(byFirm[f][n]||0)+1})});
  const recent=sheets.flatMap(s=>{const cfg=schema[s.name];return s.rows.slice(-4).map(r=>({sheet:s.name,id:r.values[cfg.id-1],ts:cfg.timestamp?r.values[cfg.timestamp-1]:''}))}).sort((a,b)=>String(b.ts).localeCompare(String(a.ts))).slice(0,10);
  return {sheets,stages,groups:Object.values(groups).sort((a,b)=>b.pending-a.pending),byFirm,recent,T,P,C,O};
 },[data,firm,person,range]);
 const {sheets,stages,groups,byFirm,recent,T,P,C,O}=rep;
 const rowsOf=n=>(sheets.find(x=>x.name===n)||{rows:[]}).rows;const flow=flowData(rowsOf);
 const trk=P+C||1,maxSheet=Math.max(1,...sheets.map(s=>s.total)),maxG=Math.max(1,...groups.map(g=>g.pending)),pct=Math.round(C/trk*100);
 const onTime=Math.max(0,P-O),cC=C/trk*100,cP=onTime/trk*100;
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
 const hr=new Date().getHours(),greet=hr<12?'Good morning':hr<17?'Good afternoon':'Good evening';
 const [tab,setTab]=useState('overview'),[list,setList]=useState('late'),[allStages,setAllStages]=useState(false);
 const TABS=[['overview','Overview'],['team','Sales team'],['modules','Modules'],['reports','Reports']];
 const items=work[list]||[];
 const stageRows=[...stages].filter(s=>allStages||s.pending+s.overdue>0).sort((a,b)=>b.overdue-a.overdue||b.pending-a.pending);
 const open=x=>goTo(x.sheet,x.i,x.id);
 const recentList=sheets.flatMap(s=>{const cfg=schema[s.name],pc=partyOf(cfg);return s.rows.map(r=>({sheet:s.name,id:r.values[cfg.id-1],party:pc?r.values[pc-1]:'',t:cfg.timestamp?Date.parse(r.values[cfg.timestamp-1]):NaN}))}).filter(x=>!isNaN(x.t)).sort((a,b)=>b.t-a.t).slice(0,10);
 return <section className="dash dash2">
  <div className="pagehead"><div><h1>{greet}{userName?', '+userName:''} 👋</h1><span className="d-sub">{new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})} · {range==='all'?'All time':RANGES.find(x=>x[0]===range)[1]}{person!=='All sales persons'?' · '+person:''}{firm!=='All firms'?' · '+firm:''} · <i className="d-livedot"/>live</span></div>
   <div className="headact"><select aria-label="Date range" value={range} onChange={e=>setRange(e.target.value)}>{RANGES.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>{persons.length>0&&<select aria-label="Sales person" value={person} onChange={e=>setPerson(e.target.value)}>{['All sales persons',...persons].map(p=><option key={p}>{p}</option>)}</select>}{firms.length>0&&<select aria-label="Firm" value={firm} onChange={e=>setFirm(e.target.value)}>{['All firms',...firms].map(f=><option key={f}>{f}</option>)}</select>}<button onClick={load} disabled={loading}>{loading?'Loading…':<><Icon name="refresh" size={15}/> Refresh</>}</button>{user&&<ProfileChip user={user} onLogout={onLogout}/>}</div></div>
  {Object.keys(errors).length>0&&<div className="error" role="alert">Could not load: {Object.entries(errors).map(([n,m])=>n+' ('+m+')').join(', ')}</div>}
  <div className="d-kpis d-kpis5">{kpis.map(x=><article key={x.k} className={'k-'+x.t+(x.go?' k-click':'')} onClick={x.go?()=>{setTab('overview');setList(x.go)}:undefined} role={x.go?'button':undefined} tabIndex={x.go?0:undefined}>
   <div className="k-top"><span>{x.k}</span><i className="k-ic"><Icon name={x.ic} size={17}/></i></div><strong>{loading?'…':x.v}</strong><small>{x.s}</small>{x.bar!==undefined&&!loading&&<div className="k-bar"><div style={{width:Math.min(100,Math.round(x.bar*100))+'%'}}/></div>}</article>)}</div>
  <div className="d-tabs" role="tablist">{TABS.map(([k,l])=><button key={k} role="tab" aria-selected={tab===k} className={tab===k?'on':''} onClick={()=>setTab(k)}>{l}{k==='overview'&&work.late.length>0&&<em>{work.late.length}</em>}</button>)}</div>

  {tab==='overview'&&<>
   {!loading&&<Goals rowsOf={n=>(data[n]||[]).filter(r=>keep(n,r))} names={NAMES} filtered={person!=='All sales persons'||firm!=='All firms'}/>}
   <div className="d-card d-focus"><div className="d-fh"><div><h3>Today's focus</h3><p>Oldest pending work first · click a row to open the record</p></div>
    <div className="d-seg"><button className={list==='late'?'on r':''} onClick={()=>setList('late')}>Overdue <b>{work.late.length}</b></button><button className={list==='today'?'on b':''} onClick={()=>setList('today')}>Due today <b>{work.today.length}</b></button></div></div>
    {loading?<p className="empty">Loading…</p>:items.length?<div className="d-flist">{items.slice(0,12).map((x,k)=><button key={k} className="d-fitem" onClick={()=>open(x)}>
     <span className="d-fic"><Icon name={ICON[x.sheet]} size={15}/></span>
     <div className="d-fmain"><b>{x.party||x.id}</b><small><span className="d-fid">{x.id}</span> · {LABEL[x.sheet]} → {x.stage}{x.person?' · '+x.person:''}</small></div>
     {x.late?<span className="pill r">{x.late} {x.late===1?'day':'days'} late</span>:<span className="pill b">Today</span>}<Icon name="right" size={15} className="d-go"/></button>)}
     {items.length>12&&<p className="d-more">+{items.length-12} more · see the Reports tab for the stage-wise view</p>}</div>
    :<div className="d-allgood"><Icon name="check" size={22}/><b>{list==='late'?'No overdue work':'Nothing due today'}</b><span>All caught up! 🎉</span></div>}</div>
   <h2 className="d-title">Conversion</h2>{!loading&&<Conversion f={flow}/>}
   <div className="d-pair"><div className="d-card d-small"><h3>Data movement</h3><p>Leads → enquiries → orders. Hover a band for its count.</p>{loading?<p className="empty">Loading…</p>:<Sankey f={flow}/>}</div><div className="d-card d-small"><h3>New entries per month</h3><p>Last 6 months</p>{!loading&&<Trend rowsOf={rowsOf}/>}</div></div>
   <div className="d-grid">
    <div className="d-card"><h3>Task status</h3><p>All tracked stages</p><div className="d-donutw"><div className="d-donut" style={{background:C+P?`conic-gradient(#2fa26c 0 ${cC}%,#e5a93c ${cC}% ${cC+cP}%,#e0566a ${cC+cP}% 100%)`:'#e4efe8'}}><div><b>{C+P}</b><small>tasks</small></div></div><ul><li><i style={{background:'#2fa26c'}}/>Completed<b>{C}</b></li><li><i style={{background:'#e5a93c'}}/>Pending on time<b>{onTime}</b></li><li><i style={{background:'#e0566a'}}/>Overdue<b>{O}</b></li></ul></div></div>
    <div className="d-card"><h3>Pending by department</h3><p>Open work per group · orange = has overdue items</p>{groups.map(g=><Bar key={g.name} label={g.name} value={g.pending} max={maxG} color={g.overdue?'linear-gradient(90deg,#f0b35a,#e5a93c)':'linear-gradient(90deg,#6fd3a1,#2fa26c)'}/>)}</div>
   </div></>}

  {tab==='team'&&<><h2 className="d-title">Sales person report</h2>{!loading&&<SalesReport rowsBy={rep.sheets.reduce((o,x)=>(o[x.name]=x.rows,o),{})}/>}
   {Object.keys(byFirm).length>0&&FIRM_COLS.length>0&&<><h2 className="d-title">Firm-wise report</h2><div className="table"><table><thead><tr><th>Firm</th>{FIRM_COLS.map(n=><th key={n}>{LABEL[n]}</th>)}</tr></thead><tbody>{Object.entries(byFirm).sort().map(([f,v])=><tr key={f}><td><b>{f}</b></td>{FIRM_COLS.map(n=><td key={n}>{v[n]||0}</td>)}</tr>)}</tbody></table></div></>}</>}

  {tab==='modules'&&<>
   <div className="d-mods">{sheets.map(s=>{const t=s.pending+s.completed,p=t?Math.round(s.completed/t*100):null;return <button key={s.name} className="d-mod" onClick={()=>goTo(s.name,0)}><div className="d-mh"><span className="d-ic"><Icon name={ICON[s.name]} size={16}/></span><span>{LABEL[s.name]}</span></div><strong>{loading?'…':s.total}</strong>
    {t?<><div className="d-ms"><i className="a">{s.pending} pending</i><i className="g">{s.completed} done</i>{s.overdue>0&&<i className="r">{s.overdue} overdue</i>}</div><div className="d-mbar"><div style={{width:p+'%'}}/></div><small className="d-mp">{p}% complete</small></>:<small className="d-mp">records</small>}</button>})}</div>
   <div className="d-grid">
    <div className="d-card"><h3>Records by module</h3><p>Total entries per module</p>{sheets.map(s=><Bar key={s.name} label={LABEL[s.name]} value={s.total} max={maxSheet} color="linear-gradient(90deg,#6fd3a1,#2fa26c)"/>)}</div>
    <div className="d-card"><h3>Recent records</h3><p>Latest entries across modules</p>{recentList.length?<ul className="d-recent d-recent2">{recentList.map((r,i)=><li key={i}><button onClick={()=>goTo(r.sheet,0,r.id)}><span className="d-fic"><Icon name={ICON[r.sheet]} size={14}/></span><div><b>{r.party||r.id}</b><small>{r.id} · {LABEL[r.sheet]}</small></div><em>{ago(r.t)}</em></button></li>)}</ul>:<p className="empty">No records yet</p>}</div>
   </div></>}

  {tab==='reports'&&<><div className="d-rh"><h2 className="d-title">Stage-wise report</h2><label className="d-chk"><input type="checkbox" checked={allStages} onChange={e=>setAllStages(e.target.checked)}/>Show empty stages</label></div>
   <div className="table"><table><thead><tr><th>Department</th><th>Module</th><th>Stage</th><th>Pending</th><th>Completed</th><th>Overdue</th><th>Progress</th></tr></thead><tbody>{stageRows.map((s,k)=>{const t=s.pending+s.completed;return <tr key={k} className="d-row" onClick={()=>goTo(s.sheet,s.i)}><td>{s.group}</td><td>{LABEL[s.sheet]}</td><td><b>{s.stage}</b></td><td><span className="pill a">{s.pending}</span></td><td><span className="pill g">{s.completed}</span></td><td><span className={'pill '+(s.overdue?'r':'n')}>{s.overdue}</span></td><td><div className="d-prog"><div className="d-bg sm"><div style={{width:(t?s.completed/t*100:0)+'%',background:'#2fa26c'}}/></div><small>{t?Math.round(s.completed/t*100):0}%</small></div></td></tr>})}</tbody></table>{!stageRows.length&&<p className="empty">{loading?'Loading…':'No pending stages 🎉'}</p>}</div></>}
 </section>
}
