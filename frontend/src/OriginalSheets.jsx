import {useChatDrag} from './components/useChatDrag.js';
import {React,useState,useEffect} from './runtime.js';
import schema from './originalSchema.json';
import {call,allowed} from './services/api.js';
import {ORIGINAL_PAGES} from './routes/originalRegistry.js';
import {Icon} from './components/Icon.jsx';
// Pending work per step (same rule as the stage pages): Planned filled + Actual empty, or an open call tracker.
const lc=v=>String(v||'').trim().toLowerCase();
const isPending=(r,s)=>s.call&&s.call.status&&r.follow?r.follow.open:s.tracker?Boolean(r.values[s.tracker.after-1])&&!(lc(r.values[s.tracker.enquiry-1])==='yes'||lc(r.values[s.tracker.action-1])==='cancel'):Boolean(s.actual&&r.values[s.planned-1]&&(s.call&&s.call.status?!(s.call.closeOn||['no','order received']).includes(String(r.values[s.call.status-1]||'').trim().toLowerCase()):!r.values[s.actual-1]));
const stageCounts=(n,rows)=>schema[n].stages.map(s=>(s.actual||s.tracker)?rows.filter(r=>isPending(r,s)).length:null);
import {DailyPlan} from './components/DailyPlan.jsx';
import {Dashboard} from './components/Dashboard.jsx';
import {UserManagement} from './components/UserManagement.jsx';
import {AiAssistant} from './components/AiAssistant.jsx';
import {ChecklistPage} from './components/ChecklistPage.jsx';
import {VisitDashboard} from './components/VisitDashboard.jsx';
import {ReportsPage} from './components/ReportsPage.jsx';

export function OriginalSheets({user,onLogout}){
 const isAdmin=user.role==='Admin';
 const sheets=Object.keys(schema).filter(n=>allowed(user,n));
 const canPlan=sheets.some(n=>['Lead','Crr','Nbd Enquiry','Offer Fms','Customer Visit','Field Visit','Campaign','Order Not Received'].includes(n));
 const [planFilters,setPlanFilters]=useState({}),[fromPlan,setFromPlan]=useState(false);
 function openPlanAction(x,viewOnly){
  if(!sheets.includes(x.module)||!schema[x.module]?.stages[x.stageIndex])return;
  setNote('');setHandoff(null);setFromPlan(true);setSheet(x.module);setStage(x.stageIndex);
  setGroups(g=>g.includes(x.module)?g:[...g,x.module]);
  setJumpId({id:x.id,firm:x.firm,view:viewOnly,action:true,plan:true});setView('sheet');
 }
 function showPlan(){setJumpId(null);setFromPlan(false);setNote('');setView('plan')}
 const canDash=allowed(user,'Dashboard'),canAi=allowed(user,'AI Assistant'),canCk=allowed(user,'Checklist & Delegation'),canVisit=allowed(user,'Customer Visit'),canRep=allowed(user,'Reports');
 const [unread,setUnread]=useState(false);
 const popupDrag=useChatDrag(), launcherDrag=useChatDrag();
 const [sheet,setSheet]=useState(sheets[0]||'Lead'),[chatOpen,setChatOpen]=useState(false),[view,setView]=useState(canPlan&&window.location.hash==='#daily-plan'?'plan':canDash?'dashboard':sheets.length?'sheet':canAi?'ai':'none'),[stage,setStage]=useState(0),[groups,setGroups]=useState(sheets.slice(0,1)),[health,setHealth]=useState(null),[error,setError]=useState(''),[checking,setChecking]=useState(false),[handoff,setHandoff]=useState(null),[note,setNote]=useState(''),[collapsed,setCollapsed]=useState(()=>localStorage.getItem('osb-collapsed')==='1');
 const [counts,setCounts]=useState({}),[jumpId,setJumpId]=useState(null);
 const onData=(n,rows)=>setCounts(c=>({...c,[n]:stageCounts(n,rows)}));
 async function loadCounts(){const res=await Promise.allSettled(sheets.map(n=>call('originalList',{sheet:n})));const next={};res.forEach((r,i)=>{if(r.status==='fulfilled')next[sheets[i]]=stageCounts(sheets[i],r.value?.rows||[])});setCounts(c=>({...c,...next}))}
 // sidebar counts need no extra requests: the Dashboard and every opened page report their rows through onData (only users without the Dashboard load them here, once)
 useEffect(()=>{if(!canDash)loadCounts()},[]);
 const total=n=>(counts[n]||[]).reduce((a,b)=>a+(b||0),0);
 const toggle=()=>setCollapsed(c=>{localStorage.setItem('osb-collapsed',c?'0':'1');return !c});
 const Page=ORIGINAL_PAGES[sheet+':'+stage];
 const goHandoff=h=>{if(!sheets.includes(h.sheet)){setNote('Saved. You do not have access to '+h.sheet+' - ask the admin to fill it.');return}setNote('');setSheet(h.sheet);setStage(0);setGroups(g=>{const k=schema[h.sheet].parent||h.sheet;return g.includes(k)?g:[...g,k]});setView('sheet');setHandoff(h)};
 async function check(){setChecking(true);setError('');try{setHealth(await call('originalHealth'))}catch(e){setError(e.message)}finally{setChecking(false)}}
 useEffect(()=>{check()},[]);
 const badHealth=health&&health.filter(r=>!r.ok&&sheets.includes(r.name));
 // Phone: the menu is a drawer opened from the top bar; choosing a page closes it
 const [navOpen,setNavOpen]=useState(false);
 useEffect(()=>{if(!navOpen)return;const k=e=>{if(e.key==='Escape')setNavOpen(false)};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k)},[navOpen]);
 const navClick=e=>{const b=e.target.closest('button');if(b&&(b.closest('.subnav')||b.classList.contains('dashbtn')))setNavOpen(false)};
 const aiFull=view==='ai'&&canAi,aiShown=aiFull||chatOpen;
 function showAi(){setNote('');setFromPlan(false);setChatOpen(false);setUnread(false);setView('ai')}
 const title=view==='ai'?'AI Assistant':view==='plan'?'My Daily Plan':view==='dashboard'?'Dashboard':view==='checklist'?'Checklist & Delegation':view==='visits'?'Visit Dashboard':view==='reports'?'Weekly Report':view==='users'?'User Management':view==='sheet'&&schema[sheet]?schema[sheet].stages[stage]?.name||sheet:'Sales Growth';
 const pendingAll=sheets.reduce((a,n)=>a+total(n),0);
 return <div className={"original-layout"+(collapsed?" collapsed":"")+(navOpen?" nav-open":"")}>
  <div className="nav-backdrop" onClick={()=>setNavOpen(false)}/>
  <aside onClick={navClick}>
  <div className="brand"><span className="bm logo"><img src="/logo.png" alt="Company logo"/></span><span className="bt">Sales Growth<small></small></span><button className="osb-toggle" title="Collapse / expand sidebar" onClick={toggle}><Icon name={collapsed?"right":"left"} size={15}/></button><button className="mb-close" aria-label="Close menu" onClick={()=>setNavOpen(false)}><Icon name="close" size={16}/></button></div>
  {canDash&&<button className={"group dashbtn"+(view==="dashboard"?" active":"")} onClick={()=>setView("dashboard")}><span className="ni"><Icon name="dashboard" size={14}/></span><span className="nl">Dashboard</span></button>}
  {canAi&&<button title="AI Assistant" className={"group dashbtn aibtn"+(view==="ai"?" active":"")} onClick={showAi}><span className="ni"><Icon name="ai" size={14}/></span><span className="nl">AI Assistant</span>{unread&&view!=='ai'&&<span className="cnt">1</span>}</button>}
  {canPlan&&<button title="My Daily Plan" className={"group dashbtn"+(view==="plan"?" active":"")} onClick={showPlan}><span className="ni"><Icon name="clock" size={14}/></span><span className="nl">My Daily Plan</span></button>}
  {canCk&&<button className={"group dashbtn"+(view==="checklist"?" active":"")} onClick={()=>setView("checklist")}><span className="ni"><Icon name="clock" size={14}/></span><span className="nl">Checklist & Delegation</span></button>}
  {canVisit&&<button className={"group dashbtn"+(view==="visits"?" active":"")} onClick={()=>setView("visits")}><span className="ni"><Icon name="truck" size={14}/></span><span className="nl">Visit Dashboard</span></button>}
  {canRep&&<button className={"group dashbtn"+(view==="reports"?" active":"")} onClick={()=>setView("reports")}><span className="ni"><Icon name="doc" size={14}/></span><span className="nl">Reports</span></button>}
  {sheets.filter(n=>!schema[n].parent).map(n=>{const c=schema[n];const parts=sheets.filter(x=>schema[x].parent===n);const flow=[];c.stages.forEach((st,i)=>{flow.push({n,i,label:st.name,cnt:counts[n]&&counts[n][i]});parts.filter(x=>schema[x].after===i).forEach(x=>flow.push({n:x,i:0,label:schema[x].stages[0].name,cnt:0}))});parts.filter(x=>schema[x].after==null).forEach(x=>flow.push({n:x,i:0,label:schema[x].stages[0].name,cnt:0}));return <div key={n}><button className="group" onClick={()=>setGroups(g=>g.includes(n)?g.filter(x=>x!==n):[...g,n])}><span className="ni">{(c.label||n)[0]}</span><span className="nl">{c.label||n}</span>{total(n)>0&&<span className="cnt" title={total(n)+" pending"}>{total(n)}</span>}<span className="chev"><Icon name={groups.includes(n)?'down':'right'} size={12}/></span></button>{groups.includes(n)&&<div className="subnav flow">{flow.map((f,k)=><button className={view==='sheet'&&sheet===f.n&&stage===f.i?'active':''} key={f.n+':'+f.i} onClick={()=>{setSheet(f.n);setStage(f.i);setView('sheet')}}><span className="stepno">{k+1}</span><span className="sn">{f.label}</span>{f.cnt>0&&<span className="cnt">{f.cnt}</span>}</button>)}</div>}</div>})}
  {isAdmin&&<button className={"group dashbtn userbtn"+(view==="users"?" active":"")} onClick={()=>setView("users")}><span className="ni"><Icon name="users" size={14}/></span><span className="nl">User Management</span></button>}
  {!canDash&&<div className="userbox"><span className="ni">{(user.name||user.username||'?')[0].toUpperCase()}</span><span className="nl"><b>{user.name||user.username}</b><small>{user.role}</small></span><button className="logout" title="Log out" onClick={onLogout}><Icon name="logout" size={15}/></button></div>}

 </aside><main className={aiFull?'ai-view':''}>
  <div className="mobile-bar"><button className="mb-menu" aria-label="Open menu" onClick={()=>setNavOpen(true)}><Icon name="menu" size={20}/>{pendingAll>0&&<span className="mb-dot">{pendingAll>99?'99+':pendingAll}</span>}</button><img src="/logo.png" alt="" className="mb-logo"/><b className="mb-title">{title}</b></div>
  <div className="sheet-health">{note&&<div className="error" role="alert">{note}</div>}{error&&<div className="error" role="alert">{error} <button onClick={check} disabled={checking}>{checking?'Checking…':'Retry'}</button></div>}{badHealth&&badHealth.length>0&&<div className="error" role="alert"><b>{badHealth.length} module(s) need attention</b>{badHealth.map(r=><div key={r.name}>{r.name}: {r.error}</div>)}<button onClick={check} disabled={checking}>{checking?'Checking…':'Check again'}</button></div>}</div>
  {fromPlan&&view==='sheet'&&<button className="mini" onClick={showPlan}>Back to My Daily Plan</button>}
  {aiFull?null:view==='plan'&&canPlan?<DailyPlan isAdmin={isAdmin} filters={planFilters} setFilters={setPlanFilters} onOpen={openPlanAction}/>:view==="users"&&isAdmin?<UserManagement/>:view==="reports"&&canRep?<ReportsPage user={user}/>:view==="checklist"&&canCk?<ChecklistPage/>:view==="visits"&&canVisit?<VisitDashboard onReview={(id,k)=>{k=k||'Customer Visit';setNote('');setSheet(k);setStage(2);setGroups(g=>g.includes(k)?g:[...g,k]);setView('sheet');setJumpId({id,view:true})}}/>:view==="dashboard"&&canDash?<Dashboard user={user} onLogout={onLogout} onData={onData} only={sheets} userName={String(user.name||user.username||'').trim().split(/\s+/)[0]} goTo={(n,i,id)=>{setSheet(n);setStage(i);setGroups(g=>{const k=schema[n].parent||n;return g.includes(k)?g:[...g,k]});setView("sheet");if(id)setJumpId(id.action?{id:id.id,firm:id.firm,view:true,action:true}:{id,view:true})}}/>:view==="sheet"&&sheets.includes(sheet)&&Page?<Page key={sheet+':'+stage} prefill={handoff&&handoff.sheet===sheet&&stage===0?handoff:null} onPrefillUsed={()=>setHandoff(null)} onHandoff={goHandoff} onData={onData} openId={jumpId} onOpened={()=>setJumpId(null)} onJump={(n,i,id)=>{if(!sheets.includes(n)){setNote('You do not have access to '+n+'.');return}setNote('');setSheet(n);setStage(i);setGroups(g=>{const k=schema[n].parent||n;return g.includes(k)?g:[...g,k]});setView('sheet');setJumpId(id)}} readOnly={health?!health.find(r=>r.name===sheet)?.ok:false}/>:<section><div className="pagehead"><div><h1>No modules assigned</h1><span className="sheetchip">Ask your administrator to give you access in User Management.</span></div></div></section>}
 {/* One assistant for both the sidebar page and the floating popup, so the conversation is never lost when switching */}
 {canAi&&<div {...(aiFull?{}:popupDrag)} className={aiFull?'assistant-full':'assistant-popup'} hidden={!aiShown} role={aiFull?undefined:'dialog'} aria-label="AI Assistant" onKeyDown={e=>{if(e.key==='Escape'&&!aiFull)setChatOpen(false)}}>
   <AiAssistant full={aiFull} onExpand={showAi} onReply={()=>{if(!aiShown)setUnread(true)}} open={aiShown} onMinimize={()=>setChatOpen(false)} user={user} onOpenRecord={(n,id)=>{if(!sheets.includes(n)){setNote('You do not have access to '+n+'.');return}setChatOpen(false);setNote('');setSheet(n);setStage(0);setGroups(g=>{const k=schema[n].parent||n;return g.includes(k)?g:[...g,k]});setView('sheet');setJumpId({id,view:true})}}/>
  </div>}
 </main>
 {canAi&&!aiFull&&<>
  {!chatOpen&&<button {...launcherDrag} title="Click to chat or drag to move" className="assistant-launch" aria-label={unread?"New reply, open AI Assistant chat":"Open AI Assistant chat"} onClick={()=>{setUnread(false);setChatOpen(true)}}><Icon name="ai" size={21}/> Chat{unread&&<span className="chat-unread" role="status">1</span>}</button>}
 </>}
 </div>
}
