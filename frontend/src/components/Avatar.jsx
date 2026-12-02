import {React,useState} from '../runtime.js';
// Profile picture (Login sheet "Profile Url"); falls back to the first letter of the name when there is no photo or it cannot load
export function Avatar({user,cls}){const [bad,setBad]=useState(false);const ok=user.photo&&!bad;
 return <span className={(cls||'ni')+(ok?' av':'')}>{ok?<img src={user.photo} alt="" referrerPolicy="no-referrer" onError={()=>setBad(true)}/>:(user.name||user.username||'?')[0].toUpperCase()}</span>}
