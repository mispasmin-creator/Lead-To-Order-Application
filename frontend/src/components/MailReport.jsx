import {React,useState,useEffect} from '../runtime.js';
import {call} from '../services/api.js';

// Dashboard "Offer mails": offers mailed to parties from the sales-coordinator mail IDs, per day / week.
const COLORS=['#2563eb','#d97706']; // one per mail ID (checked with the palette validator)
const dayStart=t=>{const d=new Date(t);d.setHours(0,0,0,0);return d};
const weekStart=t=>{const d=dayStart(t);d.setDate(d.getDate()-(d.getDay()+6)%7);return d}; // Monday
const short=d=>d.toLocaleDateString('en-IN',{day:'numeric',month:'short'});
const when=t=>new Date(t).toLocaleString('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});

export function MailReport(){
 const [data,setData]=useState(null),[err,setErr]=useState(''),[by,setBy]=useState('day'),[box,setBox]=useState(''),[pick,setPick]=useState(null),[more,setMore]=useState(false);
 useEffect(()=>{call('offerMails').then(setData).catch(e=>setErr(e.message))},[]);
 const head=<h2 className="d-title">Offer mails</h2>;
 if(err)return <>{head}<div className="d-card"><p className="empty">Offer mail report could not load: {err}</p></div></>;
 if(!data)return <>{head}<div className="d-card"><p className="empty">Loading…</p></div></>;
 const boxes=data.boxes||[],mails=(data.mails||[]).filter(m=>!box||m.box===box);
 const now=new Date(),today=dayStart(now),week=weekStart(now),month=new Date(now.getFullYear(),now.getMonth(),1);
 const count=from=>mails.filter(m=>new Date(m.at)>=from).length;
 const lastWeek=new Date(week);lastWeek.setDate(week.getDate()-7);
 const prevWeek=mails.filter(m=>{const t=new Date(m.at);return t>=lastWeek&&t<week}).length;
 // the last 14 days or 8 weeks, oldest first
 const cols=Array.from({length:by==='day'?14:8},(_,i)=>{const n=(by==='day'?13:7)-i,a=new Date(by==='day'?today:week);a.setDate(a.getDate()-n*(by==='day'?1:7));const b=new Date(a);b.setDate(a.getDate()+(by==='day'?1:7));
  const list=mails.filter(m=>{const t=new Date(m.at);return t>=a&&t<b});return {key:a.getTime(),label:short(a),title:by==='day'?short(a):'Week of '+short(a),list,per:boxes.map(x=>list.filter(m=>m.box===x).length)}});
 const max=Math.max(1,...cols.map(c=>c.list.length));
 const chosen=cols.find(c=>c.key===pick),rows=chosen?chosen.list:mails,shown=more?rows:rows.slice(0,10);
 const name=x=>x.split('@')[0];
 const color=x=>COLORS[boxes.indexOf(x)%COLORS.length];
 return <>{head}<div className="d-card d-mail">
  <div className="d-fh"><div><h3>Offers sent by mail</h3><p>Sent mails with Offer / Quotation in the subject and an attachment · click a bar to see that {by}</p></div>
   <div className="m-tools"><select aria-label="Mail ID" value={box} onChange={e=>{setBox(e.target.value);setPick(null)}}><option value="">Both mail IDs</option>{boxes.map(x=><option key={x} value={x}>{x}</option>)}</select>
    <div className="d-seg">{[['day','Day'],['week','Week']].map(([k,l])=><button key={k} className={by===k?'on':''} onClick={()=>{setBy(k);setPick(null);setMore(false)}}>{l}</button>)}</div></div></div>
  <div className="m-kpis">{[['Today',count(today)],['This week',count(week)],['Last week',prevWeek],['This month',count(month)]].map(([l,v])=><div key={l}><span>{l}</span><b>{v}</b></div>)}</div>
  <div className="ch-legend">{boxes.map(x=><span key={x}><i style={{background:color(x)}}/>{x} · {data.sync?.[x]?'checked '+when(data.sync[x]):'not connected yet'}</span>)}</div>
  <div className={'m-chart m-'+by}>{cols.map(c=><button key={c.key} type="button" className={'m-col'+(pick===c.key?' on':'')} onClick={()=>{setPick(p=>p===c.key?null:c.key);setMore(false)}} title={c.title+': '+c.list.length+' mails\n'+boxes.map((x,i)=>name(x)+': '+c.per[i]).join('\n')}>
   <span className="m-area"><b>{c.list.length||''}</b><span className="m-stack" style={{height:c.list.length?Math.max(3,c.list.length/max*85)+'%':0}}>{c.per.map((v,i)=>v>0&&<i key={i} style={{flex:v,background:COLORS[i%COLORS.length]}}/>)}</span></span>
   <small>{c.label}</small></button>)}</div>
  <h4>{chosen?chosen.title+' · '+rows.length+' mails':'Recent offer mails'}{chosen&&<button type="button" className="m-link" onClick={()=>setPick(null)}>Show all</button>}</h4>
  {shown.length?<div className="m-table"><table><thead><tr><th>Sent</th><th>Party</th><th>Subject</th><th>From</th></tr></thead><tbody>{shown.map((m,i)=><tr key={i}><td>{when(m.at)}</td><td title={m.to}>{m.party||m.to}</td><td title={m.files}>{m.subject}</td><td><i style={{background:color(m.box)}}/>{name(m.box)}</td></tr>)}</tbody></table></div>:<p className="empty">No offer mails {chosen?'here':'yet'}.</p>}
  {rows.length>10&&<button type="button" className="m-link" onClick={()=>setMore(v=>!v)}>{more?'Show less':'Show all '+rows.length}</button>}
 </div></>
}
