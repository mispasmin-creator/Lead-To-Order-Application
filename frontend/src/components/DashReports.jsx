import {React,useState} from '../runtime.js';
import schema from '../originalSchema.json';
import {Icon} from './Icon.jsx';

// ---------------------------------------------------------------------------
// Dashboard helpers: date-range + sales-person filters and the sales-person performance table.
// ---------------------------------------------------------------------------
const lc=v=>String(v||'').trim().toLowerCase();
const DAY=86400000;
const dayStart=t=>{const d=new Date(t);d.setHours(0,0,0,0);return d.getTime()};

// Column helpers (1-based, found by header name so they keep working if sheets grow)
const findCol=(cfg,re)=>{const i=cfg.headers.findIndex(h=>re.test(h||''));return i<0?null:i+1};
export const personCol=cfg=>findCol(cfg,/sales? person|sale person/i);
const partyCol=cfg=>findCol(cfg,/party name|name of (the )?company|party names/i);

// ---- date range on each record's Timestamp column
export const RANGES=[['all','All time'],['today','Today'],['week','This week'],['month','This month'],['30','Last 30 days'],['year','This year']];
export function rangeStart(key){const now=new Date(),t0=dayStart(now);
 if(key==='today')return t0;
 if(key==='week'){const dow=(now.getDay()+6)%7;return t0-dow*DAY}           // week starts Monday
 if(key==='month')return new Date(now.getFullYear(),now.getMonth(),1).getTime();
 if(key==='30')return t0-29*DAY;
 if(key==='year')return new Date(now.getFullYear(),0,1).getTime();
 return null;}
export function inRange(cfg,r,start){if(start===null||!cfg.timestamp)return true;const t=Date.parse(r.values[cfg.timestamp-1]);return !isNaN(t)&&t>=start}

// ---- the same pending logic the stage pages use
const closedT=(r,t)=>lc(r.values[t.enquiry-1])==='yes'||lc(r.values[t.action-1])==='cancel';
const isPending=(r,s)=>s.tracker?Boolean(r.values[s.tracker.after-1])&&!closedT(r,s.tracker):Boolean(s.actual&&r.values[s.planned-1]&&(s.call&&s.call.status?!(s.call.closeOn||['no','order received']).includes(String(r.values[s.call.status-1]||'').trim().toLowerCase()):!r.values[s.actual-1]));
const dueOf=(r,s)=>{const t=s.tracker?Date.parse(r.values[s.tracker.next-1]):Date.parse(r.planned?.[s.planned]||r.values[s.planned-1]);return isNaN(t)?null:t};

// ---- 2. Sales-person report
const won=(n,r)=>n==='Crr'?lc(r.values[27])==='order received'||lc(r.values[9])==='yes':n==='Nbd Enquiry'?lc(r.values[35])==='order received':false;
const lost=(n,r)=>n==='Crr'?lc(r.values[27])==='order not received':n==='Nbd Enquiry'?['no','order not received'].includes(lc(r.values[35])):false;
export function SalesReport({rowsBy}){
 const now=dayStart(Date.now()),P={}; // overdue = due before today (same as the dashboard cards)
 const get=name=>P[name]||(P[name]={name,leads:0,enq:0,offers:0,won:0,lost:0,pending:0,overdue:0});
 Object.entries(rowsBy).forEach(([n,rows])=>{const cfg=schema[n],pc=personCol(cfg);if(!pc)return;
  rows.forEach(r=>{const who=String(r.values[pc-1]||'').trim();if(!who)return;const p=get(who);
   if(n==='Lead')p.leads++;if(n==='Crr'||n==='Nbd Enquiry')p.enq++;if(n==='Offer Fms')p.offers++;if(won(n,r))p.won++;if(lost(n,r))p.lost++;
   cfg.stages.forEach(s=>{if((s.actual||s.tracker)&&isPending(r,s)){p.pending++;const d=dueOf(r,s);if(d!==null&&d<now)p.overdue++}})})});
 const list=Object.values(P).sort((a,b)=>b.enq-a.enq||b.leads-a.leads||a.name.localeCompare(b.name));
 if(!list.length)return <p className="empty">No sales-person data yet.</p>;
 const maxEnq=Math.max(1,...list.map(p=>p.enq));
 return <div className="table"><table><thead><tr><th>Sales person</th><th>Leads</th><th>Enquiries</th><th>Offers</th><th>Won</th><th>Lost</th><th>Win rate</th><th>Pending</th><th>Overdue</th></tr></thead>
  <tbody>{list.map(p=>{const wr=p.won+p.lost?Math.round(p.won/(p.won+p.lost)*100):null;return <tr key={p.name}>
   <td><b>{p.name}</b></td><td>{p.leads}</td>
   <td><div className="sr-enq"><span>{p.enq}</span><div className="d-bg sm"><div style={{width:p.enq/maxEnq*100+'%',background:'#2563eb'}}/></div></div></td>
   <td>{p.offers}</td><td><span className="pill g">{p.won}</span></td><td><span className={'pill '+(p.lost?'r':'n')}>{p.lost}</span></td>
   <td>{wr===null?'—':<b className={wr>=50?'wr-good':'wr-low'}>{wr}%</b>}</td>
   <td><span className="pill a">{p.pending}</span></td><td><span className={'pill '+(p.overdue?'r':'n')}>{p.overdue}</span></td></tr>})}</tbody></table></div>
}
