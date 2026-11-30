import {React,useState,useEffect} from '../runtime.js';
import {call} from '../services/api.js';
import {Icon} from './Icon.jsx';

// Customer Visit management dashboard (read-only): planned / completed / pending / overdue visits, reports, reviews.
// Data = "Customer Visit" sheet (30 columns, see Code.gs VX_). Reviews are done in the "Visit Review" step (onReview opens it).
const C={id:1,party:2,person:3,planned:4,actual:5,delay:6,photo:7,loc:8,met:9,desig:10,req:11,factory:12,vendor:13,vdate:14,remarks:15,actual2:17,status:19,remark:20,method:21,pot:22,next:23,mobile:24,ph1:25,ph2:26,submitted:27,review:28,mgr:29};
const VIEWS=[['today','Today'],['pending','Pending'],['overdue','Overdue'],['completed','Completed'],['missing','Reports missing'],['review','Pending review'],['high','High potential'],['upcoming','Upcoming (14 days)'],['all','All']];
const STATE={done:['Completed','orderreceived'],overdue:['Overdue','ordernotreceived'],today:['Today','pending'],upcoming:['Planned','offer'],noplan:['Not planned','']};
const day=d=>d?d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'):'';
// sheet display dates: "11/28/2026 13:20:40" (US) or "28/11/2026" (typed) or ISO
function parse(s){s=String(s||'').trim();if(!s)return null;let m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);if(m)return new Date(+m[1],m[2]-1,+m[3]);
 m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);if(!m)return null;let a=+m[1],b=+m[2];return a>12?new Date(+m[3],b-1,a):new Date(+m[3],a-1,b);}
const show=d=>d?String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear():'—';
const urlOf=s=>(String(s||'').match(/https?:\/\/\S+/)||[''])[0].replace(/[,|]+$/,'');
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

function toVisit(r){const v=r.values,g=k=>String(v[C[k]]||'').trim();
 const planned=r.planned&&r.planned[5]?new Date(r.planned[5]):parse(g('planned')),actual=parse(g('actual')),today=day(new Date());
 const state=actual?'done':!planned?'noplan':day(planned)<today?'overdue':day(planned)===today?'today':'upcoming';
 const reportOk=Boolean(g('met'))&&Boolean(g('photo'))&&Boolean(g('loc'));
 return {vals:v,row:r.row,id:g('id'),party:g('party'),person:g('person'),planned,actual,delay:g('delay'),state,photo:urlOf(g('photo')),loc:g('loc'),map:urlOf(g('loc')),
  met:g('met'),desig:g('desig'),req:g('req'),factory:g('factory'),vendor:g('vendor'),vdate:g('vdate'),remarks:g('remarks'),pot:g('pot').toUpperCase(),next:parse(g('next')),
  mobile:g('mobile'),method:g('method')||(actual?'App':''),ph1:urlOf(g('ph1')),ph2:urlOf(g('ph2')),reviewed:Boolean(g('actual2')),review:g('review')||g('status'),mgr:g('mgr')||g('remark'),
  missing:Boolean(actual)&&!reportOk};}
function inView(x,k){const t=day(new Date()),in14=day(new Date(Date.now()+14*864e5));
 return k==='all'||(k==='today'?x.state==='today':k==='pending'?x.state!=='done':k==='overdue'?x.state==='overdue':k==='completed'?x.state==='done':k==='missing'?x.missing:
  k==='review'?x.state==='done'&&!x.reviewed:k==='high'?x.pot==='HIGH':k==='upcoming'?x.state!=='done'&&x.planned&&day(x.planned)>=t&&day(x.planned)<=in14:true);}

// PDF: print the given rows in a clean page (browser "Save as PDF")
function printPdf(title,rows){const f=document.createElement('iframe');f.style.cssText='position:fixed;width:0;height:0;border:0';document.body.appendChild(f);
 const head=['Visit No.','Party','Sales person','Planned','Done on','Status','Person met','Potential','Method','Next visit','Review'];
 const body=rows.map(x=>[x.id,x.party,x.person,show(x.planned),x.actual?show(x.actual):'—',STATE[x.state][0],x.met||'—',x.pot||'—',x.method||'—',show(x.next),x.reviewed?(x.review||'Reviewed'):x.state==='done'?'Pending':'—']);
 f.contentDocument.write('<html><head><title>'+esc(title)+'</title><style>body{font-family:Calibri,Arial,sans-serif;color:#111;margin:24px}h1{font-size:20px;margin:0 0 4px}p{color:#555;margin:0 0 14px;font-size:12px}table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #cfd8d3;padding:5px 6px;text-align:left;vertical-align:top}th{background:#e9f6ee}</style></head><body><h1>'+esc(title)+'</h1><p>Printed '+esc(show(new Date()))+' · '+rows.length+' visits</p><table><thead><tr>'+head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+body.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></body></html>');
 f.contentDocument.close();setTimeout(()=>{f.contentWindow.focus();f.contentWindow.print();setTimeout(()=>f.remove(),1500)},300);}

export function VisitDashboard({onReview}){
 const [rows,setRows]=useState(null),[heads,setHeads]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [view,setView]=useState('today'),[q,setQ]=useState(''),[person,setPerson]=useState(''),[pot,setPot]=useState(''),[method,setMethod]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState(''),[open,setOpen]=useState(null);
 async function load(){setBusy(true);setError('');try{const r=await call('originalList',{sheet:'Customer Visit'});setHeads(r.headers||[]);setRows((r.rows||[]).map(toVisit))}catch(e){setError(e.message)}finally{setBusy(false)}}
 useEffect(()=>{load()},[]);
 useEffect(()=>{if(!open)return;const k=e=>{if(e.key==='Escape')setOpen(null)};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k)},[open]);
 const all=rows||[],ql=q.trim().toLowerCase();
 const people=Array.from(new Set(all.map(x=>x.person).filter(Boolean))).sort();
 const methods=Array.from(new Set(all.map(x=>x.method).filter(Boolean))).sort();
 const base=all.filter(x=>(!person||x.person===person)&&(!pot||x.pot===pot)&&(!method||x.method===method)&&(!from||(x.planned&&day(x.planned)>=from))&&(!to||(x.planned&&day(x.planned)<=to))&&(!ql||[x.id,x.party,x.person,x.met,x.vendor,x.req].join(' ').toLowerCase().includes(ql)));
 const count=k=>base.filter(x=>inView(x,k)).length;
 const shown=base.filter(x=>inView(x,view)).sort((a,b)=>view==='completed'||view==='review'||view==='missing'?(b.actual||0)-(a.actual||0):(a.planned||9e15)-(b.planned||9e15));
 const label=(VIEWS.find(v=>v[0]===view)||[])[1];
 const cards=[['Total planned','all',base.length],['Completed','completed',count('completed')],['Pending','pending',count('pending')],['Overdue','overdue',count('overdue')],['Reports missing','missing',count('missing')],['Pending reviews','review',count('review')]];
 const history=open?all.filter(x=>x.party&&x.party.toLowerCase()===open.party.toLowerCase()&&x.id!==open.id).sort((a,b)=>(b.planned||0)-(a.planned||0)):[];
 const link=(u,t)=>u?<a href={u} target="_blank" rel="noreferrer" className="vlink">{t}</a>:'—';
 // all sheet columns (30), in sheet order
 const cols=Array.from({length:Math.max(heads.length,30)},(_,i)=>i);
 const cell=(x,i)=>{const raw=String(x.vals[i]??'').trim();if(!raw)return '—';
  if(i===C.id)return <b>{raw}</b>;
  if(i===C.planned)return show(x.planned);
  if(i===C.loc){const u=urlOf(raw),addr=raw.split('|')[0].replace(/https?:\/\/\S+/,'').trim();return <span className="vd-cell" title={raw}>{addr&&<span>{addr} </span>}{u&&<a href={u} target="_blank" rel="noreferrer" className="vlink">Map</a>}</span>}
  if(urlOf(raw)&&raw.indexOf(' ')<0)return link(urlOf(raw),'View');
  if(i===C.pot)return <span className={'vd-pot '+raw.toLowerCase()}>{raw.toUpperCase()}</span>;
  return raw.length>60?<span className="vd-cell" title={raw}>{raw.slice(0,58)}…</span>:raw;};
 const F=({l,children})=><div className="vd-f"><span>{l}</span><div>{children||'—'}</div></div>;
 return <section className="vd">
  <div className="pagehead"><div><h1>Visit Dashboard</h1><span className="sheetchip">Customer Visit · live data</span></div>
   <div className="headact"><button onClick={()=>printPdf('Customer visits - '+label,shown)} disabled={!shown.length}><Icon name="doc" size={15}/> PDF</button><button onClick={load} disabled={busy}><Icon name="refresh" size={15}/> {busy?'Loading…':'Refresh'}</button></div></div>
  {error&&<div className="error" role="alert">{error} <button onClick={load}>Try again</button></div>}
  <div className="cards vd-cards">{cards.map(([a,k,n])=><article key={k} className={'vd-card'+(view===k?' on':'')} role="button" tabIndex={0} onClick={()=>setView(k)} onKeyDown={e=>{if(e.key==='Enter')setView(k)}}>{a}<strong>{rows?n:'…'}</strong></article>)}</div>
  <div className="tabs vd-views" role="tablist">{VIEWS.map(([k,l])=><button key={k} role="tab" aria-selected={view===k} className={view===k?'on':''} onClick={()=>setView(k)}>{l}<span>{count(k)}</span></button>)}</div>
  <div className="toolbar">
   <input aria-label="Search visits" placeholder="Search visit, party, person met…" value={q} onChange={e=>setQ(e.target.value)}/>
   <select aria-label="Sales person" value={person} onChange={e=>setPerson(e.target.value)}><option value="">All sales persons</option>{people.map(p=><option key={p}>{p}</option>)}</select>
   <select aria-label="Sales potential" value={pot} onChange={e=>setPot(e.target.value)}><option value="">Any potential</option><option>HIGH</option><option>MEDIUM</option><option>LOW</option></select>
   <select aria-label="Reporting method" value={method} onChange={e=>setMethod(e.target.value)}><option value="">Any method</option>{methods.map(m=><option key={m}>{m}</option>)}</select>
   <label className="vd-date">From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
   <label className="vd-date">To<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
   {(q||person||pot||method||from||to)&&<button className="mini" onClick={()=>{setQ('');setPerson('');setPot('');setMethod('');setFrom('');setTo('')}}>Clear filters</button>}
  </div>
  <div className="table vd-all"><table><thead><tr><th>Action</th><th>Status</th>{cols.map(i=><th key={i}>{String(heads[i]||'').trim()||'Column '+(i+1)}</th>)}</tr></thead>
   <tbody>{shown.slice(0,300).map(x=><tr key={x.row}>
    <td className="acts"><button className="mini go" onClick={()=>setOpen(x)}>View</button></td>
    <td><span className={'clstat '+STATE[x.state][1]}>{STATE[x.state][0]}</span>{x.missing&&<span className="clstat ordernotreceived vd-miss">Report missing</span>}</td>
    {cols.map(i=><td key={i} className={i===C.planned&&x.state==='overdue'?'late':''}>{cell(x,i)}</td>)}</tr>)}</tbody></table>
   {!shown.length&&<p className="empty">{busy||!rows?'Loading…':'No visits to show'}</p>}{shown.length>300&&<p className="empty">Showing first 300 of {shown.length} - use the filters.</p>}</div>
  {open&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setOpen(null)}}><form className="modal vd-modal" role="dialog" aria-modal="true" aria-label={'Visit '+open.id} onSubmit={e=>e.preventDefault()}>
   <div className="formhead"><h2>{open.id} · {open.party}</h2><button type="button" className="x" aria-label="Close" onClick={()=>setOpen(null)}><Icon name="close" size={16}/></button></div>
   <div className="vd-grid">
    <F l="Sales person">{open.person}</F><F l="Status"><span className={'clstat '+STATE[open.state][1]}>{STATE[open.state][0]}</span></F>
    <F l="Planned date">{show(open.planned)}</F><F l="Done on">{open.actual?show(open.actual):''}</F>
    <F l="Delay">{open.delay}</F><F l="Visit date">{open.vdate}</F>
    <F l="Location">{open.map?<a href={open.map} target="_blank" rel="noreferrer" className="vlink"><Icon name="right" size={12}/> Open in Google Maps</a>:open.loc}</F>
    <F l="Gate pass photo">{link(open.photo,'View photo')}</F>
    <F l="Visit report">{open.ph1||open.ph2?<>{link(open.ph1,'Page 1')} {open.ph2&&<> · {link(open.ph2,'Page 2')}</>}</>:open.method}</F><F l="Reporting method">{open.method}</F>
    <F l="Person met">{open.met}{open.desig?' ('+open.desig+')':''}</F><F l="Customer mobile">{open.mobile}</F>
    <F l="Sales potential">{open.pot?<span className={'vd-pot '+open.pot.toLowerCase()}>{open.pot}</span>:''}</F><F l="Next visit date">{open.next?show(open.next):''}</F>
   </div>
   <div className="vd-long"><F l="Upcoming requirements">{open.req}</F><F l="Factory condition">{open.factory}</F><F l="Existing vendor">{open.vendor}</F><F l="Remarks">{open.remarks}</F>
    <F l="Manager review">{open.reviewed?(open.review||'Reviewed')+(open.mgr?' - '+open.mgr:''):open.state==='done'?'Pending review':''}</F></div>
   {history.length>0&&<><h3 className="vd-h">Visit history · {open.party}</h3><div className="table"><table><thead><tr><th>Visit No.</th><th>Planned</th><th>Status</th><th>Person met</th><th>Potential</th></tr></thead><tbody>{history.slice(0,20).map(h=><tr key={h.row}><td>{h.id}</td><td>{show(h.planned)}</td><td><span className={'clstat '+STATE[h.state][1]}>{STATE[h.state][0]}</span></td><td>{h.met||'—'}</td><td>{h.pot||'—'}</td></tr>)}</tbody></table></div></>}
   {onReview&&open.state==='done'&&<div className="vd-actions"><button type="button" className="primary" onClick={()=>{const id=open.id;setOpen(null);onReview(id)}}><Icon name="edit" size={14}/> {open.reviewed?'Open in Visit Review':'Review this visit'}</button></div>}
  </form></div>}
 </section>
}
