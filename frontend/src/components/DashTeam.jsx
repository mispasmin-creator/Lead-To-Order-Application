import {React,useState} from '../runtime.js';
import {Icon} from './Icon.jsx';

// ---------------------------------------------------------------------------
// Dashboard: sales person scorecard + customer visit coverage (Customer Kyc + Customer Visit).
// ---------------------------------------------------------------------------
const DAY=86400000;
const txt=v=>String(v==null?'':v).trim();
const lc=v=>txt(v).toLowerCase();
const today0=()=>{const d=new Date();d.setHours(0,0,0,0);return d.getTime()};
const show=t=>new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
// KYC "Last Visit Date" is shown day first (dd/MM/yyyy); a second number above 12 can only be month first. Also ISO.
function kycDate(v){const s=txt(v);let m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);if(m)return new Date(+m[1],m[2]-1,+m[3]).getTime();
 m=s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);if(!m)return null;const a=+m[1],b=+m[2],us=b>12;return new Date(+m[3],(us?a:b)-1,us?b:a).getTime()}
// "350*1 | 1.20 Cr" -> 1.2 (first Cr figure; 0 when none is written)
const crore=v=>{const m=txt(v).match(/([\d.]+)\s*cr\b/i);return m?parseFloat(m[1])||0:0};
// planned date of an open Customer Visit (null when done or not planned)
const openDue=r=>{if(txt(r.values[5]))return null;const t=Date.parse((r.planned&&r.planned[5])||r.values[4]);return isNaN(t)?null:new Date(t).setHours(0,0,0,0)};
const won={Crr:v=>lc(v[13])==='order received','Nbd Enquiry':v=>[v[31],v[35],v[36]].some(x=>lc(x)==='order received')};

// ---- Scorecard: one row per sales person. rows = {sheet: rows of the chosen firm}, ranged = same, limited to the date range.
export function Scorecard({rows,ranged,canon,personOf,isOverdue,since,person,onPick}){
 const has=n=>Boolean(rows[n]),T0=today0(),map={};
 const of=name=>{const p=canon(name);return p?map[p]||(map[p]={name:p,customers:0,due:0,late:0,done:0,enq:0,orders:0,tasks:0}):null};
 (rows['Customer Kyc']||[]).forEach(r=>{const x=of(r.values[2]);if(x)x.customers++});
 (rows['Customer Visit']||[]).forEach(r=>{const x=of(r.values[3]);if(!x)return;const d=openDue(r);if(d!==null){if(d<T0)x.late++;else if(d===T0)x.due++}
  else if(txt(r.values[5])){const t=Date.parse(r.values[5]);if(since===null||t>=since)x.done++}});
 ['Crr','Nbd Enquiry'].forEach(n=>(ranged[n]||[]).forEach(r=>{const x=of(personOf(n,r));if(!x)return;x.enq++;if(won[n](r.values))x.orders++}));
 Object.keys(ranged).forEach(n=>ranged[n].forEach(r=>{const late=isOverdue(n,r);if(!late)return;const x=of(personOf(n,r));if(x)x.tasks+=late}));
 const list=Object.values(map).sort((a,b)=>b.tasks-a.tasks||b.late-a.late||b.customers-a.customers||a.name.localeCompare(b.name));
 const visits=has('Customer Visit'),enq=has('Crr')||has('Nbd Enquiry');
 const cols=[has('Customer Kyc')&&['customers','Customers'],visits&&['due','Visits today'],visits&&['late','Visits overdue','r'],visits&&['done','Visits done','g'],enq&&['enq','Enquiries'],enq&&['orders','Orders','g'],['tasks','Overdue tasks','r']].filter(Boolean);
 if(!list.length)return <p className="empty">No sales person data yet</p>;
 return <div className="d-score"><table><thead><tr><th>Sales person</th>{cols.map(([k,l])=><th key={k}>{l}</th>)}</tr></thead>
  <tbody>{list.map(x=><tr key={x.name} className={person===x.name?'on':''}><th scope="row"><button onClick={()=>onPick(person===x.name?null:x.name)} aria-pressed={person===x.name}>{x.name}</button></th>
   {cols.map(([k,,tone])=><td key={k} className={x[k]&&tone?tone:x[k]?'':'z'}>{x[k]}</td>)}</tr>)}</tbody></table></div>;
}

// ---- Coverage: which customers need a visit. kyc / visits are already limited to the chosen sales person.
const TABS=[['late','Overdue','r'],['week','Next 7 days','b'],['missing','Date missing','b'],['winback','Inactive (win-back)','b']];
export function Coverage({kyc,visits,canon,onOpen}){
 const [tab,setTab]=useState('late'),[all,setAll]=useState(false);
 const T0=today0(),key=(party,p)=>lc(party)+'|'+canon(p),open={};
 visits.forEach(r=>{const d=openDue(r);if(d!==null)open[key(r.values[2],r.values[3])]=d});
 const out={late:[],week:[],missing:[],winback:[]};
 kyc.forEach(r=>{const v=r.values,last=kycDate(v[9]),freq=Number(v[8])||0;
  const x={id:v[0],party:v[1],person:txt(v[2]),status:txt(v[7]),cr:crore(v[6]),last};
  if(lc(v[7])==='inactive'){out.winback.push(x);return}
  const due=open[key(v[1],v[2])]??(last!==null&&freq>0?new Date(last).setDate(new Date(last).getDate()+freq):null);
  if(due===null){x.why=last===null?'No last visit date':'No visit interval';out.missing.push(x);return}
  x.due=due;if(due<T0)out.late.push(x);else if(due<T0+7*DAY)out.week.push(x)});
 out.late.sort((a,b)=>a.due-b.due||b.cr-a.cr);out.week.sort((a,b)=>a.due-b.due||b.cr-a.cr);out.missing.sort((a,b)=>b.cr-a.cr);out.winback.sort((a,b)=>b.cr-a.cr);
 const items=out[tab],shown=all?items:items.slice(0,10);
 const pill=x=>tab==='late'?<span className="pill r">{Math.round((T0-x.due)/DAY)} days late</span>:tab==='week'?<span className="pill b">{x.due===T0?'Today':show(x.due)}</span>:tab==='missing'?<span className="pill b">{x.why}</span>:<span className="pill b">{x.cr?'₹ '+x.cr.toFixed(2)+' Cr':'No value'}</span>;
 return <div className="d-card d-focus"><div className="d-fh"><div><h3>Customer visit coverage</h3><p>{tab==='winback'?'Inactive customers, biggest potential first':'Active customers from KYC · click a row to open it'}</p></div>
   <div className="d-seg d-wrap">{TABS.map(([k,l,tone])=><button key={k} className={tab===k?'on '+tone:''} onClick={()=>{setTab(k);setAll(false)}}>{l} <b>{out[k].length}</b></button>)}</div></div>
  {items.length?<div className="d-flist">{shown.map(x=><button key={x.id} className="d-fitem" onClick={()=>onOpen(x.id)}>
    <span className="d-fic"><Icon name="id" size={15}/></span>
    <div className="d-fmain"><b>{x.party}</b><small><span className="d-fid">{x.id}</span> · {x.person}{x.status?' · '+x.status:''}{tab!=='winback'&&x.cr?' · ₹ '+x.cr.toFixed(2)+' Cr':''}{x.last!==null?' · last visit '+show(x.last):''}</small></div>
    {pill(x)}<Icon name="right" size={15} className="d-go"/></button>)}
    {items.length>10&&<button className="d-showall" onClick={()=>setAll(a=>!a)}>{all?'Show less':'Show all '+items.length}</button>}</div>
  :<div className="d-allgood"><Icon name="check" size={22}/><b>No customers here</b></div>}</div>;
}
