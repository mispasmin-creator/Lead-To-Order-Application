import {React,useState,useEffect,useMemo} from '../runtime.js';
import {call} from '../services/api.js';
import {Icon} from './Icon.jsx';

// ---------------------------------------------------------------------------
// Weekly Sales Person Report (Mon-Sun). Uses the Dashboard look (dash dash2, d-kpis, d-card, d-bar, d-donut, .table).
// Data: Lead, Crr, Nbd Enquiry, Offer Fms, Order Not Received, Field Visit.
// Sheet facts this report relies on (checked against the live sheet):
//  - dates are M/D/YYYY (US) e.g. 11/21/2025 15:16:07
//  - NBD offer value = Offer Fms "Mgmt Rate" x Nbd Enquiry "Quetities" (both can hold several comma separated items)
//  - CRR offer value = Qty x "Rate Mgmt"; the offer number sits in "Remarks From Mgmt"; one offer can span several CRR rows
//  - the same sales person is typed in different ways ("Ajay Gupta" / "Ajay Kumar Gupta") -> matched on first + last name
// ---------------------------------------------------------------------------
const SHEETS=['Lead','Crr','Nbd Enquiry','Offer Fms','Order Not Received','Field Visit'];
const DAY=864e5;
const GREEN='#2fa26c',AMBER='#e5a93c',RED='#e0566a',BLUE='#3557c5';
const lc=v=>String(v==null?'':v).trim().toLowerCase();
const txt=v=>String(v==null?'':v).trim();
const up=v=>txt(v).toUpperCase();
const dayStart=t=>{const d=new Date(t);d.setHours(0,0,0,0);return d.getTime()};
const mondayOf=t=>{const d=new Date(dayStart(t));return d.getTime()-((d.getDay()+6)%7)*DAY};
// M/D/YYYY [h:m:s] (the sheet format); if the first number is > 12 it can only be the day. Also ISO.
function pd(v){const s=txt(v);if(!s)return null;const m=s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
 if(m){let a=+m[1],b=+m[2];const dayFirst=a>12;const mo=dayFirst?b:a,dy=dayFirst?a:b;if(mo<1||mo>12||dy<1||dy>31)return null;const d=new Date(+m[3],mo-1,dy,+(m[4]||0),+(m[5]||0),+(m[6]||0));return isNaN(d)?null:d.getTime()}
 const t=Date.parse(s);return isNaN(t)?null:t}
const fmtD=t=>t==null?'':new Date(t).toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric'}).replace(/\//g,'.');
const fmtReceived=t=>t==null?'':fmtD(t)+' '+new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
const fmtShort=t=>new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
const fmtDM=t=>new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short'});
const num=v=>{const n=parseFloat(String(v==null?'':v).replace(/[^0-9.\-]/g,''));return isNaN(n)?0:n};
const money=n=>n?n.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
const compact=n=>!n?'₹ 0':n>=1e7?'₹ '+(n/1e7).toFixed(2)+' Cr':n>=1e5?'₹ '+(n/1e5).toFixed(2)+' L':'₹ '+Math.round(n).toLocaleString('en-IN');
const inWeek=(t,w0)=>t!=null&&t>=w0&&t<w0+7*DAY;
const pctOf=(a,b)=>b?Math.round(a/b*100):null;
const clip=(s,n)=>{s=txt(s).replace(/\s+/g,' ');return s.length>n?s.slice(0,n-1)+'…':s};
// "50, 30, 30" / "57,500/-" / "38,000, 29000" -> numbers (a comma followed by a space separates items)
const list=s=>String(s==null?'':s).split(/,\s+|;\s*|\n/).map(num);
const valueOf=(qty,rate)=>{const r=list(rate).filter(Boolean),q=list(qty);if(!r.length)return 0;const tq=q.reduce((a,b)=>a+b,0);if(r.length===1)return r[0]*(tq||1);let t=0;for(let i=0;i<Math.min(r.length,q.length);i++)t+=r[i]*q[i];return t};
// why an order was lost -> a short category
const why=s=>{const t=lc(s);if(!t)return 'Reason not given';if(/rate|price|costly|expens|high/.test(t))return 'Rate / price too high';if(/not required|no requirement|not need|cancel|postpone|hold/.test(t))return 'Not required / on hold';if(/competit|other supplier|trl|another|placed (the )?order|given to|already/.test(t))return 'Went to competitor';if(/delay|late|time|delivery/.test(t))return 'Delivery / timing';if(/quality|spec|technical/.test(t))return 'Quality / specification';return clip(s,40)};
// same person typed differently ("Ajay Gupta" / "Ajay Kumar Gupta") -> one name; dummy "Testing" rows are dropped
export function makeCanon(names){const reg={},key=n=>{const w=lc(n).split(/\s+/);return w.length>1?w[0]+'|'+w[w.length-1]:w[0]};
 names.forEach(n=>{const t=txt(n);if(!t||/^test/i.test(t))return;const k=key(t);if(!reg[k]||t.length>reg[k].length)reg[k]=t});
 return n=>{const t=txt(n);if(!t||/^test/i.test(t))return '';return reg[key(t)]||t}}

// party name without punctuation / Pvt / Ltd, so "Crest Steel & Power Pvt Ltd" matches in every sheet
const pkey=s=>lc(s).replace(/&/g,' and ').replace(/\b(pvt|private|ltd|limited|llp|co|company)\b/g,' ').replace(/[^a-z0-9]+/g,'');
function build(data,o2c){
 const L=data['Lead']||[],C=data['Crr']||[],N=data['Nbd Enquiry']||[],O=data['Offer Fms']||[],X=data['Order Not Received']||[],F=data['Field Visit']||[];
 const v=r=>r.values;
 const canon=makeCanon([...L.map(r=>v(r)[4]),...C.map(r=>v(r)[8]),...N.map(r=>v(r)[7]),...O.map(r=>v(r)[32]),...F.map(r=>v(r)[6]),...(o2c||[]).map(r=>r.manager)]);
 // ---- Order to Collection: one purchase order = one DO number (several product lines). Value = PO basic value (excl. GST).
 const dos={};
 (o2c||[]).forEach(r=>{const key=txt(r.do)||(txt(r.po)+'|'+txt(r.party)+'|'+txt(r.ts));
  const g=dos[key]||(dos[key]={do:txt(r.do),po:txt(r.po),party:txt(r.party),firm:up(r.firm).replace(/\s*ORDER$/,''),person:canon(r.manager),ts:null,value:0,qty:0,delivered:0,products:[],lines:0,cancelledLines:0});
  g.lines++;if(r.cancelled){g.cancelledLines++;return}
  const at=pd(r.ts);if(at!=null&&(g.ts==null||at<g.ts))g.ts=at;
  g.value+=num(r.value)||num(r.qty)*num(r.rate);g.qty+=num(r.qty);
  g.delivered+=num(r.delivered);if(txt(r.product)&&!g.products.includes(txt(r.product)))g.products.push(txt(r.product))});
 const orders=Object.values(dos).filter(g=>g.cancelledLines<g.lines).map(g=>({...g,state:g.qty&&g.delivered>=g.qty-0.001?'Delivered':g.delivered>0?'Part delivered':'To dispatch'}));
 const poByParty=new Map();
 orders.forEach(o=>{const key=pkey(o.party);if(!key)return;if(!poByParty.has(key))poByParty.set(key,[]);poByParty.get(key).push(o)});
 const lostInfo={};X.forEach(r=>{lostInfo[lc(v(r)[2])]={why:txt(v(r)[15])||txt(v(r)[11]),to:txt(v(r)[9]),val:num(v(r)[8])}});
 // a lead that already has an NBD enquiry (Nbd "Product No." = lead no) counts as converted
 const refs=new Set(N.map(r=>up(v(r)[2])).filter(x=>/^LE-/.test(x)));
 const leads=L.map(r=>{const x=v(r);return {no:txt(x[1]),person:canon(x[4]),ts:pd(x[0]),firm:up(x[2]),party:txt(x[5]),dept:txt(x[6]),loc:txt(x[7]),work:txt(x[8]),
  remark:txt(x[17])||txt(x[9]),status:clip(txt(x[22])||txt(x[19]),160),converted:lc(x[20])==='yes'||refs.has(up(x[1])),cancelled:lc(x[18])==='cancel'}});
 // ---- NBD enquiries (status from Status / Tracker Status / Current Stage)
 const enq=[],byNo={};
 N.forEach(r=>{const x=v(r),s31=lc(x[31]),s35=lc(x[35]),s36=lc(x[36]);
  const won=s31==='order received'||s35==='order received'||s36==='order received';
  const lostF=!won&&(s31==='order not received'||s35==='no'||s36==='order not received');
  const e={kind:'NBD',type:up(x[5])||'NBD',no:txt(x[1]),person:canon(x[7]),firm:up(x[3]),dept:txt(x[9]),party:txt(x[8]),qty:txt(x[22]),ts:pd(x[0]),offerNo:'',value:0,offered:false,sentAt:null,
   won,lost:lostF,wonAt:won?((s35==='order received'?pd(x[33]):null)??pd(x[38])):null,lostAt:pd(x[42])||pd(x[0]),stageTxt:txt(x[36])||txt(x[35]),why:''};
  enq.push(e);if(e.no)byNo[lc(e.no)]=e});
 // ---- Offer Fms: one row per offer sent (re-offers add rows). Value = Mgmt Rate x quantities of the enquiry.
 const sent=[];
 O.forEach(r=>{const x=v(r),e=byNo[lc(x[1])],at=pd(x[27]);if(!at)return;
  const value=txt(x[34])?valueOf(x[34],x[6]):e?valueOf(e.qty,x[6]):num(x[6]);
  const o={type:e?e.type:(/^ENQ/i.test(txt(x[1]))?'CRR':'NBD'),person:canon(x[32])||(e&&e.person)||'',firm:up(x[2])||(e&&e.firm)||'',dept:(e&&e.dept)||'',party:txt(x[3]),offerNo:txt(x[5]),value,at,no:txt(x[1])};
  sent.push(o);if(e&&(!e.sentAt||at>=e.sentAt)){e.offered=true;e.sentAt=at;e.offerNo=o.offerNo;e.value=value}});
 // ---- CRR: one offer (offer no. in "Remarks From Mgmt") can span several product rows
 const groups={};
 C.forEach(r=>{const x=v(r),offerNo=txt(x[19]),key=offerNo?lc(offerNo)+'|'+lc(x[3]):'row'+r.row,st13=lc(x[13]),st27=lc(x[27]);
  const won=st13==='order received'||st27==='order received'||lc(x[9])==='yes',lostF=!won&&(st13==='order not received'||st27==='order not received');
  const g=groups[key]||(groups[key]={kind:'CRR',type:'CRR',no:txt(x[1]),person:canon(x[8]),firm:up(x[2]),dept:txt(x[6]),party:txt(x[3]),offerNo,value:0,ts:pd(x[0]),offered:false,sentAt:null,rows:0,wonN:0,lostN:0,wonAt:null,lostAt:null,why:'',stageTxt:'Open'});
  g.value+=num(x[5])*num(x[18]);g.rows++;const sa=pd(x[21]);if(sa){g.offered=true;g.sentAt=g.sentAt||sa}
  if(won){g.wonN++;const at=lc(x[9])==='yes'?pd(x[0]):pd(x[25]);if(at!=null&&(g.wonAt==null||at<g.wonAt))g.wonAt=at}if(lostF){g.lostN++;g.lostAt=pd(x[29])||pd(x[0]);g.why=g.why||txt(x[31])}});
 Object.values(groups).forEach(g=>{g.won=g.wonN>0;g.lost=!g.won&&g.lostN===g.rows;if(g.offered)sent.push({type:'CRR',person:g.person,firm:g.firm,dept:g.dept,party:g.party,offerNo:g.offerNo,value:g.value,at:g.sentAt,no:g.no});enq.push(g)});
 enq.forEach(e=>{if(e.lost){const i=lostInfo[lc(e.no)]||{};e.value=i.val||e.value;e.lostTo=i.to||'';e.why=i.why||e.why}});
 const visits=F.map(r=>({person:canon(v(r)[6]),at:pd(v(r)[11])||pd(v(r)[9])})).filter(x=>x.at!=null);
 const now0=Date.now();
 // O2C does not expose an enquiry ID. Reuse the PO date window and match the firm when available.
 const salesOrders=new Set();
 if(o2c)enq.forEach(e=>{
  const start=e.sentAt??e.ts??e.wonAt;
  if(!e.won||start==null)return;
  const from=start-30*DAY,to=(e.wonAt??now0)+60*DAY;
  e.pos=(poByParty.get(pkey(e.party))||[]).filter(o=>
   (!o.firm||!e.firm||o.firm===e.firm.replace(/\s*ORDER$/,''))&&o.ts!=null&&o.ts>=from&&o.ts<=to);
  e.pos.forEach(o=>salesOrders.add(o));
 });
 const people=Array.from(new Set([...leads.map(l=>l.person),...enq.map(e=>e.person),...sent.map(s=>s.person),...visits.map(x=>x.person),...orders.map(o=>o.person)].filter(Boolean))).sort((a,b)=>a.localeCompare(b));
 // newest dated activity (never in the future) - used to jump to the last week that has data
 const now=Date.now(),dates=[...leads.map(l=>l.ts),...sent.map(s=>s.at),...enq.map(e=>e.wonAt),...enq.map(e=>e.lostAt),...visits.map(x=>x.at),...orders.map(o=>o.ts)].filter(t=>t&&t<=now);
 return {leads,enq,sent,visits,orders,salesOrders,hasO2C:Boolean(o2c),people,latest:dates.length?Math.max(...dates):null};
}

function report(B,who,w0){
 const mine=p=>!who||p===who;
 const pend=l=>!l.converted&&!l.cancelled;
 const myLeads=B.leads.filter(l=>mine(l.person));
 const pending=myLeads.filter(pend).sort((a,b)=>(a.ts||0)-(b.ts||0));
 const sentW=B.sent.filter(o=>mine(o.person)&&inWeek(o.at,w0)).sort((a,b)=>a.at-b.at);
 const myEnq=B.enq.filter(e=>mine(e.person));
 const received=myEnq.filter(e=>e.won&&inWeek(e.wonAt,w0)).sort((a,b)=>a.wonAt-b.wonAt);
 const lostAll=myEnq.filter(e=>e.lost);
 const lost=lostAll.filter(e=>inWeek(e.lostAt,w0)).sort((a,b)=>a.lostAt-b.lostAt);
 const proc=myEnq.filter(e=>e.offered&&!e.won&&!e.lost).sort((a,b)=>b.value-a.value);
 const wonAll=myEnq.filter(e=>e.won);
 const sum=a=>a.reduce((t,x)=>t+(x.value||0),0);
 // purchase orders booked in Order to Collection this week (the real "orders received" when O2C is connected)
 const poW=B.orders.filter(o=>mine(o.person)&&inWeek(o.ts,w0)).sort((a,b)=>a.ts-b.ts);
 const direct=poW.filter(o=>!B.salesOrders.has(o));
 const recvN=B.hasO2C?poW.length:received.length,recvV=B.hasO2C?sum(poW):sum(received);
 return {
  kpi:{week:myLeads.filter(l=>inWeek(l.ts,w0)).length,pending:pending.length,converted:myLeads.filter(l=>l.converted).length,team:B.leads.filter(pend).length,
   sent:sentW.length,received:recvN,proc:proc.length,lost:lost.length,visits:B.visits.filter(x=>mine(x.person)&&inWeek(x.at,w0)).length},
  pending,sentW,received,direct,proc,lost,lostAll,wonAll,myLeads,myEnq,vals:{sent:sum(sentW),received:recvV,direct:sum(direct),sales:sum(received),proc:sum(proc),lost:sum(lost)},
  winRate:pctOf(wonAll.length,wonAll.length+lostAll.length),convRate:pctOf(myLeads.filter(l=>l.converted).length,myLeads.length)};
}

// ------------------------------------------------------------------ small charts (system colours)
function Bar({label,value,max,color,right}){return <div className="d-bar"><span title={label}>{label}</span><div className="d-bg"><div style={{width:(max?value/max*100:0)+'%',background:color||'linear-gradient(90deg,#6fd3a1,#2fa26c)'}}/></div><b>{right||value}</b></div>}
function Donut({parts,center,sub}){const tot=parts.reduce((a,p)=>a+p.v,0);let acc=0;
 const bg=tot?'conic-gradient('+parts.map(p=>{const a=acc/tot*100;acc+=p.v;return p.c+' '+a+'% '+acc/tot*100+'%'}).join(',')+')':'#e4efe8';
 return <div className="d-donutw"><div className="d-donut" style={{background:bg}}><div><b>{center}</b><small>{sub}</small></div></div><ul>{parts.map(p=><li key={p.l}><i style={{background:p.c}}/>{p.l}<b>{p.v}</b></li>)}</ul></div>}
function TrendChart({weeks,series}){
 const W=640,H=210,pl=30,pb=28,pt=10,pr=8,iw=W-pl-pr,ih=H-pb-pt,max=Math.max(1,...weeks.flatMap(w=>series.map(s=>w[s.k]||0)));
 const step=Math.max(1,Math.ceil(max/4)),top=step*4,gw=iw/weeks.length,bw=Math.min(16,(gw-8)/series.length);
 return <div><svg viewBox={`0 0 ${W} ${H}`} className="wr-svg" role="img" aria-label="Weekly trend">
  {[0,1,2,3,4].map(i=>{const y=pt+ih-i/4*ih;return <g key={i}><line x1={pl} x2={W-pr} y1={y} y2={y} stroke="#e4efe8"/><text x={pl-6} y={y+4} textAnchor="end" fontSize="10" fill="#6f8a7c">{i*step}</text></g>})}
  {weeks.map((w,i)=>{const gx=pl+i*gw+(gw-bw*series.length)/2;return <g key={i}>
   {series.map((s,j)=>{const val=w[s.k]||0,h=val/top*ih;return <rect key={s.k} x={gx+j*bw} y={pt+ih-h} width={bw-2} height={Math.max(h,val?2:0)} rx="3" fill={s.c}><title>{s.l}: {val} (week of {w.label})</title></rect>})}
   <text x={pl+i*gw+gw/2} y={H-9} textAnchor="middle" fontSize="10" fill={w.cur?'#143f2f':'#6f8a7c'} fontWeight={w.cur?'bold':'normal'}>{w.label}</text></g>})}
 </svg><div className="wr-legend">{series.map(s=><span key={s.k}><i style={{background:s.c}}/>{s.l}</span>)}</div></div>}
function Delta({cur,prev,invert}){if(prev==null)return null;const d=cur-prev;if(!d)return <span className="wr-d flat">= same as last week</span>;const good=invert?d<0:d>0;return <span className={'wr-d '+(good?'up':'down')}>{d>0?'▲':'▼'} {Math.abs(d)} vs last week</span>}
function Kpi({k,v,s,t,ic,bar,delta}){return <article className={'k-'+t}><div className="k-top"><span>{k}</span><i className="k-ic"><Icon name={ic} size={17}/></i></div><strong>{v}</strong><small>{s}</small>{delta}{bar!==undefined&&<div className="k-bar"><div style={{width:Math.min(100,Math.round((bar||0)*100))+'%'}}/></div>}</article>}
function Card({title,sub,children,cls}){return <div className={'d-card d-small '+(cls||'')}><h3>{title}</h3><p>{sub}</p>{children}</div>}
function Tbl({rows,cols,empty,title,count,total,scroll}){return <div className="wr-block"><h2 className="d-title">{title}{count!=null&&<em className="wr-count">{count}</em>}{total?<em className="wr-count wr-total">{total}</em>:null}</h2>{rows.length?<div className={"table wr-t"+(scroll&&rows.length>scroll?" wr-scroll":"")} style={scroll&&rows.length>scroll?{maxHeight:"calc(50px + "+scroll+" * 43px)"}:undefined}><table><thead><tr><th>S. No</th>{cols.map(c=><th key={c[0]}>{c[0]}</th>)}</tr></thead><tbody>{rows.map((x,i)=><tr key={i}><td>{i+1}</td>{cols.map(c=><td key={c[0]} className={c[2]||''}>{c[1](x)}</td>)}</tr>)}</tbody></table></div>:<p className="empty">{empty}</p>}</div>}

export function WeeklyReport({user}){
 const [data,setData]=useState({}),[loading,setLoading]=useState(true),[err,setErr]=useState(''),[w0,setW0]=useState(()=>mondayOf(Date.now())),[who,setWho]=useState(''),[copied,setCopied]=useState(false);
 const [o2c,setO2c]=useState(null),[o2cMsg,setO2cMsg]=useState('');
 async function load(){setLoading(true);setErr('');
  const [res,po]=await Promise.all([Promise.allSettled(SHEETS.map(n=>call('originalList',{sheet:n}))),call('o2cWeekly',{}).then(r=>({ok:r}),e=>({err:e.message||String(e)}))]);
  const d={},bad=[];res.forEach((r,i)=>{if(r.status==='fulfilled')d[SHEETS[i]]=r.value?.rows||[];else bad.push(SHEETS[i])});setData(d);
  if(po.ok){setO2c(po.ok.rows||[]);setO2cMsg('')}else{setO2c(null);setO2cMsg(po.err)}
  if(bad.length)setErr('Could not load: '+bad.join(', ')+' (no access or server error) - those parts of the report may be empty.');setLoading(false)}
 useEffect(()=>{load()},[]);
 const B=useMemo(()=>build(data,o2c),[data,o2c]);
 useEffect(()=>{if(!who&&user&&user.role!=='Admin'&&B.people.length){const me=B.people.find(p=>{const a=p.toLowerCase(),n=txt(user.name).toLowerCase(),u=txt(user.username).toLowerCase();return a===n||a===u||(n&&a.split(/\s+/)[0]===n.split(/\s+/)[0]&&a.split(/\s+/).pop()===n.split(/\s+/).pop())});if(me)setWho(me)}},[B.people]);
 const R=useMemo(()=>report(B,who,w0),[B,who,w0]);
 const P=useMemo(()=>report(B,who,w0-7*DAY).kpi,[B,who,w0]);
 const thisWeek=mondayOf(Date.now()),shift=n=>setW0(w=>w+n*7*DAY);
 const label=fmtShort(w0)+' – '+fmtShort(w0+6*DAY);
 const {kpi,vals}=R;
 const quiet=!kpi.week&&!kpi.sent&&!kpi.received&&!kpi.lost&&!kpi.visits,latestWeek=B.latest?mondayOf(B.latest):null;
 const trend=useMemo(()=>Array.from({length:8},(_,i)=>{const w=w0-(7-i)*7*DAY,k=report(B,who,w).kpi;return {label:fmtDM(w),cur:i===7,leads:k.week,sent:k.sent,won:k.received,lost:k.lost}}),[B,who,w0]);
 const team=useMemo(()=>who?[]:B.people.map(p=>{const r=report(B,p,w0);return {name:p,...r.kpi,procVal:r.vals.proc,wonVal:r.vals.received,winRate:r.winRate}}).filter(t=>t.week||t.pending||t.sent||t.received||t.proc||t.lost||t.visits).sort((a,b)=>b.received-a.received||b.sent-a.sent||b.week-a.week||b.pending-a.pending),[B,who,w0]);
 const now=Date.now(),age=l=>l.ts?Math.floor((now-l.ts)/DAY):null;
 const ageBuckets=[['0 – 30 days',0,30,GREEN],['31 – 90 days',31,90,AMBER],['91 – 180 days',91,180,'#e8833a'],['Over 180 days',181,1e9,RED]].map(([l,a,b,c])=>({l,c,v:R.pending.filter(x=>{const d=age(x);return d!=null&&d>=a&&d<=b}).length}));
 const group=(arr,f,top=6)=>{const m={};arr.forEach(x=>{const k=f(x)||'—';m[k]=(m[k]||0)+1});return Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,top)};
 const byDept=group(R.pending,x=>x.dept),byWork=group(R.pending,x=>x.work),whyLost=group(R.lostAll,x=>why(x.why));
 const topProc=R.proc.filter(x=>x.value).slice(0,6);
 const funnel=[['Leads received',R.myLeads.length],['Converted to enquiry',kpi.converted],['Enquiries (CRR + NBD)',R.myEnq.length],['Offer sent',R.myEnq.filter(e=>e.offered).length],['Order received',R.wonAll.length]];
 const insights=[];
 if(kpi.pending){const old=R.pending.filter(x=>(age(x)||0)>90).length;if(old)insights.push(['a',old+' of '+kpi.pending+' pending leads are older than 90 days – follow up or close them.'])}
 const stale=R.proc.filter(x=>x.sentAt&&(now-x.sentAt)/DAY>30);if(stale.length)insights.push(['a',stale.length+' offer(s) have been open for more than 30 days'+(stale.reduce((t,x)=>t+x.value,0)?' ('+compact(stale.reduce((t,x)=>t+x.value,0))+')':'')+' – chase the customer.']);
 if(R.proc[0]&&R.proc[0].value)insights.push(['b','Biggest open offer: '+R.proc[0].party+' – '+compact(R.proc[0].value)+'.']);
 if(B.hasO2C){const nb=R.wonAll.filter(e=>e.wonAt&&now-e.wonAt<60*DAY&&!(e.pos&&e.pos.length));if(nb.length)insights.push(['a',nb.length+' enquiry(ies) won in the last 60 days have no purchase order in Order to Collection yet: '+nb.slice(0,3).map(e=>e.party).join(', ')+(nb.length>3?'…':'')+'.'])}
 if(R.winRate!==null)insights.push([R.winRate>=50?'g':'r','Overall win rate '+R.winRate+'% ('+R.wonAll.length+' won, '+R.lostAll.length+' lost).']);
 if(whyLost[0]&&whyLost[0][1]>1)insights.push(['r','Most common reason for lost orders: '+whyLost[0][0]+' ('+whyLost[0][1]+').']);
 if(kpi.received>P.received)insights.push(['g','Orders received are up: '+kpi.received+' this week vs '+P.received+' last week.']);
 if(R.lost.length)insights.push(['r',R.lost.length+' order(s) lost this week'+(vals.lost?' worth '+compact(vals.lost):'')+'.']);
 function copy(){const t=['*'+(who||'ALL TEAM')+' – Weekly Report ('+label+')*','',
  'Leads received this week: '+kpi.week,'Total pending leads: '+kpi.pending,'Leads converted into enquiry: '+kpi.converted,'Field visits this week: '+kpi.visits,'',
  'Offers sent this week: '+kpi.sent+(vals.sent?' ('+compact(vals.sent)+')':''),
  'Direct orders received (O2C): '+(canShowDirect?R.direct.length+(vals.direct?' ('+compact(vals.direct)+')':''):'Unavailable'),
  'Sales orders received (CRR / NBD): '+R.received.length+(vals.sales?' ('+compact(vals.sales)+')':''),
  'Orders in process: '+kpi.proc+(vals.proc?' ('+compact(vals.proc)+')':''),'Orders lost: '+kpi.lost+(vals.lost?' ('+compact(vals.lost)+')':'')].join('\n');
  navigator.clipboard.writeText(t).then(()=>{setCopied(true);setTimeout(()=>setCopied(false),2000)})}
 const base=[['Firm',x=>x.firm],['Type',x=>x.type?<span className={'pill '+(x.type==='CRR'?'b':'g')}>{x.type}</span>:''],['Dept.',x=>x.dept],['Company Name',x=>x.party,'wr-wrap']];
 const open=x=>x.sentAt?Math.floor((now-x.sentAt)/DAY):null;
 const ready=!loading||Object.keys(data).length>0;
 const canShowDirect=B.hasO2C&&Array.isArray(data.Crr)&&Array.isArray(data['Nbd Enquiry']);
 return <section className="dash dash2 wr">
  <div className="pagehead"><div><h1>{who||'All Sales Persons'}</h1><span className="d-sub">Weekly report · {label}{w0===thisWeek?' (this week)':''} · <i className="d-livedot"/>live</span></div>
   <div className="headact">
    <select aria-label="Sales person" value={who} onChange={e=>setWho(e.target.value)}><option value="">All sales persons (team)</option>{B.people.map(p=><option key={p}>{p}</option>)}</select>
    <button onClick={()=>shift(-1)} title="Previous week" aria-label="Previous week"><Icon name="left" size={14}/></button>
    <button onClick={()=>setW0(thisWeek)} disabled={w0===thisWeek}>This week</button>
    <button onClick={()=>shift(1)} disabled={w0>=thisWeek} title="Next week" aria-label="Next week"><Icon name="right" size={14}/></button>
    <button onClick={load} disabled={loading}><Icon name="refresh" size={14}/>{loading?'Loading…':'Refresh'}</button>
    <button onClick={copy}>{copied?'Copied ✓':'Copy summary'}</button>
    <button className="wr-print" onClick={()=>window.print()}><Icon name="doc" size={14}/>Print / PDF</button>
   </div></div>
  {err&&<div className="error" role="alert">{err}</div>}
  {ready&&!B.hasO2C&&<div className="wr-quiet"><span><b>Order to Collection is not connected</b> – "Total received order" is counted from CRR / NBD enquiries instead of real purchase orders.{o2cMsg?' ('+clip(o2cMsg,110)+')':''}</span></div>}
  {ready&&quiet&&latestWeek!=null&&latestWeek<w0&&<div className="wr-quiet"><span>No activity in this week for {who||'the team'}. Latest activity was in the week of <b>{fmtShort(latestWeek)}</b>.</span><button onClick={()=>setW0(latestWeek)}>Go to that week</button></div>}
  {!ready?<p className="empty">Loading report…</p>:<>
  <h2 className="d-title">Up-coming Leads</h2>
  <div className="d-kpis d-kpis5">
   <Kpi k="Leads received this week" v={kpi.week} s="New leads added" t="b" ic="plus" delta={<Delta cur={kpi.week} prev={P.week}/>}/>
   <Kpi k="Total pending leads" v={kpi.pending} s={'Team total '+kpi.team} t="a" ic="clock" bar={kpi.team?kpi.pending/kpi.team:0}/>
   <Kpi k="Converted into enquiry" v={kpi.converted} s={R.convRate!==null?R.convRate+'% of all leads':'—'} t="g" ic="check" bar={(R.convRate||0)/100}/>
   <Kpi k="Field visits this week" v={kpi.visits} s="Visits done" t="b" ic="truck" delta={<Delta cur={kpi.visits} prev={P.visits}/>}/>
   <Kpi k="Overall win rate" v={R.winRate===null?'—':R.winRate+'%'} s={R.wonAll.length+' won · '+R.lostAll.length+' lost'} t={R.winRate!==null&&R.winRate<40?'r':'g'} ic="trend" bar={(R.winRate||0)/100}/>
  </div>
  {insights.length>0&&<div className="d-card d-small wr-ins"><h3>Highlights</h3><ul>{insights.map(([t,s],i)=><li key={i}><span className={'pill '+t}>{t==='g'?'Good':t==='r'?'Watch':t==='a'?'Action':'Info'}</span>{s}</li>)}</ul></div>}
  <div className="d-pair">
   <Card title="Last 8 weeks" sub="Leads, offers sent, orders won and lost per week"><TrendChart weeks={trend} series={[{k:'leads',l:'Leads',c:BLUE},{k:'sent',l:'Offers sent',c:AMBER},{k:'won',l:'Orders won',c:GREEN},{k:'lost',l:'Orders lost',c:RED}]}/></Card>
   <Card title="Overall funnel" sub="Lead → enquiry → offer → order (all time)">{funnel.map((f,i)=><Bar key={f[0]} label={f[0]} value={f[1]} max={Math.max(1,...funnel.map(x=>x[1]))} color={i===4?'linear-gradient(90deg,#6fd3a1,#2fa26c)':'linear-gradient(90deg,#9db8f5,#3557c5)'} right={f[1]+(i&&funnel[i-1][1]?' · '+Math.min(100,pctOf(f[1],funnel[i-1][1]))+'%':'')}/>)}</Card>
  </div>
  <div className="d-grid wr-g3">
   <Card title="Pending lead ageing" sub="Days since the lead was received">{ageBuckets.map(b=><Bar key={b.l} label={b.l} value={b.v} max={Math.max(1,...ageBuckets.map(x=>x.v))} color={b.c}/>)}</Card>
   <Card title="Pending by department" sub="Top departments">{byDept.length?byDept.map(([l,v])=><Bar key={l} label={l} value={v} max={byDept[0][1]}/>):<p className="empty">No pending leads</p>}</Card>
   <Card title="Pending by work type" sub="Project / relining / patching…">{byWork.length?byWork.map(([l,v])=><Bar key={l} label={l} value={v} max={byWork[0][1]} color="linear-gradient(90deg,#9db8f5,#3557c5)"/>):<p className="empty">No pending leads</p>}</Card>
  </div>
  <Tbl scroll={20} title="Pending Leads" count={R.pending.length} rows={R.pending} empty="No pending leads."
   cols={[['Date',x=>fmtD(x.ts)],['Firm',x=>x.firm],['Name Of The Company',x=>x.party,'wr-wrap'],['Dept.',x=>x.dept],['Work Type',x=>x.work],['Location',x=>x.loc,'wr-wrap'],['Remark',x=>x.remark,'wr-wrap'],['Age',x=>{const d=age(x);return d==null?'':<span className={'pill '+(d>180?'r':d>90?'a':'n')}>{d} d</span>}],['Status',x=>x.status,'wr-wrap wr-wide']]}/>

  <h2 className="d-title">Offer Update</h2>
  <div className="d-kpis d-kpis5 wr-k4">
   <Kpi k="This week total sent offer" v={kpi.sent} s={vals.sent?compact(vals.sent):'Offers sent'} t="b" ic="mail" delta={<Delta cur={kpi.sent} prev={P.sent}/>}/>
   <Kpi k="Total received order" v={kpi.received} s={(vals.received?compact(vals.received)+' · ':'')+(B.hasO2C?'PO booked (O2C)':'won in enquiries')} t="g" ic="check" delta={<Delta cur={kpi.received} prev={P.received}/>}/>
   <Kpi k="Order in process" v={kpi.proc} s={vals.proc?compact(vals.proc)+' open':'Open offers'} t="a" ic="clock"/>
   <Kpi k="Order lost" v={kpi.lost} s={vals.lost?compact(vals.lost):'Lost this week'} t="r" ic="alert" delta={<Delta cur={kpi.lost} prev={P.lost} invert/>}/>
  </div>
  <div className="d-pair">
   <Card title="Offer outcome" sub="Orders received / lost this week + open offers"><Donut center={kpi.received+kpi.proc+kpi.lost} sub="offers" parts={[{l:'Order received',v:kpi.received,c:GREEN},{l:'In process',v:kpi.proc,c:AMBER},{l:'Lost',v:kpi.lost,c:RED}]}/></Card>
   <Card title="Open pipeline – biggest offers" sub="Order in process, by offer value">{topProc.length?topProc.map(x=><Bar key={x.offerNo+x.party} label={x.party||x.no} value={x.value} max={topProc[0].value} color="linear-gradient(90deg,#f0b35a,#e5a93c)" right={compact(x.value)}/>):<p className="empty">No offer values yet</p>}{whyLost.length>0&&<><h3 className="wr-sub">Why we lose orders (all time)</h3>{whyLost.map(([l,v])=><Bar key={l} label={l} value={v} max={whyLost[0][1]} color="linear-gradient(90deg,#f19aa7,#e0566a)"/>)}</>}</Card>
  </div>
  <Tbl title="Offers sent this week" count={R.sentW.length} total={vals.sent?compact(vals.sent):''} rows={R.sentW} empty="No offer was sent this week." cols={[...base,['Offer No',x=>x.offerNo],['Sent on',x=>fmtD(x.at)],['Offer Value',x=>money(x.value),'num']]}/>
  {canShowDirect?<Tbl title="Direct Orders Received (O2C)" count={R.direct.length} total={vals.direct?compact(vals.direct):''} rows={R.direct} empty="No direct O2C orders received this week."
   cols={[['Firm',x=>x.firm],['Company Name',x=>x.party,'wr-wrap'],['PO no',x=>x.po],['DO no',x=>x.do],['Products',x=>clip(x.products.join(', '),70),'wr-wrap'],['Received at',x=>fmtReceived(x.ts)],['PO Value (basic)',x=>money(x.value),'num'],['Delivery',x=><span className={'pill '+(x.state==='Delivered'?'g':x.state==='Part delivered'?'a':'b')}>{x.state.toUpperCase()}</span>]]}/>:<p className="empty">Direct order reporting requires O2C, CRR and NBD data.</p>}
  <Tbl title="Sales Orders Received (CRR / NBD)" count={R.received.length} total={vals.sales?compact(vals.sales):''} rows={R.received} empty="No sales orders with a receive timestamp this week."
   cols={[...base,['Offer no',x=>x.offerNo||x.no],['Received at',x=>fmtReceived(x.wonAt)],['Offer Value',x=>money(x.value),'num'],...(B.hasO2C?[['PO in O2C',x=>x.pos&&x.pos.length?<span className="pill g" title={x.pos.map(o=>o.do).join(', ')}>{[...new Set(x.pos.map(o=>o.po))].slice(0,2).join(', ')}</span>:<span className="pill a">NO MATCH</span>]]:[]),['Status',()=><span className="pill g">ORDER RECEIVED</span>]]}/>
  {canShowDirect&&<p className="empty">Direct orders are O2C bookings with no Sales enquiry match by customer, firm where available, and date range.</p>}
  <Tbl scroll={20} title="Order In Process" count={R.proc.length} total={vals.proc?compact(vals.proc):''} rows={R.proc} empty="No open offers." cols={[...base,['Offer Value',x=>money(x.value),'num'],['Offer no',x=>x.offerNo||x.no],['Sent on',x=>fmtD(x.sentAt)],['Open for',x=>{const d=open(x);return d==null?'':<span className={'pill '+(d>60?'r':d>30?'a':'n')}>{d} d</span>}],['Status',()=><span className="pill a">IN PROCESS</span>],['Stage',x=>x.stageTxt,'wr-wrap']]}/>
  <Tbl title="Order Lost" count={R.lost.length} total={vals.lost?compact(vals.lost):''} rows={R.lost} empty="No order lost this week." cols={[...base,['Offer Value',x=>money(x.value),'num'],['Offer no',x=>x.offerNo||x.no],['Lost on',x=>fmtD(x.lostAt)],['Status',()=><span className="pill r">LOST</span>],['Remark',x=>[clip(x.why,120),x.lostTo?'(Given to '+x.lostTo+')':''].filter(Boolean).join(' '),'wr-wrap wr-wide']]}/>

  {!who&&team.length>0&&<div className="wr-block"><h2 className="d-title">Sales team – this week</h2><div className="table wr-t"><table><thead><tr><th>Sales person</th><th>New leads</th><th>Pending leads</th><th>Visits</th><th>Offers sent</th><th>Orders won</th><th>Won value</th><th>In process</th><th>Lost</th><th>Win rate</th></tr></thead>
   <tbody>{team.map(t=><tr key={t.name} className="d-row" onClick={()=>{setWho(t.name);document.querySelector('main')?.scrollTo({top:0,behavior:'smooth'})}}><td><b>{t.name}</b></td><td>{t.week}</td><td><span className="pill a">{t.pending}</span></td><td>{t.visits}</td><td>{t.sent}</td><td><span className="pill g">{t.received}</span></td><td>{t.wonVal?compact(t.wonVal):'—'}</td><td>{t.proc}{t.procVal?' · '+compact(t.procVal):''}</td><td><span className={'pill '+(t.lost?'r':'n')}>{t.lost}</span></td><td>{t.winRate===null?'—':<b className={t.winRate>=50?'wr-good':'wr-low'}>{t.winRate}%</b>}</td></tr>)}</tbody></table></div><p className="d-more">Click a sales person to open their report.</p></div>}
  </>}
 </section>
}
