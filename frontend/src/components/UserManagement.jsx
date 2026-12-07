import {React,useState,useEffect} from '../runtime.js';
import {call} from '../services/api.js';
import schema from '../originalSchema.json';
import {Icon} from './Icon.jsx';

// Modules a user can be given access to: Dashboard + the 12 sheets.
const MODULES=['Dashboard','AI Assistant','Order to Collection','Checklist & Delegation','Reports',...Object.keys(schema).filter(n=>!schema[n].parent)]; // Campaign includes its inspection/follow-up parts
const blank={isNew:true,username:'',name:'',email:'',password:'',role:'User',modules:['Dashboard'],firms:[],salesPerson:'',active:true};
const splitList=x=>String(x||'').split(',').map(v=>v.trim()).filter(Boolean);
// modules without a sales person column stay closed for a user limited to one sales person (same list as Code.gs)
const NO_PERSON=['Order to Collection','Campaign','Order Not Received'];
const DEFAULT_FIRMS=['Pmmpl','Purab','Rkl']; // shown even before the backend sends the firm list

export function UserManagement(){
 const [users,setUsers]=useState([]),[firmOpts,setFirmOpts]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [tab,setTab]=useState('Active'),[query,setQuery]=useState(''),[edit,setEdit]=useState(null),[busy,setBusy]=useState(false),[formErr,setFormErr]=useState('');
 const [salesAccess,setSalesAccess]=useState(false),[people,setPeople]=useState([]);
 async function load(){setLoading(true);setError('');try{const r=await call('usersList');setUsers(r.users||[]);setSalesAccess(Boolean(r.salesAccess));setFirmOpts(r.firmOptions&&r.firmOptions.length?r.firmOptions:DEFAULT_FIRMS)}catch(e){setError(e.message)}finally{setLoading(false)}}
 useEffect(()=>{load()},[]);
 useEffect(()=>{call('masterData').then(r=>{const k=Object.keys(r.lists||{}).find(h=>/sales? ?person|sale person/i.test(h)&&!/whatsapp|number/i.test(h));setPeople(k?r.lists[k]:[])},()=>{})},[]);
 useEffect(()=>{if(!edit)return;const k=e=>{if(e.key==='Escape'&&!busy)setEdit(null)};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k)},[edit,busy]);
 const open=u=>{setFormErr('');setEdit(u?{isNew:false,username:u.username,name:u.name,email:u.email||'',password:'',role:u.role==='Admin'?'Admin':'User',modules:u.modules==='*'?MODULES.slice():String(u.modules||'').split(',').map(x=>x.trim()).filter(Boolean),active:u.active,firms:splitList(u.firms),salesPerson:u.salesPerson||''}:{...blank,modules:[...blank.modules],firms:[]})};
 const toggleFirm=f=>setEdit(o=>({...o,firms:o.firms.includes(f)?o.firms.filter(x=>x!==f):[...o.firms,f]}));
 const toggleModule=m=>setEdit(o=>({...o,modules:o.modules.includes(m)?o.modules.filter(x=>x!==m):[...o.modules,m]}));
 async function save(e){e.preventDefault();if(busy)return;setBusy(true);setFormErr('');try{await call('userSave',edit);setNotice((edit.isNew?'User created: ':'User updated: ')+edit.username.trim().toLowerCase());setEdit(null);await load()}catch(x){setFormErr(x.message)}finally{setBusy(false)}}
 const q=query.trim().toLowerCase();
 const inTab=u=>tab==='All'||(tab==='Active'?u.active:!u.active);
 const shown=users.filter(u=>inTab(u)&&(!q||[u.username,u.name,u.email,u.role,u.modules,u.firms].join(' ').toLowerCase().includes(q)));
 const count=t=>users.filter(u=>t==='All'||(t==='Active'?u.active:!u.active)).length;
 const admins=users.filter(u=>u.active&&u.role==='Admin').length;
 return <section>
  <div className="pagehead"><div><h1>User Management</h1><span className="sheetchip">Users & access</span></div><div className="headact"><button onClick={load} disabled={loading}><Icon name="refresh" size={15}/> Refresh</button><button className="primary" onClick={()=>open(null)}><Icon name="plus" size={15}/> Add user</button></div></div>
  {error&&<div className="error" role="alert">{error}</div>}
  {notice&&<div className="okmsg">{notice}</div>}
  <div className="cards">{[['Total users',users.length],['Active',count('Active')],['Inactive',count('Inactive')],['Admins',admins]].map(([a,b])=><article key={a}>{a}<strong>{loading?'…':b}</strong></article>)}</div>
  <div className="tabs" role="tablist">{['Active','Inactive','All'].map(t=><button key={t} role="tab" aria-selected={tab===t} className={tab===t?'on':''} onClick={()=>setTab(t)}>{t}<span>{count(t)}</span></button>)}</div>
  <div className="toolbar"><input aria-label="Search users" placeholder="Search users…" value={query} onChange={e=>setQuery(e.target.value)}/></div>
  <div className="table"><table><thead><tr><th>Action</th><th>Username</th><th>Name</th><th>Role</th><th>Modules</th><th>Firms</th><th>Status</th><th>Updated</th></tr></thead>
   <tbody>{shown.map(u=><tr key={u.username}><td className="acts"><button className="mini go" onClick={()=>open(u)}><Icon name="edit" size={13}/> Edit</button></td><td><b>{u.username}</b></td><td>{u.name||'—'}{u.role!=='Admin'&&u.salesPerson&&<div className="hintline">Sirf apna data: {u.salesPerson}</div>}{u.email&&<div className="hintline">{u.email}</div>}</td><td><span className={'rolepill '+(u.role==='Admin'?'admin':'')}>{u.role}</span></td><td className="mods">{u.modules==='*'?'All modules':u.modules||'—'}</td><td>{u.role==='Admin'||!u.firms?'All firms':u.firms}</td><td><span className={'stpill '+(u.active?'on':'off')}>{u.active?'Active':'Inactive'}</span></td><td>{u.updatedAt||'—'}</td></tr>)}</tbody></table>
   {!shown.length&&<p className="empty">{loading?'Loading…':'No users to show'}</p>}</div>
  {edit&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setEdit(null)}}><form className="modal" role="dialog" aria-modal="true" aria-label={edit.isNew?'Add user':'Edit user'} onSubmit={save}>
   <div className="formhead"><h2>{edit.isNew?'Add user':'Edit user'}</h2><button type="button" className="x" aria-label="Close" disabled={busy} onClick={()=>setEdit(null)}><Icon name="close" size={16}/></button></div>
   {formErr&&<div className="error" role="alert">{formErr}</div>}
   <label>Username *<input required minLength={3} disabled={!edit.isNew} value={edit.username} onChange={e=>{const v=e.target.value.toLowerCase().replace(/\s+/g,'.').replace(/[^a-z0-9._@-]/g,'');setEdit(o=>({...o,username:v}))}} placeholder="e.g. rahul.sales"/>{edit.isNew&&<span className="hintline">Login ke liye: sirf small letters, numbers aur . _ @ - (space apne aap "." ban jaata hai)</span>}</label>
   <label>Full name<input value={edit.name} onChange={e=>setEdit(o=>({...o,name:e.target.value}))}/></label>
   <label>Gmail (Sign in with Google)<input type="email" value={edit.email} onChange={e=>setEdit(o=>({...o,email:e.target.value.trim().toLowerCase()}))} placeholder="e.g. rahul@gmail.com"/><span className="hintline">Ye Gmail daaloge to user "Sign in with Google" se bina password login kar payega. Khaali = sirf password se login.</span></label>
   <label>{edit.isNew?'Password *':'New password (leave blank to keep current)'}<input type="password" autoComplete="new-password" required={edit.isNew} minLength={edit.isNew||edit.password?6:undefined} value={edit.password} onChange={e=>setEdit(o=>({...o,password:e.target.value}))}/></label>
   <label>Role<select value={edit.role} onChange={e=>setEdit(o=>({...o,role:e.target.value}))}><option>User</option><option>Admin</option></select></label>
   {edit.role!=='Admin'&&salesAccess&&<label>Salesman: sirf is Sales Person ka data dikhe<input list="um-people" value={edit.salesPerson} onChange={e=>setEdit(o=>({...o,salesPerson:e.target.value}))} placeholder="Khaali = sabka data"/><datalist id="um-people">{people.map(n=><option key={n} value={n}/>)}</datalist><span className="hintline">Naam bilkul waisa likhein jaisa records mein hai. Bharne par {NO_PERSON.join(', ')} band rahenge.</span></label>}
   {edit.role!=='Admin'&&<fieldset className="modpick"><legend>Firm name(s) this user can see</legend><p className="hintline">Kuch na chuno = saari firms. Firm chunoge to Lead, CRR, NBD, Offer, Call Tracker aur Lost Orders mein sirf unhi firms ke records dikhenge.</p><div className="modgrid">{Array.from(new Set([...firmOpts,...edit.firms])).map(f=><label key={f} className="chk"><input type="checkbox" checked={edit.firms.includes(f)} onChange={()=>toggleFirm(f)}/>{f}</label>)}{!firmOpts.length&&!edit.firms.length&&<span className="hintline">No firm names found in the sheets yet.</span>}</div></fieldset>}
   {edit.role==='Admin'?<p className="hintline">Admin gets access to all modules and User Management.</p>:<fieldset className="modpick"><legend>Modules this user can open *</legend><div className="modbtns"><button type="button" onClick={()=>setEdit(o=>({...o,modules:MODULES.slice()}))}>Select all</button><button type="button" onClick={()=>setEdit(o=>({...o,modules:[]}))}>Clear</button></div><div className="modgrid">{MODULES.map(m=><label key={m} className="chk"><input type="checkbox" checked={edit.modules.includes(m)} onChange={()=>toggleModule(m)}/>{(schema[m]&&schema[m].label)||m}</label>)}</div></fieldset>}
   
   <label className="chk switch"><input type="checkbox" checked={edit.active} onChange={e=>setEdit(o=>({...o,active:e.target.checked}))}/>Active (can log in)</label>
   <button className="primary" disabled={busy}>{busy?'Saving…':edit.isNew?'Create user':'Save changes'}</button>
  </form></div>}
 </section>
}
