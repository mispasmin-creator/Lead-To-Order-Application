import {React,useState,useEffect,useMemo} from '../runtime.js';
import {Icon} from './Icon.jsx';
import {flowData,Sankey,Conversion,Trend} from './FlowCharts.jsx';
import {SalesReport,RANGES,rangeStart,inRange,personCol} from './DashReports.jsx';
import {call} from '../services/api.js';
import schema from '../originalSchema.json';
const now=()=>Date.now();
const lc=(r,c)=>String(r.values[c-1]||'').trim().toLowerCase();const closedT=(r,t)=>lc(r,t.enquiry)==='yes'||lc(r,t.action)==='cancel';
const pending=(r,s)=>s.tracker?Boolean(r.values[s.tracker.after-1])&&!closedT(r,s.tracker):Boolean(r.values[s.planned-1]&&!r.values[s.actual-1]);
const complete=(r,s)=>s.tracker?closedT(r,s.tracker):Boolean(r.values[s.actual-1]);
const overdue=(r,s)=>pending(r,s)&&(s.tracker?Date.parse(r.values[s.tracker.next-1])<now():Boolean(r.planned?.[s.planned])&&Date.parse(r.planned[s.planned])<now());
const LABEL={Lead:'Leads','Crr':'CRR enquiries','Nbd Enquiry':'NBD enquiries','Offer Fms':'Offers','Nbd Call Tracker':'Calls','Customer Kyc':'Customers (KYC)','Customer Visit':'Customer visits',Campaign:'Campaigns','Shutdown Inspection':'Shutdown inspections','Running Kiln Inspection':'Kiln inspections','Followup for Shutdown':'Shutdown follow-ups','Order Not Received':'Lost orders'};
const ICON={Lead:'user','Crr':'doc','Nbd Enquiry':'mail','Offer Fms':'tag','Nbd Call Tracker':'phone','Customer Kyc':'id','Customer Visit':'truck',Campaign:'flame','Shutdown Inspection':'search','Running Kiln Inspection':'factory','Followup for Shutdown':'clock','Order Not Received':'alert'};
const FIRM_COLS_ALL=['Lead','Crr','Nbd Enquiry','Offer Fms','Nbd Call Tracker','Order Not Received'];
function Bar({label,value,max,color}){return <div className="d-bar"><span>{label}</span><div className="d-bg"><div style={{width:(max?value/max*100:0)+'%',background:color}}/></div><b>{value}</b></div>}
export function Dashboard({goTo,only}){
 const NAMES=only||Object.keys(schema);const FIRM_COLS=FIRM_COLS_ALL.filter(n=>NAMES.includes(n));
 const [data,setData]=useState({}),[errors,setErrors]=useState({}),[loading,setLoading]=useState(true),[firm,setFirm]=useState('All firms'),[range,setRange]=useState('all'),[person,setPerson]=useState('All sales persons');
 async function load(){setLoading(true);const names=NAMES;const res=await Promise.allSettled(names.map(n=>call('originalList',{sheet:n})));const d={},e={};res.forEach((r,i)=>{if(r.status==='fulfilled')d[names[i]]=r.value?.rows||[];else e[names[i]]=r.reason?.message||'Failed'});setData(d);setErrors(e);setLoading(false)}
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
 const kpis=[['Total records',T,(NAMES.length===12?'Across all 12 modules':'Across '+NAMES.length+' modules'),'g'],['Pending tasks',P,'Waiting for action','a'],['Completed',C,pct+'% completion rate','g'],['Overdue',O,'Past planned date','r']];
 return <section className="dash">
  <div className="pagehead"><div><h1>Dashboard</h1><span className="sheetchip">{range==='all'?'All time':RANGES.find(x=>x[0]===range)[1]}{person!=='All sales persons'?' · '+person:''}{firm!=='All firms'?' · '+firm:''} · live data</span></div><div className="headact"><select aria-label="Date range" value={range} onChange={e=>setRange(e.target.value)}>{RANGES.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>{persons.length>0&&<select aria-label="Sales person" value={person} onChange={e=>setPerson(e.target.value)}>{['All sales persons',...persons].map(p=><option key={p}>{p}</option>)}</select>}{firms.length>0&&<select aria-label="Firm" value={firm} onChange={e=>setFirm(e.target.value)}>{['All firms',...firms].map(f=><option key={f}>{f}</option>)}</select>}<button onClick={load} disabled={loading}>{loading?'Loading…':<><Icon name="refresh" size={15}/> Refresh</>}</button></div></div>
  {Object.keys(errors).length>0&&<div className="error" role="alert">Could not load: {Object.entries(errors).map(([n,m])=>n+' ('+m+')').join(', ')}</div>}
  <div className="d-kpis">{kpis.map(([a,b,c,t])=><article key={a} className={'k-'+t}><span>{a}</span><strong>{loading?'…':b}</strong><small>{c}</small></article>)}</div>
  <h2 className="d-title">Conversion</h2>{!loading&&<Conversion f={flow}/>}
  <div className="d-pair"><div className="d-card d-small"><h3>Data movement</h3><p>Leads → enquiries → orders. Hover a band for its count.</p>{loading?<p className="empty">Loading…</p>:<Sankey f={flow}/>}</div><div className="d-card d-small"><h3>New entries per month</h3><p>Last 6 months</p>{!loading&&<Trend rowsOf={rowsOf}/>}</div></div>
  <h2 className="d-title">Sales person report</h2>{!loading&&<SalesReport rowsBy={rep.sheets.reduce((o,x)=>(o[x.name]=x.rows,o),{})}/>}
  <h2 className="d-title">Module reports</h2>
  <div className="d-mods">{sheets.map(s=><button key={s.name} className="d-mod" onClick={()=>goTo(s.name,0)}><div className="d-mh"><span className="d-ic"><Icon name={ICON[s.name]} size={16}/></span><span>{LABEL[s.name]}</span></div><strong>{loading?'…':s.total}</strong><div className="d-ms"><i className="a">{s.pending} pending</i><i className="g">{s.completed} done</i>{s.overdue>0&&<i className="r">{s.overdue} overdue</i>}</div></button>)}</div>
  <div className="d-grid">
   <div className="d-card"><h3>Task status</h3><p>All tracked stages</p><div className="d-donutw"><div className="d-donut" style={{background:C+P?`conic-gradient(#2fa26c 0 ${cC}%,#e5a93c ${cC}% ${cC+cP}%,#e0566a ${cC+cP}% 100%)`:'#e4efe8'}}><div><b>{C+P}</b><small>tasks</small></div></div><ul><li><i style={{background:'#2fa26c'}}/>Completed<b>{C}</b></li><li><i style={{background:'#e5a93c'}}/>Pending on time<b>{onTime}</b></li><li><i style={{background:'#e0566a'}}/>Overdue<b>{O}</b></li></ul></div></div>
   <div className="d-card"><h3>Records by module</h3><p>Total entries per module</p>{sheets.map(s=><Bar key={s.name} label={LABEL[s.name]} value={s.total} max={maxSheet} color="linear-gradient(90deg,#6fd3a1,#2fa26c)"/>)}</div>
   <div className="d-card"><h3>Pending by department</h3><p>Open work per group</p>{groups.map(g=><Bar key={g.name} label={g.name} value={g.pending} max={maxG} color={g.overdue?'linear-gradient(90deg,#f0b35a,#e5a93c)':'linear-gradient(90deg,#6fd3a1,#2fa26c)'}/>)}</div>
   <div className="d-card"><h3>Recent records</h3><p>Latest entries across modules</p>{recent.length?<ul className="d-recent">{recent.map((r,i)=><li key={i}><button onClick={()=>goTo(r.sheet,0)}><b>{r.id||'—'}</b><span>{LABEL[r.sheet]}</span><em>{r.ts||''}</em></button></li>)}</ul>:<p className="empty">No records yet</p>}</div>
  </div>
  {Object.keys(byFirm).length>0&&FIRM_COLS.length>0&&<><h2 className="d-title">Firm-wise report</h2><div className="table"><table><thead><tr><th>Firm</th>{FIRM_COLS.map(n=><th key={n}>{LABEL[n]}</th>)}</tr></thead><tbody>{Object.entries(byFirm).sort().map(([f,v])=><tr key={f}><td>{f}</td>{FIRM_COLS.map(n=><td key={n}>{v[n]||0}</td>)}</tr>)}</tbody></table></div></>}
  <h2 className="d-title">Stage-wise report</h2>
  <div className="table"><table><thead><tr><th>Department</th><th>Module</th><th>Stage</th><th>Pending</th><th>Completed</th><th>Overdue</th><th>Progress</th></tr></thead><tbody>{stages.map((s,k)=>{const t=s.pending+s.completed;return <tr key={k} className="d-row" onClick={()=>goTo(s.sheet,s.i)}><td>{s.group}</td><td>{LABEL[s.sheet]}</td><td>{s.stage}</td><td><span className="pill a">{s.pending}</span></td><td><span className="pill g">{s.completed}</span></td><td><span className={'pill '+(s.overdue?'r':'n')}>{s.overdue}</span></td><td><div className="d-bg sm"><div style={{width:(t?s.completed/t*100:0)+'%',background:'#2fa26c'}}/></div></td></tr>})}</tbody></table>{!stages.length&&<p className="empty">{loading?'Loading…':'No stage data'}</p>}</div>
 </section>
}
