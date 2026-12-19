import {React} from '../runtime.js';

const bands=['Hot','High Priority','Warm','Low Priority','Nurture','Insufficient data'];
export function priorityRows(rows,band,sort){
 if(!band&&!sort)return rows;
 const active=rows.filter(r=>r.priority&&(!band||band==='active'||r.priority.priority===band));
 if(!sort)return active;
 return active.sort(({priority:a},{priority:b})=>
  Number(b.eligible)-Number(a.eligible)||(a.eligible?(sort==='desc'?b.score-a.score:a.score-b.score):0));
}

export function PriorityFilters({band,sort,onChange}){
 return <>
  <select aria-label="Lead priority" value={band} onChange={e=>onChange(e.target.value,e.target.value?sort:'')}>
   <option value="">All leads</option>
   <option value="active">Active leads</option>
   {bands.map(b=><option key={b}>{b}</option>)}
  </select>
  <select aria-label="Priority sorting" value={sort} onChange={e=>onChange(band||'active',e.target.value)}>
   <option value="">Default order</option>
   <option value="desc">Highest priority first</option>
   <option value="asc">Lowest priority first</option>
  </select>
 </>;
}

export function LeadPriority({value:p}){
 if(!p)return <td>{p===null?'Inactive':'Unavailable'}</td>;
 const tone=p.priority==='Hot'?'orderreceived':p.priority==='High Priority'?'offer':p.priority==='Warm'?'pending':'';
 return <td className="leadhist">
  <span className={'clstat '+tone}>{p.eligible?p.score+' / 100 · ':''}{p.priority}</span>
  <div>{p.next}</div>
  <details>
   <summary style={{cursor:'pointer',color:'#176b49'}}>{p.coverage}% coverage · {p.factors.length} factors</summary>
   {!p.eligible&&p.score!=null&&<div>Provisional score {p.score}/100 · unranked</div>}
   {p.factors.map(f=><div key={f.key}><b>{f.label}</b> · {f.value}<br/>{f.points}/100 × weight {f.weight}</div>)}
   <small>Weighted average of available factors only. Priority is not an order probability. As of {p.asOf} IST.</small>
  </details>
 </td>
}
