import {React,useState,useEffect,useRef} from '../runtime.js';
import {call} from '../services/api.js';
import {Icon} from './Icon.jsx';

// Chat page for the AI Assistant. The backend (Code.gs aiAsk) reads only the data this user may open; the OpenAI key stays on the server.
const STARTERS=[
 {icon:'clock',text:'Aaj ke overdue kaam kya hain?'},
 {icon:'trend',text:'Is hafte kitni nayi enquiries aayi aur kitne orders mile?'},
 {icon:'users',text:'Sales person wise pending kaam batao'},
 {icon:'truck',text:'Overdue customer visits ki list do'},
 {icon:'id',text:'Aarti Sponge customer ki poori jaankari do'},
 {icon:'mail',text:'NBD follow-up ke liye ek WhatsApp message draft karo'}];
const FOLLOWUPS=['Sirf overdue dikhao','Sales person wise batao','Iska WhatsApp message banao'];
// No chat history: one chat, kept only while the page is open. Old saved chats are removed from the browser.
const OLD_KEY='sg_ai_chat',OLD_STORE='sg_ai_chats_';

// Record IDs in answers -> clickable (opens the record in its module). TEST- prefixed test IDs work too.
const ID_RE=/\b(?:TEST-)?(?:LE|LD|CRR|NBD|OFF|KYC|Kyc|VIS|CN|CASE)-[A-Za-z0-9]+\b/g;
const SHEET_OF={LE:'Lead',LD:'Lead',CRR:'Crr',NBD:'Nbd Enquiry',OFF:'Offer Fms',KYC:'Customer Kyc',VIS:'Customer Visit',CN:'Campaign',CASE:'Order Not Received'};
const sheetOf=id=>SHEET_OF[id.replace(/^TEST-/i,'').split('-')[0].toUpperCase()];

// Small, safe markdown: # headings, **bold**, bullet / numbered lists, | tables |, IDs as links. React escapes all text.
function Rich({text,onOpen}){
 const inline=(s,k)=>String(s).split('**').map((part,i)=>{const kids=[];let last=0;part.replace(ID_RE,(m,off)=>{if(off>last)kids.push(part.slice(last,off));const sh=sheetOf(m);kids.push(sh&&onOpen?<button key={k+'-'+i+'-'+off} type="button" className="ai-id" title={'Open '+m+' in '+sh} onClick={()=>onOpen(sh,m)}>{m}</button>:m);last=off+m.length;return m});if(last<part.length)kids.push(part.slice(last));return i%2?<b key={k+'-'+i}>{kids}</b>:<React.Fragment key={k+'-'+i}>{kids}</React.Fragment>});
 const lines=String(text||'').replace(/\r/g,'').split('\n');const out=[];let i=0;
 while(i<lines.length){const l=lines[i];
  if(/^\s*\|.*\|\s*$/.test(l)){const rows=[];while(i<lines.length&&/^\s*\|.*\|\s*$/.test(lines[i])){rows.push(lines[i]);i++}
   const cells=x=>x.trim().replace(/^\||\|$/g,'').split('|').map(c=>c.trim());const body=rows.filter(x=>!/^\s*\|?\s*:?-{2,}/.test(x));const head=cells(body[0]||'');
   out.push(<div className="ai-tablewrap" key={'t'+i}><table className="ai-table"><thead><tr>{head.map((h,j)=><th key={j}>{inline(h,'h'+i+j)}</th>)}</tr></thead><tbody>{body.slice(1).map((rw,ri)=><tr key={ri}>{cells(rw).map((c,j)=><td key={j}>{inline(c,'c'+i+ri+j)}</td>)}</tr>)}</tbody></table></div>);continue}
  const h=l.match(/^\s*#{1,6}\s+(.*)$/);if(h){out.push(<h4 key={i}>{inline(h[1],'H'+i)}</h4>);i++;continue}
  if(/^\s*(?:[-*•]|[0-9]+[.)])\s+/.test(l)){const items=[];const ordered=/^\s*[0-9]+[.)]/.test(l);while(i<lines.length&&/^\s*(?:[-*•]|[0-9]+[.)])\s+/.test(lines[i])){items.push(lines[i].replace(/^\s*(?:[-*•]|[0-9]+[.)])\s+/,''));i++}
   const L=ordered?'ol':'ul';out.push(<L key={'l'+i}>{items.map((x,j)=><li key={j}>{inline(x,'li'+i+j)}</li>)}</L>);continue}
  out.push(l.trim()?<p key={i}>{inline(l,'p'+i)}</p>:<div key={i} className="ai-gap"/>);i++}
 return <div className="ai-rich">{out}</div>}

export function AiAssistant({user,onOpenRecord}){
 const [msgs,setMsgs]=useState([]);
 const [q,setQ]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState(''),[copied,setCopied]=useState(-1);
 const end=useRef(null),box=useRef(null);
 useEffect(()=>{try{Object.keys(localStorage).filter(k=>k.indexOf(OLD_STORE)===0).forEach(k=>localStorage.removeItem(k));sessionStorage.removeItem(OLD_KEY)}catch{}},[]);
 useEffect(()=>{end.current&&end.current.scrollIntoView({behavior:'smooth',block:'end'})},[msgs.length,busy]);
 const newChat=()=>{if(busy)return;setMsgs([]);setErr('');setQ('');box.current&&box.current.focus()};
 useEffect(()=>{const t=box.current;if(t){t.style.height='auto';t.style.height=Math.min(160,t.scrollHeight)+'px'}},[q]);
 async function ask(text){const question=String(text??q).trim();if(!question||busy)return;setErr('');setQ('');
  const history=msgs.map(m=>({role:m.role,content:m.content}));setMsgs(m=>[...m,{role:'user',content:question,at:Date.now()}]);setBusy(true);
  try{const r=await call('aiAsk',{question,history});setMsgs(m=>[...m,{role:'assistant',content:r.answer||'(no answer)',at:Date.now()}])}
  catch(e){setErr(e.message);setMsgs(m=>m.slice(0,-1));setQ(question)}
  finally{setBusy(false);box.current&&box.current.focus()}}
 const copy=(t,i)=>{try{navigator.clipboard.writeText(t);setCopied(i);setTimeout(()=>setCopied(-1),1500)}catch{}};
 const time=t=>t?new Date(t).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'';
 const lastAi=msgs.length&&msgs[msgs.length-1].role==='assistant';
 return <section className="ai-page ai-noside">
  <div className="ai-main">
  <div className="ai-top"><div><h1>AI Assistant</h1><span className="sheetchip">Asks your live data · read-only</span></div><div className="headact">{msgs.length>0&&<button onClick={newChat} disabled={busy}><Icon name="plus" size={15}/> New chat</button>}</div></div>
  <div className="ai-scroll"><div className="ai-chat">
   {msgs.length===0&&<div className="ai-welcome"><span className="ai-logo"><Icon name="ai" size={26}/></span><h2>Hello! {user.name||user.username}!</h2><p>Ask me anything about leads, enquiries, quotations, visits, campaigns, or pending tasks. I can only access the data visible to you in the app, and I won't make any changes.</p>
    <div className="ai-starters">{STARTERS.map(s=><button key={s.text} type="button" onClick={()=>ask(s.text)}><span><Icon name={s.icon} size={16}/></span>{s.text}</button>)}</div></div>}
   {msgs.map((m,i)=><div key={i} className={'ai-msg '+m.role}>{m.role==='assistant'&&<span className="ai-av"><Icon name="ai" size={15}/></span>}
    <div className="ai-col"><div className="ai-bubble">{m.role==='assistant'?<Rich text={m.content} onOpen={onOpenRecord}/>:m.content}</div>
     <div className="ai-meta">{time(m.at)}{m.role==='assistant'&&<button type="button" onClick={()=>copy(m.content,i)}>{copied===i?'Copied ✓':'Copy'}</button>}</div></div></div>)}
   {busy&&<div className="ai-msg assistant"><span className="ai-av"><Icon name="ai" size={15}/></span><div className="ai-bubble ai-typing"><i/><i/><i/><span>Aapka data dekh raha hoon…</span></div></div>}
   {lastAi&&!busy&&<div className="ai-follow">{FOLLOWUPS.map(f=><button key={f} type="button" onClick={()=>ask(f)}>{f}</button>)}</div>}
   <div ref={end}/>
  </div></div>
  <div className="ai-dock">
   {err&&<div className="error ai-err" role="alert">{err} <button type="button" onClick={()=>ask()}>Try again</button></div>}
   <form className="ai-input" onSubmit={e=>{e.preventDefault();ask()}}>
    <textarea ref={box} rows={1} value={q} placeholder="Type your question here… (Press Enter to send, Shift + Enter for a new line)" onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();ask()}}} disabled={busy} maxLength={2000}/>
    <button className="primary" disabled={busy||!q.trim()} aria-label="Send">{busy?'…':'Send'}</button>
   </form>
   <p className="ai-foot"></p>
  </div>
  </div>
 </section>
}
