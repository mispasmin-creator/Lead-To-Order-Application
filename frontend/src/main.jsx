import {ReactDOM,h,useState,useEffect} from './runtime.js';
import {OriginalSheets} from './OriginalSheets.jsx';
import {Login} from './components/Login.jsx';
import {VisitForm} from './components/VisitForm.jsx';
import {call,getSession,setSession,onSessionEnd} from './services/api.js';
import './original.css';
function Root(){
 const [session,setS]=useState(getSession),[msg,setMsg]=useState('');
 // refresh name / role / photo from the Login sheet when the app opens
 useEffect(()=>{const s=getSession();if(!s?.user)return;call('me').then(u=>{if(u&&JSON.stringify({...s.user,...u})!==JSON.stringify(s.user)){const n={...s,user:{...s.user,...u}};setSession(n);setS(n)}}).catch(()=>{})},[]);
 useEffect(()=>onSessionEnd(m=>{setMsg(m);setS(null)}),[]);
 const logout=()=>{setSession(null);setMsg('');setS(null)};
 return session?.user?h(OriginalSheets,{key:session.user.username,user:session.user,onLogout:logout}):h(Login,{message:msg,onLogin:s=>{setMsg('');setS(s)}});
}
// WhatsApp visit report link: /?visit=VIS-012&c=<check code> opens the form without login
const qs=new URLSearchParams(location.search);
ReactDOM.createRoot(document.getElementById('root')).render(qs.get('visit')?h(VisitForm,{visit:qs.get('visit'),code:qs.get('c')||''}):h(Root));
