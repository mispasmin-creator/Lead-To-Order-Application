import {React,useState,useEffect} from '../runtime.js';
import {call} from '../services/api.js';
import {Icon} from './Icon.jsx';

// Read-only view of the Sales Check List system (sales-check-list-delegation.vercel.app): checklist + delegation tasks of sales persons.
// Data comes from Code.gs checklistData. Tasks are completed in the Check List app itself.
const CK_APP='https://sales-check-list-delegation.vercel.app/';
const TABS=[['pending','Pending (overdue + today)'],['overdue','Overdue'],['today','Today'],['upcoming','Upcoming (60 days)'],['done','Done (60 days)'],['all','All']];
const fmt=d=>{const m=String(d||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?m[3]+'/'+m[2]+'/'+m[1]:(d||'—')};
const STATE_LABEL={overdue:'Overdue',today:'Due today',upcoming:'Upcoming',done:'Done',pending:'Pending'};
const STATE_CLS={overdue:'overdue',today:'pending',upcoming:'offer',done:'done',pending:'pending'};

export function ChecklistPage(){
 const [data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [tab,setTab]=useState('pending'),[person,setPerson]=useState(''),[type,setType]=useState(''),[q,setQ]=useState('');
 async function load(){setBusy(true);setError('');try{setData(await call('checklistData'))}catch(e){setError(e.message)}finally{setBusy(false)}}
 useEffect(()=>{load()},[]);
 const tasks=data?data.tasks:[];
 const inTab=(t,k)=>k==='all'||(k==='pending'?['overdue','today','pending'].includes(t.state):t.state===k);
 const people=Array.from(new Set(tasks.map(t=>t.person))).sort((a,b)=>a.localeCompare(b));
 const ql=q.trim().toLowerCase();
 const base=tasks.filter(t=>(!person||t.person===person)&&(!type||t.type===type)&&(!ql||[t.id,t.person,t.task,t.givenBy,t.firm,t.remarks].join(' ').toLowerCase().includes(ql)));
 const shown=base.filter(t=>inTab(t,tab)).sort((a,b)=>tab==='done'?String(b.date).localeCompare(String(a.date)):String(a.date||'9999').localeCompare(String(b.date||'9999')));
 const count=k=>base.filter(t=>inTab(t,k)).length;
 // per person summary for the cards
 const byPerson={};base.forEach(t=>{const p=byPerson[t.person]||(byPerson[t.person]={overdue:0,today:0,upcoming:0,done:0});if(t.state in p)p[t.state]++;else if(t.state==='pending')p.today++;});
 return <section>
  <div className="pagehead"><div><h1>Checklist & Delegation</h1><span className="sheetchip">Sales Check List · read-only{data?' · today '+fmt(data.today):''}</span></div>
   <div className="headact"><a className="btnlink" href={CK_APP} target="_blank" rel="noreferrer"><Icon name="right" size={14}/> Open Check List app</a><button onClick={load} disabled={busy}><Icon name="refresh" size={15}/> {busy?'Loading…':'Refresh'}</button></div></div>
  {error&&<div className="error" role="alert">{error} <button onClick={load}>Try again</button></div>}
  <div className="cards">{[['Overdue',count('overdue')],['Due today',count('today')],['Upcoming',count('upcoming')],['Done (60 days)',count('done')]].map(([a,b])=><article key={a}>{a}<strong>{data?b:'…'}</strong></article>)}</div>
  <div className="tabs" role="tablist">{TABS.map(([k,l])=><button key={k} role="tab" aria-selected={tab===k} className={tab===k?'on':''} onClick={()=>setTab(k)}>{l}<span>{count(k)}</span></button>)}</div>
  <div className="toolbar">
   <input aria-label="Search tasks" placeholder="Search task, person, ID…" value={q} onChange={e=>setQ(e.target.value)}/>
   <select aria-label="Sales person" value={person} onChange={e=>setPerson(e.target.value)}><option value="">All sales persons</option>{people.map(p=><option key={p}>{p}</option>)}</select>
   <select aria-label="Type" value={type} onChange={e=>setType(e.target.value)}><option value="">Checklist + Delegation</option><option>Checklist</option><option>Delegation</option></select>
  </div>
  {!person&&Object.keys(byPerson).length>0&&<div className="table ck-sum"><table><thead><tr><th>Sales person</th><th>Overdue</th><th>Due today</th><th>Upcoming</th><th>Done</th></tr></thead><tbody>{Object.keys(byPerson).sort((a,b)=>(byPerson[b].overdue-byPerson[a].overdue)||a.localeCompare(b)).map(p=>{const s=byPerson[p];return <tr key={p} className="clickrow" onClick={()=>setPerson(p)} title={'Show tasks of '+p}><td><b>{p}</b></td><td className={s.overdue?'late':''}>{s.overdue}</td><td>{s.today}</td><td>{s.upcoming}</td><td>{s.done}</td></tr>})}</tbody></table></div>}
  <div className="table"><table><thead><tr><th>Type</th><th>Task ID</th><th>Sales person</th><th>Task</th><th>Date</th><th>Freq</th><th>Status</th><th>Given by</th><th>Remarks</th></tr></thead>
   <tbody>{shown.slice(0,300).map((t,i)=><tr key={t.type+t.id+i}><td>{t.type}</td><td>{t.id||'—'}</td><td>{t.person}</td><td className="wrap">{t.task}</td><td className={t.state==='overdue'?'late':''}>{fmt(t.date)}</td><td>{t.freq||'—'}</td><td><span className={'clstat '+(STATE_CLS[t.state]||'')}>{STATE_LABEL[t.state]||t.state}{t.status&&t.state!=='done'?' · '+t.status:''}</span></td><td>{t.givenBy||'—'}</td><td className="wrap">{t.remarks||'—'}</td></tr>)}</tbody></table>
   {!shown.length&&<p className="empty">{busy?'Loading…':'No tasks to show'}</p>}{shown.length>300&&<p className="empty">Showing first 300 of {shown.length} - use the filters.</p>}</div>
 </section>
}
