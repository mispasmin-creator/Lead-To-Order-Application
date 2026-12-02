import {React,useState,useEffect,useRef} from '../runtime.js';
import {Avatar} from './Avatar.jsx';
import {Icon} from './Icon.jsx';
// Small profile button (photo + name); click opens a card with the login details of the signed-in user.
export function ProfileChip({user,onLogout,modules}){
 const [open,setOpen]=useState(false),box=useRef(null);
 useEffect(()=>{if(!open)return;const out=e=>{if(box.current&&!box.current.contains(e.target))setOpen(false)},key=e=>{if(e.key==='Escape')setOpen(false)};document.addEventListener('mousedown',out);document.addEventListener('keydown',key);return()=>{document.removeEventListener('mousedown',out);document.removeEventListener('keydown',key)}},[open]);
 const admin=user.role==='Admin',mods=admin?[]:String(user.modules||'').split(',').map(x=>x.trim()).filter(Boolean),firms=admin?'':String(user.firms||'').trim();
 const rows=[['Username','@'+user.username],user.email?['Email',user.email]:null,['Role',admin?'Admin (full access)':'User'],['Firms',firms||'All firms']].filter(Boolean);
 return <div className="d-meWrap" ref={box}>
  <button type="button" className="d-me" aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(o=>!o)}><Avatar user={user} cls="d-av"/><span><b>{user.name||user.username}</b><small>{admin?'Admin':'User'} · @{user.username}</small></span></button>
  {open&&<div className="d-prof" role="dialog" aria-label="My profile">
   <div className="d-prof-top"><Avatar user={user} cls="d-av big"/><div><b>{user.name||user.username}</b><span className={'d-role'+(admin?' adm':'')}>{admin?'Admin':'User'}</span></div></div>
   <dl>{rows.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
   <div className="d-prof-mod"><span>Modules</span>{admin?<em>All modules</em>:mods.length?<div>{mods.map(m=><i key={m}>{m}</i>)}</div>:<em>None assigned</em>}</div>
   {onLogout&&<button type="button" className="d-prof-out" onClick={onLogout}><Icon name="logout" size={15}/> Log out</button>}
  </div>}
 </div>}
