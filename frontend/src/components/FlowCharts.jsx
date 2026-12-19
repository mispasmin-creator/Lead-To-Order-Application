import {React,useState,useMemo} from '../runtime.js';

// ---------------------------------------------------------------------------
// Dashboard charts: data movement (Sankey), conversion tiles, monthly trend.
// Input: rowsOf(sheetName) -> rows [{values:[...]}] already filtered by firm.
// ---------------------------------------------------------------------------
const lc=v=>String(v||'').trim().toLowerCase();
// Entity colours (validated categorical set) + status colours for outcomes.
const C={Leads:'#16a34a',CRR:'#2563eb',NBD:'#d97706',Offers:'#7c3aed',Direct:'#64748b',Won:'#15803d',Lost:'#dc2626',Open:'#94a3b8',Cancelled:'#78716c',Follow:'#a3a3a3'};

export function flowData(rowsOf,include=()=>true){
 // The dashboard displays independent module cohorts. It has no cross-stage ID.
 let excluded=0;
 function groups(name,firm,id,party,person,outcome){
  const by=new Map();
  for(const r of rowsOf(name)){
   const v=r.values;
   if(!lc(v[firm])||!lc(v[id])){if(include(name,r))excluded++;continue}
   const key=JSON.stringify([lc(v[firm]),lc(v[id])]);
   if(!by.has(key))by.set(key,[]);
   by.get(key).push(r);
  }
  const results=[];
  for(const rows of by.values()){
   const first=rows.reduce((a,b)=>Date.parse(b.values[0])<Date.parse(a.values[0])?b:a);
   if(!include(name,first))continue;
   const states=new Set(rows.map(r=>outcome(r.values)).filter(Boolean));
   if(states.has('conflict')||states.size>1||[party,person].some(i=>new Set(rows.map(r=>lc(r.values[i]))).size>1)){excluded++;continue}
   results.push([...states][0]||'open');
  }
  return results;
 }
 const lead=groups('Lead',2,1,5,4,v=>lc(v[20]));
 const status=s=>['order received','order not received'].includes(lc(s))?lc(s):'';
 const crr=groups('Crr',2,1,3,8,v=>lc(v[9])==='yes'&&lc(v[27])==='order not received'?'conflict':lc(v[9])==='yes'?'order received':status(v[27]));
 const nbd=groups('Nbd Enquiry',3,1,8,7,v=>lc(v[35])==='no'?'order not received':status(v[35]));
 const offer=groups('Offer Fms',2,5,3,32,v=>v[27]?'sent':'');
 const count=(rows,s)=>rows.filter(x=>x===s).length;
 const crrWon=count(crr,'order received'),crrLost=count(crr,'order not received'),nbdWon=count(nbd,'order received'),nbdLost=count(nbd,'order not received');
 const lostCases=rowsOf('Order Not Received').filter(r=>include('Order Not Received',r)).length;
 return {lead:lead.length,converted:count(lead,'yes'),crr:crr.length,nbd:nbd.length,crrWon,crrLost,nbdWon,nbdLost,crrOpen:crr.length-crrWon-crrLost,nbdOpen:nbd.length-nbdWon-nbdLost,offers:offer.length,offersSent:count(offer,'sent'),lostCases,excluded};
}

// ---- Sankey: recorded enquiry outcomes only
export function Sankey({f}){
 const [hover,setHover]=useState(null);
 const nodes=[
  {id:'Enquiries',col:0,label:'Enquiries',color:C.Leads},
  {id:'CRR',col:1,label:'CRR enquiry',color:C.CRR},{id:'NBD',col:1,label:'NBD enquiry',color:C.NBD},
  {id:'Won',col:2,label:'CRM order received',color:C.Won},{id:'Lost',col:2,label:'Order not received',color:C.Lost},{id:'Open',col:2,label:'Enquiry in progress',color:C.Open}];
 const links=[['Enquiries','CRR',f.crr],['Enquiries','NBD',f.nbd],
  ['CRR','Won',f.crrWon],['CRR','Lost',f.crrLost],['CRR','Open',f.crrOpen],['NBD','Won',f.nbdWon],['NBD','Lost',f.nbdLost],['NBD','Open',f.nbdOpen]].filter(l=>l[2]>0).map(([s,t,v])=>({s,t,v}));
 if(!links.length)return <p className="empty">No movement yet. Data appears here once leads and enquiries are entered.</p>;
 const W=720,H=220,NW=10,PAD=10,colX=[140,W/2-NW/2,W-205];
 const val=n=>Math.max(links.filter(l=>l.s===n.id).reduce((a,l)=>a+l.v,0),links.filter(l=>l.t===n.id).reduce((a,l)=>a+l.v,0));
 const live=nodes.filter(n=>val(n)>0);
 const colTotal=c=>live.filter(n=>n.col===c).reduce((a,n)=>a+val(n),0);
 const colCount=c=>live.filter(n=>n.col===c).length;
 const scale=Math.min(...[0,1,2].map(c=>colTotal(c)?(H-PAD*(colCount(c)-1))/colTotal(c):Infinity));
 const pos={};[0,1,2].forEach(c=>{let y=0;live.filter(n=>n.col===c).forEach(n=>{const h=Math.max(2,val(n)*scale);pos[n.id]={x:colX[c],y,h,out:y,in:y};y+=h+PAD})});
 const paths=links.map(l=>{const a=pos[l.s],b=pos[l.t],w=Math.max(1.5,l.v*scale);const y0=a.out+w/2,y1=b.in+w/2;a.out+=w;b.in+=w;const x0=a.x+NW,x1=b.x,mx=(x0+x1)/2;return {...l,w,d:`M${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1}`}});
 const name=id=>nodes.find(n=>n.id===id).label;
 return <div className="sankey">
  <svg viewBox={`-4 -4 ${W+8} ${H+8}`} role="img" aria-label="Enquiries and recorded CRM outcomes">
   {paths.map((p,i)=><path key={i} d={p.d} fill="none" stroke={nodes.find(n=>n.id===p.s).color} strokeOpacity={hover===null||hover===i?0.32:0.08} strokeWidth={p.w} onMouseEnter={()=>setHover(i)} onMouseLeave={()=>setHover(null)}><title>{name(p.s)} → {name(p.t)}: {p.v}</title></path>)}
   {live.map(n=>{const p=pos[n.id],left=n.col===0;return <g key={n.id}><rect x={p.x} y={p.y} width={NW} height={p.h} rx="3" fill={n.color}/><text x={left?p.x-8:p.x+NW+8} y={p.y+p.h/2} dy="0.35em" textAnchor={left?'end':'start'} className="sk-label">{n.label} <tspan className="sk-val">{val(n)}</tspan></text></g>})}
  </svg>
  {hover!==null&&<div className="sk-tip">{name(paths[hover].s)} → {name(paths[hover].t)}: <b>{paths[hover].v}</b></div>}
 </div>
}

// ---- conversion tiles
export function Conversion({f}){
 const pct=(a,b)=>b?Math.round(a/b*100)+'%':'—';
 const enq=f.crr+f.nbd,won=f.crrWon+f.nbdWon,lost=f.crrLost+f.nbdLost;
 const tiles=[['Lead enquiry flag',pct(f.converted,f.lead),`${f.converted} of ${f.lead} leads`],['Marked sent',pct(f.offersSent,f.offers),`${f.offersSent} of ${f.offers} offer IDs`],['CRM order rate',pct(won,enq),`${won} of ${enq} enquiries`],['Lost-order cases',String(f.lostCases),'In Order Not Received FMS']];
 return <div className="conv">{tiles.map(([a,b,c],i)=><div key={a} className="conv-tile">{i>0&&<span className="conv-arrow" aria-hidden="true"/>}<span>{a}</span><strong>{b}</strong><small>{c}</small></div>)}</div>
}

// ---- monthly trend of new entries (last 6 months), one line per module
const SERIES=[['Leads','Lead',0],['CRR','Crr',0],['NBD','Nbd Enquiry',0],['Offers','Offer Fms',0]];
function monthKey(s){const t=Date.parse(s);if(isNaN(t))return null;const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}
export function Trend({rowsOf}){
 const [hi,setHi]=useState(null);
 const months=useMemo(()=>{const out=[],d=new Date();d.setDate(1);for(let i=5;i>=0;i--){const x=new Date(d.getFullYear(),d.getMonth()-i,1);out.push({key:x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0'),label:x.toLocaleString('en',{month:'short'})})}return out},[]);
 const series=SERIES.map(([name,sheet])=>{const counts={};rowsOf(sheet).forEach(r=>{const k=monthKey(r.values[0]);if(k)counts[k]=(counts[k]||0)+1});return {name,color:C[name],pts:months.map(m=>counts[m.key]||0)}});
 const max=Math.max(4,...series.flatMap(s=>s.pts));const top=Math.ceil(max/4)*4;
 const W=560,H=200,L=30,R=10,T=10,B=24,iw=W-L-R,ih=H-T-B,x=i=>L+i*iw/(months.length-1),y=v=>T+ih-v/top*ih;
 return <div className="trend">
  <div className="legend">{series.map(s=><span key={s.name}><i style={{background:s.color}}/>{s.name}</span>)}</div>
  <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="New entries per month" onMouseLeave={()=>setHi(null)}>
   {[0,1,2,3,4].map(k=><g key={k}><line x1={L} x2={W-R} y1={y(top*k/4)} y2={y(top*k/4)} className="grid"/><text x={L-6} y={y(top*k/4)} dy="0.35em" textAnchor="end" className="axis">{top*k/4}</text></g>)}
   {months.map((m,i)=><text key={m.key} x={x(i)} y={H-8} textAnchor="middle" className="axis">{m.label}</text>)}
   {hi!==null&&<line x1={x(hi)} x2={x(hi)} y1={T} y2={T+ih} className="cross"/>}
   {series.map(s=><g key={s.name}><polyline fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" points={s.pts.map((v,i)=>x(i)+','+y(v)).join(' ')}/>{s.pts.map((v,i)=><circle key={i} cx={x(i)} cy={y(v)} r={hi===i?5:3.5} fill={s.color} stroke="#fff" strokeWidth="2"/>)}</g>)}
   {months.map((m,i)=><rect key={m.key} x={x(i)-iw/(months.length-1)/2} y={T} width={iw/(months.length-1)} height={ih} fill="transparent" onMouseEnter={()=>setHi(i)}/>)}
  </svg>
  {hi!==null&&<div className="tr-tip"><b>{months[hi].label}</b>{series.map(s=><span key={s.name}><i style={{background:s.color}}/>{s.name}: {s.pts[hi]}</span>)}</div>}
 </div>
}
