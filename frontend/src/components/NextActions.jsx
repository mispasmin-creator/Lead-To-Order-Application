import {React,useState} from '../runtime.js';
import {Icon} from './Icon.jsx';

const levels=['Urgent','High','Normal','Low'];
const labels={firm:'Firm',salesperson:'Salesperson',module:'Module',priority:'Priority'};
const tones={Urgent:'r',High:'b',Normal:'',Low:''};
export function actionView(batches,failed,filters){
 const warnings=failed.map(n=>n+' unavailable'),items=[];
 for(const b of batches){
  if(b.unavailable||!Array.isArray(b.items)){warnings.push(b.module+' recommendations unavailable');continue}
  for(const w of b.warnings||[])warnings.push(b.module+' — '+w);
  items.push(...b.items);
 }
 const options=Object.fromEntries(Object.keys(labels).map(k=>[k,k==='priority'?levels:
  [...new Set(items.map(x=>x[k]).filter(Boolean))].sort()]));
 const matches=items.filter(x=>Object.entries(filters).every(([k,v])=>!v||x[k]===v));
 matches.sort((a,b)=>levels.indexOf(a.priority)-levels.indexOf(b.priority)||(a.due||'z').localeCompare(b.due||'z'));
 return {warnings,options,matches};
}
export function NextActions({batches,failed,loading,goTo}){
 const [filters,setFilters]=useState({}),[limit,setLimit]=useState(6);
 const {warnings,options,matches}=actionView(batches,failed,filters);
 const reset=()=>{setFilters({});setLimit(6)};
 return <>
  <h2 className="d-title">Next Best Action</h2>
  <div className="d-card d-focus">
   <p>Open work across all dates · Select a recommendation to view the record. No tasks are assigned.</p>
   {loading?<p role="status">Checking workflow data…</p>:!batches.length?<p role="status">No verified recommendation data available.</p>:<>
    {warnings.length>0&&<p className="warnmsg" role="alert">{warnings.join(' · ')}. Only available records are shown.</p>}
    <div className="toolbar">
     {Object.entries(labels).map(([k,label])=><select key={k} aria-label={'Next action '+label} value={filters[k]||''}
      onChange={e=>{setFilters({...filters,[k]:e.target.value});setLimit(6)}}>
      <option value="">{label} · All</option>
      {options[k].map(x=><option key={x}>{x}</option>)}
     </select>)}
     {Object.values(filters).some(Boolean)&&<button type="button" className="clearf" onClick={reset}>Clear filters</button>}
     {matches.length>0&&<span className="fcount">{matches.length} recommendations</span>}
    </div>
    {!matches.length?<p className="empty">{warnings.length?'No matches in the verified records.':'No matching open recommendations.'}</p>:
     <div className="d-flist">{matches.slice(0,limit).map(x=>
      <button className="d-fitem" type="button" key={JSON.stringify([x.module,x.firm,x.id,x.stageIndex])}
       onClick={()=>goTo(x.module,x.stageIndex,{id:x.id,firm:x.firm,view:true,action:true})}>
       <span className="d-fmain">
        <b style={{whiteSpace:'normal'}}>{x.action}</b>
        <small style={{whiteSpace:'normal'}}><span className="d-fid">{x.id}</span> · {x.module} → {x.stage} · {x.customer||'Customer unknown'} · {x.firm||'Firm unavailable'}</small>
        <small style={{whiteSpace:'normal'}}>Salesperson: {x.salesperson||'Not recorded'} · {x.route}: {x.owner||'Unverified'} · {x.due?'Due '+x.due:'No verified due date'}</small>
        <small style={{whiteSpace:'normal'}}>{x.reason}</small>
       </span>
       <span className={'pill '+tones[x.priority]}>{x.priority}</span><Icon name="right" size={15} className="d-go"/>
      </button>)}</div>}
    {matches.length>limit&&<button type="button" className="mini" onClick={()=>setLimit(limit+6)}>Show more</button>}
   </>}
  </div>
 </>;
}
