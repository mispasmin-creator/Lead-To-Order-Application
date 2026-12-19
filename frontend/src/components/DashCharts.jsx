import {React,useState} from '../runtime.js';

// ---------------------------------------------------------------------------
// Dashboard graphs: sales pipeline, task status donut, overdue ageing, pending by department, lead sources.
// Plain HTML / SVG. Every value is printed next to its mark, so no graph relies on colour alone.
// Status colours: done / on time / overdue (checked with the palette validator).
// ---------------------------------------------------------------------------
const DONE='#16a34a',ONTIME='#2563eb',LATE='#c81e3a';
const share=(v,t)=>t?Math.round(v/t*100):0;

// one horizontal bar per row, single colour (magnitude)
function HBars({rows,color,unit,note}){
 const max=Math.max(1,...rows.map(r=>r.value));
 return <div className="ch-bars">{rows.map(r=><div key={r.label} className="ch-row" title={r.label+': '+r.value+' '+unit}>
  <span className="ch-lab">{r.label}</span>
  <div className="ch-track">{r.value>0&&<div className="ch-fill" style={{width:Math.max(1.5,r.value/max*100)+'%',background:color}}/>}</div>
  <b>{r.value}{note&&<small>{note(r)}</small>}</b></div>)}</div>
}

export function Pipeline({f}){
 const rows=[{label:'Leads',value:f.lead},{label:'Enquiries (CRR + NBD)',value:f.crr+f.nbd},{label:'Offer IDs',value:f.offers},{label:'Marked sent',value:f.offersSent},{label:'CRM order outcomes',value:f.crrWon+f.nbdWon}];
 if(!rows.some(r=>r.value))return <p className="empty">No data yet.</p>;
 return <HBars rows={rows} color={DONE} unit="records"/>
}

export function LeadSources({rows}){
 const count={};rows.forEach(r=>{const k=String(r.values[3]||'').trim()||'Not filled';count[k]=(count[k]||0)+1});
 let list=Object.entries(count).map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value);
 if(!list.length)return <p className="empty">No leads yet.</p>;
 if(list.length>7)list=[...list.slice(0,6),{label:'Other',value:list.slice(6).reduce((a,x)=>a+x.value,0)}];
 return <HBars rows={list} color="#2563eb" unit="leads" note={r=>share(r.value,rows.length)+'%'}/>
}

export function TaskDonut({done,onTime,late}){
 const [hi,setHi]=useState(null);
 const total=done+onTime+late;
 if(!total)return <p className="empty">No tasks yet.</p>;
 const parts=[['Completed',done,DONE],['Pending, on time',onTime,ONTIME],['Overdue',late,LATE]];
 const R=62,LEN=2*Math.PI*R;let at=0;
 return <div className="ch-donut">
  <svg viewBox="0 0 160 160" role="img" aria-label={'Task status: '+parts.map(p=>p[0]+' '+p[1]).join(', ')}>
   {parts.map(([k,v,c],i)=>{if(!v)return null;const len=v/total*LEN,from=at;at+=len;return <circle key={k} cx="80" cy="80" r={R} fill="none" stroke={c} strokeWidth={hi===i?24:19} strokeDasharray={Math.max(0.5,len-(v<total?2:0))+' '+LEN} strokeDashoffset={-from} transform="rotate(-90 80 80)" onMouseEnter={()=>setHi(i)} onMouseLeave={()=>setHi(null)}><title>{k}: {v}</title></circle>})}
   <text x="80" y="78" textAnchor="middle" className="ch-big">{share(hi===null?done:parts[hi][1],total)}%</text>
   <text x="80" y="96" textAnchor="middle" className="ch-cap">{hi===null?'completed':['completed','on time','overdue'][hi]}</text>
  </svg>
  <ul>{parts.map(([k,v,c],i)=><li key={k} className={hi===i?'on':''} onMouseEnter={()=>setHi(i)} onMouseLeave={()=>setHi(null)}><i style={{background:c}}/>{k}<b>{v}</b></li>)}</ul>
 </div>
}

// how old the overdue work is (days late)
const AGES=[['1–3 days',1,3,'#e86f6f'],['4–7 days',4,7,'#d94c4c'],['8–15 days',8,15,'#bd2f2f'],['16–30 days',16,30,'#971d1d'],['30+ days',31,Infinity,'#6f1212']];
export function Ageing({late}){
 if(!late.length)return <p className="empty">No overdue work 🎉</p>;
 const cols=AGES.map(([label,a,b,color])=>({label,color,value:late.filter(x=>x.late>=a&&x.late<=b).length}));
 const max=Math.max(1,...cols.map(c=>c.value));
 return <div className="ch-cols">{cols.map(c=><div key={c.label} className="ch-col" title={c.value+' tasks overdue by '+c.label}>
  <div className="ch-area"><b>{c.value}</b><div style={{height:(c.value?Math.max(2,c.value/max*100):0)*0.85+'%',background:c.color}}/></div>
  <span>{c.label}</span></div>)}</div>
}

// pending work per department, split into on time and overdue
export function DeptStack({sheets}){
 const g={};sheets.forEach(s=>{const d=g[s.group]||(g[s.group]={name:s.group,pending:0,late:0});d.pending+=s.pending;d.late+=s.overdue});
 const list=Object.values(g).filter(d=>d.pending>0).sort((a,b)=>b.pending-a.pending);
 if(!list.length)return <p className="empty">No pending work 🎉</p>;
 const max=Math.max(...list.map(d=>d.pending));
 return <div className="ch-bars">
  <div className="ch-legend"><span><i style={{background:ONTIME}}/>On time</span><span><i style={{background:LATE}}/>Overdue</span></div>
  {list.map(d=>{const ok=Math.max(0,d.pending-d.late);return <div key={d.name} className="ch-row" title={d.name+': '+ok+' on time, '+d.late+' overdue'}>
   <span className="ch-lab">{d.name}</span>
   <div className="ch-track"><div className="ch-stack" style={{width:d.pending/max*100+'%'}}>{ok>0&&<div style={{flex:ok,background:ONTIME}}/>}{d.late>0&&<div style={{flex:d.late,background:LATE}}/>}</div></div>
   <b>{d.pending}<small>{d.late?d.late+' late':''}</small></b></div>})}
 </div>
}
