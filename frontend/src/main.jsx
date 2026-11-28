import {ReactDOM,h,useState,useEffect} from './runtime.js';
import {OriginalSheets} from './OriginalSheets.jsx';
import {Login} from './components/Login.jsx';
import {getSession,setSession,onSessionEnd} from './services/api.js';
import './original.css';
function Root(){
 const [session,setS]=useState(getSession),[msg,setMsg]=useState('');
 useEffect(()=>onSessionEnd(m=>{setMsg(m);setS(null)}),[]);
 const logout=()=>{setSession(null);setMsg('');setS(null)};
 return session?.user?h(OriginalSheets,{key:session.user.username,user:session.user,onLogout:logout}):h(Login,{message:msg,onLogin:s=>{setMsg('');setS(s)}});
}
ReactDOM.createRoot(document.getElementById('root')).render(h(Root));
