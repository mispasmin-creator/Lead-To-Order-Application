import {React,useState,useEffect} from '../runtime.js';
import {call} from '../services/api.js';
import schema from '../originalSchema.json';

// Dashboard "Goals": what we wanted this month (targets from the "Dashboard Targets" sheet) vs what we got,
// and the change against last month. Counts follow the dashboard's sales person / firm filters.
const lc=x=>String(x||'').trim().toLowerCase();
const day=t=>{const d=new Date(t);d.setHours(0,0,0,0);return d.getTime()};
const GOALS=[
 {key:'leads',label:'New leads',hint:'Leads entered',need:['Lead']},
 {key:'enquiries',label:'New enquiries',hint:'CRR + NBD enquiries',need:['Crr','Nbd Enquiry']},
 {key:'offers',label:'Offers sent',hint:'Offer letters sent',need:['Offer Fms']},
 {key:'orders',label:'Orders won',hint:'CRR + NBD orders received',need:['Crr','Nbd Enquiry']},
 {key:'mvisits',label:'Marketing visits',hint:'Visits completed',need:['Customer Visit']},
 {key:'fvisits',label:'Field visits',hint:'Visit reports submitted',need:['Field Visit']},
 {key:'complaints',label:'Complaints solved',hint:'Closed as Solved',need:['Complaint Tracker']},
 {key:'ontime',label:'On-time work',hint:'Steps done by the planned day',pct:true,need:[]}];

function measure(rowsOf,names,a,b){const inM=x=>{const t=Date.parse(x);return !isNaN(t)&&t>=a&&t<b},R=n=>rowsOf(n)||[],o={};
 o.leads=R('Lead').filter(r=>inM(r.values[0])).length;
 o.enquiries=R('Crr').filter(r=>inM(r.values[0])).length+R('Nbd Enquiry').filter(r=>inM(r.values[0])).length;
 o.offers=R('Offer Fms').filter(r=>inM(r.values[27])).length;
 o.orders=R('Crr').filter(r=>{const v=r.values;return lc(v[27])==='order received'?inM(v[25]):lc(v[9])==='yes'&&inM(v[0])}).length
  +R('Nbd Enquiry').filter(r=>lc(r.values[35])==='order received'&&inM(r.values[38]||r.values[33])).length;
 o.mvisits=R('Customer Visit').filter(r=>inM(r.values[5])).length;
 o.fvisits=R('Field Visit').filter(r=>inM(r.values[9])).length;
 o.complaints=R('Complaint Tracker').filter(r=>{const v=r.values;return lc(v[0])==='solved'&&(inM(v[27])||inM(v[16]))}).length;
 // on-time: every step finished in the period, done on or before its planned day
 let done=0,ok=0;names.forEach(n=>{const cfg=schema[n];cfg.stages.forEach(s=>{if(!s.actual||!s.planned)return;R(n).forEach(r=>{const act=r.values[s.actual-1];if(!inM(act))return;const pl=Date.parse(r.planned?.[s.planned]||r.values[s.planned-1]);if(isNaN(pl))return;done++;if(day(Date.parse(act))<=day(pl))ok++;})})});
 o.ontime=done?Math.round(ok/done*100):null;o.ontimeOf=done;
 return o;}

export function Goals({rowsOf,names,filtered}){
 const [t,setT]=useState(null),[edit,setEdit]=useState(''),[val,setVal]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState(''),[off,setOff]=useState(0);
 useEffect(()=>{call('dashTargets',{}).then(setT).catch(()=>setT({targets:{},canEdit:false}))},[]);
 // off = months back from this month (0 = this month, 1 = last month ...); compared with the month before it
 const now=new Date(),mStart=k=>new Date(now.getFullYear(),now.getMonth()-k,1),m0=mStart(off).getTime(),m1=mStart(off-1).getTime(),p0=mStart(off+1).getTime();
 const cur=measure(rowsOf,names,m0,m1),prev=measure(rowsOf,names,p0,m0);
 const shown=GOALS.filter(g=>g.need.every(n=>names.includes(n))&&(g.key!=='ontime'||cur.ontime!==null||prev.ontime!==null));
 const mName=k=>mStart(k).toLocaleDateString('en-IN',{month:'long',year:'numeric'}),targets=(t&&t.targets)||{},month=mName(off),prevName=mStart(off+1).toLocaleDateString('en-IN',{month:'short'});
 // this month is not over yet: compare against where we should be today (a past month is judged on the full target)
 const dayFrac=off?1:(now.getDate())/new Date(now.getFullYear(),now.getMonth()+1,0).getDate();
 async function save(key){setBusy(true);setErr('');try{const r=await call('dashTargetSave',{key,target:val});setT(o=>({...o,targets:{...o.targets,[key]:r.target}}));setEdit('')}catch(e){setErr(e.message)}finally{setBusy(false)}}
 return <div className="d-card d-goals"><div className="d-fh"><div><h3>Goals · {month}</h3><p>Target vs achieved{off?' in '+month:' this month'}, and the change from {prevName}{filtered?' (filtered: targets are for the whole company)':''}</p></div>
  <div className="g-month"><button type="button" aria-label="Previous month" onClick={()=>setOff(o=>Math.min(11,o+1))} disabled={off>=11}>‹</button>
   <select aria-label="Month" value={off} onChange={e=>setOff(Number(e.target.value))}>{Array.from({length:12},(_,k)=><option key={k} value={k}>{k===0?'This month':k===1?'Last month':''}{k<2?' · ':''}{mName(k)}</option>)}</select>
   <button type="button" aria-label="Next month" onClick={()=>setOff(o=>Math.max(0,o-1))} disabled={off<=0}>›</button></div></div>
  {err&&<div className="error" role="alert">{err}</div>}
  <div className="g-grid">{shown.map(g=>{const c=cur[g.key],p=prev[g.key],tg=targets[g.key],v=c??0;
   const pct=tg?Math.round(v/tg*100):null,pace=tg&&!g.pct&&!off?Math.round(tg*dayFrac):null,ahead=pace!==null?v>=pace:null;
   const diff=c!=null&&p!=null?c-p:null,diffPct=p?Math.round((c-p)/p*100):null,up=diff!==null&&diff>0,down=diff!==null&&diff<0;
   return <div key={g.key} className={'g-card'+(pct!==null&&pct>=100?' g-done':'')}>
    <div className="g-top"><span>{g.label}</span>{t&&t.canEdit&&edit!==g.key&&<button type="button" className="g-set" onClick={()=>{setEdit(g.key);setVal(tg||'')}}>{tg?'Edit target':'Set target'}</button>}</div>
    <div className="g-num"><strong>{c==null?'—':c}{g.pct&&c!=null?'%':''}</strong>{tg?<small>/ {tg}{g.pct?'%':''}</small>:null}</div>
    {edit===g.key?<form className="g-edit" onSubmit={e=>{e.preventDefault();save(g.key)}}><input type="number" min="0" autoFocus value={val} onChange={e=>setVal(e.target.value)} aria-label={'Monthly target for '+g.label}/><button disabled={busy}>Save</button><button type="button" onClick={()=>setEdit('')}>✕</button></form>
     :tg&&c==null?<small className="g-sub">No finished steps yet this month</small>:tg?<><div className="g-bar"><div style={{width:Math.min(100,pct)+'%'}} className={pct>=100?'ok':ahead===false?'low':''}/>{pace!==null&&pace<tg&&<i style={{left:Math.min(100,pace/tg*100)+'%'}} title={'Where we should be today: '+pace}/>}</div>
      <small className="g-sub">{pct>=100?'🎯 Target achieved':pct+'% of target'+(off?' · target missed':'')}{pace!==null&&pct<100?(ahead?' · on track':' · behind pace ('+pace+' by today)'):''}</small></>
     :<small className="g-sub">{g.hint}{t&&!t.canEdit?' · no target set':''}</small>}
    <small className={'g-vs'+(up?' up':down?' down':'')}>{diff===null?'No data in '+prevName:(up?'▲ ':down?'▼ ':'= ')+Math.abs(diff)+(g.pct?' pts':'')+' vs '+prevName+(diffPct!==null&&!g.pct&&diff!==0?' ('+(up?'+':'')+diffPct+'%)':'')}</small>
   </div>})}</div></div>
}
