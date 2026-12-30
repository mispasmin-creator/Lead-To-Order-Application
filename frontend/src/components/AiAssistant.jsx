import {React,useState,useEffect,useRef} from '../runtime.js';
import {call} from '../services/api.js';
import {Icon} from './Icon.jsx';

// Chat page for the AI Assistant. The backend (Code.gs aiAsk) reads only the data this user may open; the OpenAI key stays on the server.
// One-tap follow-ups under the latest answer. They are ordinary questions, so the data is read again.
const FOLLOW_UPS=['Isko table mein dikhao','Salesperson-wise breakup do','Is par action plan banao'];
// Data sources are not shown. Answers saved earlier still carry them at the end, so they are cut off.
const SOURCE_MARK='\n\nSources checked (UTC) — ';
const answerText=t=>String(t||'').split(SOURCE_MARK)[0];
const Speech=typeof window!=='undefined'&&(window.SpeechRecognition||window.webkitSpeechRecognition);

// Chat history is not stored permanently.
// The current conversation remains available only during the active session.
// Previous browser-stored chat history is no longer used.

const OLD_KEY = 'sg_ai_chat';
const OLD_STORE = 'sg_ai_chats_';

// Record IDs in answers -> clickable (opens the record in its module). TEST- prefixed test IDs work too.
const ID_RE=/\b(?:TEST-)?(?:LE|LD|CRR|NBD|OFF|KYC|Kyc|VIS|CN|CASE|CMP|FV)-[A-Za-z0-9]+\b/g;
const SHEET_OF={LE:'Lead',LD:'Lead',CRR:'Crr',NBD:'Nbd Enquiry',OFF:'Offer Fms',KYC:'Customer Kyc',VIS:'Customer Visit',CN:'Campaign',CASE:'Order Not Received',CMP:'Complaint Tracker',FV:'Field Visit'};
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


// ---- Copy / export of one answer ----
// tables in the markdown answer -> arrays of rows
function mdTables(text){const out=[];let cur=null;String(text||'').replace(/\r/g,'').split('\n').forEach(l=>{if(/^\s*\|.*\|\s*$/.test(l)){if(/^\s*\|?\s*:?-{2,}/.test(l))return;const cells=l.trim().replace(/^\||\|$/g,'').split('|').map(c=>c.trim().replace(/\*\*/g,''));if(!cur){cur=[];out.push(cur)}cur.push(cells)}else cur=null});return out}
const plain=t=>String(t||'').replace(/\*\*/g,'');
const fileName=(ext)=>'AI-Answer-'+new Date().toISOString().slice(0,16).replace(/[T:]/g,'-')+'.'+ext;
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
const PRINT_CSS='body{font-family:Segoe UI,Arial,sans-serif;color:#1f2937;margin:24px;font-size:12px}h1{font-size:17px;margin:0 0 4px}.sub{color:#6b7280;margin-bottom:14px}table{border-collapse:collapse;width:100%;margin:8px 0}th,td{border:1px solid #d1d5db;padding:5px 7px;text-align:left;vertical-align:top}th{background:#e7edf6}tr:nth-child(even) td{background:#f9fafb}p{margin:5px 0}h4{margin:10px 0 4px}button{all:unset}.ai-gap{height:6px}@page{margin:12mm}';
// PDF: print the rendered answer in a hidden frame (browser Save as PDF)
function exportPdf(el,question){if(!el)return;const f=document.createElement('iframe');f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';document.body.appendChild(f);const d=f.contentWindow.document;
 const esc=x=>String(x||'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
 d.open();d.write('<!doctype html><html><head><meta charset="utf-8"><title>AI Assistant</title><style>'+PRINT_CSS+'</style></head><body><h1>Sales Growth - AI Assistant</h1><div class="sub">'+(question?'Q: '+esc(question)+' · ':'')+new Date().toLocaleString()+'</div>'+el.innerHTML+'</body></html>');d.close();
 setTimeout(()=>{f.contentWindow.focus();f.contentWindow.print();setTimeout(()=>f.remove(),60000)},300)}
// Excel: every table of the answer in one .csv (opens in Excel); no table -> the text
function exportExcel(text){const tables=mdTables(text);const q=v=>'"'+String(v).replace(/"/g,'""')+'"';
 const rows=tables.length?tables.flatMap((t,i)=>(i?[[]]:[]).concat(t)):plain(text).split('\n').map(l=>[l]);
 download(new Blob(['\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),fileName('csv'))}
// Copy: rich (tables paste as tables in Excel / Word / mail) + plain text
async function copyRich(el,text){const t=plain(text);try{if(el&&window.ClipboardItem){await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob(['<meta charset="utf-8">'+el.innerHTML],{type:'text/html'}),'text/plain':new Blob([t],{type:'text/plain'})})]);return}}catch{}await navigator.clipboard.writeText(t)}

export function AiAssistant({user,onOpenRecord,open,onMinimize,onReply,full,onExpand}){
 const [listening,setListening]=useState(false),[micNote,setMicNote]=useState('');
 const mic=useRef(null);
 const stopMic=()=>{const r=mic.current;mic.current=null;if(r){r.onresult=r.onerror=r.onend=null;r.abort()}setListening(false)};
 // Voice typing: fills the box only, the user checks the text and presses Send
 function toggleMic(){
  if(mic.current){mic.current.stop();return}
  const r=new Speech(),before=q.trim();
  r.lang='en-IN';r.interimResults=true;
  r.onresult=e=>setQ((before?before+' ':'')+Array.from(e.results,x=>x[0].transcript).join(''));
  r.onerror=e=>setMicNote(e.error==='not-allowed'?'Mic ki permission band hai. Browser mein allow karein.':'Awaaz samajh nahi aayi. Dobara bolein.');
  r.onend=()=>{mic.current=null;setListening(false);box.current?.focus()};
  setMicNote('');mic.current=r;setListening(true);
  try{r.start()}catch{stopMic()}
 }
 useEffect(()=>{if(!open)stopMic()},[open]);
 useEffect(()=>stopMic,[]);
 const [sound,setSound]=useState(true);
 const audio=useRef(null);
 function prepareSound(){
  try{
   const Context=window.AudioContext||window.webkitAudioContext;
   if(!Context)return;
   audio.current??=new Context();
   audio.current.resume().catch(()=>{});
  }catch{}
 }
 useEffect(()=>()=>{audio.current?.close().catch(()=>{});audio.current=null},[]);
 const [msgs,setMsgs]=useState([]);
 const [q,setQ]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState(''),[copied,setCopied]=useState(-1);
 const end=useRef(null),box=useRef(null);
 useEffect(()=>{try{Object.keys(localStorage).filter(k=>k.indexOf(OLD_STORE)===0).forEach(k=>localStorage.removeItem(k));sessionStorage.removeItem(OLD_KEY)}catch{}},[]);
 useEffect(()=>{if(open&&(msgs.length||busy))end.current&&end.current.scrollIntoView({behavior:'smooth',block:'end'})},[msgs.length,busy,open]); // welcome screen stays at the top
 const newChat=()=>{if(busy)return;stopMic();setMsgs([]);setErr('');setQ('');box.current&&box.current.focus()};
 useEffect(()=>{const t=box.current;if(t){t.style.height='auto';t.style.height=Math.min(160,t.scrollHeight)+'px'}},[q,open]);
 useEffect(()=>{if(open)box.current?.focus({preventScroll:true})},[open]);
 useEffect(()=>{
  if(msgs.at(-1)?.role!=='assistant')return;
  onReply();
  const ctx=audio.current;
  if(!sound||ctx?.state!=='running')return;
  [784,988].forEach((hz,i)=>{
   const start=ctx.currentTime+i*0.19;
   const tone=ctx.createOscillator(),volume=ctx.createGain();
   tone.frequency.value=hz;
   volume.gain.setValueAtTime(0,start);
   volume.gain.linearRampToValueAtTime(0.065,start+0.012);
   volume.gain.exponentialRampToValueAtTime(0.0001,start+0.36);
   tone.connect(volume).connect(ctx.destination);
   tone.start(start);
   tone.stop(start+0.37);
  });
 },[msgs]);
 async function ask(text){const question=String(text??q).trim();if(!question||busy)return;if(sound)prepareSound();stopMic();setMicNote('');setErr('');setQ('');
  const history=msgs.map(m=>({role:m.role,content:m.content}));setMsgs(m=>[...m,{role:'user',content:question,at:Date.now()}]);setBusy(true);
  try{const r=await call('aiAsk',{question,history});setMsgs(m=>[...m,{role:'assistant',content:r.answer||'(no answer)',at:Date.now()}])}
  catch(e){setErr(e.message);setMsgs(m=>m.slice(0,-1));setQ(question)}
  finally{setBusy(false);box.current&&box.current.focus()}}
 const copy=async(t,i)=>{try{await copyRich(document.getElementById('ai-ans-'+i),t);setCopied(i);setTimeout(()=>setCopied(-1),1500)}catch{}};
 const qOf=i=>{for(let k=i-1;k>=0;k--)if(msgs[k].role==='user')return msgs[k].content;return ''};
 const time=t=>t?new Date(t).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'';
 const hr=new Date().getHours(),greet=hr<12?'Good morning':hr<17?'Good afternoon':'Good evening',first=String(user.name||user.username||'').trim().split(/\s+/)[0];
 const showWelcome=!busy&&msgs.length===0;
 return <section className="ai-page ai-noside">
  <div className="ai-main">
  <div className="ai-top"><span className="ai-top-logo"><Icon name="ai" size={18}/></span><div><h1>AI Assistant</h1><span className="ai-live"><i/>Live data · read-only</span></div><div className="headact"><button type="button" aria-label="Reply sound" aria-pressed={sound} title={sound?"Mute replies":"Enable reply sound"} onClick={()=>{if(!sound)prepareSound();setSound(!sound)}}>{sound?"🔊":"🔇"}</button>{msgs.length>0&&<button onClick={newChat} disabled={busy}><Icon name="plus" size={15}/> New chat</button>}{!full&&<><button type="button" aria-label="Open full page" title="Full page mein kholein" onClick={onExpand}><Icon name="expand" size={15}/></button><button type="button" aria-label="Minimize chat" title="Minimize chat" onClick={onMinimize}>−</button></>}</div></div>
  <div className="ai-scroll"><div className="ai-chat">
   {showWelcome&&<div className="ai-welcome">
    <div className="ai-hero"><span className="ai-logo"><Icon name="ai" size={26}/></span><div><h2>{greet}, {first}! 👋</h2>
     <p>Ask me anything about leads, enquiries, offers, orders, visits, or pending tasks. I provide answers based on your <b>live data</b> without making any changes.</p></div>
     <div className="ai-feats"><span><Icon name="trend" size={14}/>Live data</span><span><Icon name="lock" size={14}/>I only read the data; I don't make any changes.</span><span><Icon name="doc" size={14}/>PDF / Excel export</span></div></div></div>}
   {msgs.map((m,i)=><div key={i} className={'ai-msg '+m.role}>{m.role==='assistant'&&<span className="ai-av"><Icon name="ai" size={15}/></span>}
    <div className="ai-col"><div className="ai-bubble" id={'ai-ans-'+i}>{m.role==='assistant'?<Rich text={answerText(m.content)} onOpen={onOpenRecord}/>:m.content}</div>
     <div className="ai-meta">{time(m.at)}{m.role==='user'&&<button type="button" title="Sawaal badal kar dobara poochein" onClick={()=>{setQ(m.content);box.current?.focus()}} disabled={busy}>Edit</button>}{m.role==='assistant'&&<><button type="button" title="Copy (tables paste into Excel / Word / WhatsApp)" onClick={()=>copy(answerText(m.content),i)}>{copied===i?'Copied ✓':'Copy'}</button><button type="button" title="Download as PDF (choose Save as PDF)" onClick={()=>exportPdf(document.getElementById('ai-ans-'+i),qOf(i))}>PDF</button><button type="button" title="Download tables for Excel (.csv)" onClick={()=>exportExcel(answerText(m.content))}>Excel</button></>}</div></div></div>)}
   {!busy&&msgs.at(-1)?.role==='assistant'&&<div className="ai-follow">{FOLLOW_UPS.map(t=><button key={t} type="button" onClick={()=>ask(t)}>{t}</button>)}</div>}
   {busy&&<div className="ai-msg assistant"><span className="ai-av"><Icon name="ai" size={15}/></span><div className="ai-bubble ai-typing"><i/><i/><i/><span>Fetching your data… Please wait…</span></div></div>}
   <div ref={end}/>
  </div></div>
  <div className="ai-dock">
   {err&&<div className="error ai-err" role="alert">{err} <button type="button" onClick={()=>ask()}>Try again</button></div>}
   {micNote&&<p className="ai-micnote" role="status">{micNote}</p>}
   <form className="ai-input" onSubmit={e=>{e.preventDefault();ask()}}>
    <span className="ai-in-ico"><Icon name="ai" size={17}/></span>
    <textarea ref={box} rows={1} value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();ask()}}} disabled={busy} maxLength={2000} aria-label="Your question" placeholder={listening?'Sun raha hoon… boliye':'Apna sawaal likhiye…'}/>
    {Speech&&<button type="button" className="ai-mic" aria-pressed={listening} aria-label={listening?'Stop voice typing':'Start voice typing'} title={listening?'Rokein':'Bol kar likhein'} onClick={toggleMic} disabled={busy}><Icon name="mic" size={18}/></button>}
    <button className="ai-send" disabled={busy||!q.trim()} aria-label="Send" title="Send (Enter)">{busy?<span className="ai-spin"/>:<Icon name="send" size={18}/>}</button>
   </form>
   <p className="ai-foot"><kbd>Enter</kbd> bhejo · <kbd>Shift</kbd>+<kbd>Enter</kbd> nayi line · Record ID par click karke seedha record kholiye</p>
  </div>
  </div>
 </section>
}
