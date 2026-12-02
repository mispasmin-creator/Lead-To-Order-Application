import {React,useState,useEffect,useRef} from '../runtime.js';
import {call,setSession} from '../services/api.js';
import {Icon} from './Icon.jsx';

// Google Identity Services script, loaded only when Google sign-in is set up (GOOGLE_CLIENT_ID in Script Properties)
let gisLoad=null;
function loadGis(){if(window.google?.accounts?.id)return Promise.resolve();if(!gisLoad)gisLoad=new Promise((ok,fail)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.onload=ok;s.onerror=()=>{gisLoad=null;fail(Error('Google sign-in could not load. Check the internet connection.'))};document.head.appendChild(s)});return gisLoad;}

// Login screen. If the "Login" sheet has no users yet, it offers to create the first Admin account.
// The login stays saved on this device (see SESSION_DAYS in Code.gs) until Log out.
export function Login({onLogin,message}){
 const [mode,setMode]=useState('loading'),[f,setF]=useState({username:'',password:'',name:'',confirm:''}),[busy,setBusy]=useState(false),[error,setError]=useState(message||''),[show,setShow]=useState(false),[gid,setGid]=useState('');
 const gBtn=useRef(null);
 useEffect(()=>{call('authStatus').then(r=>{setMode(r.hasUsers?'login':'setup');setGid(r.googleClientId||'')}).catch(e=>{setMode('login');setError(e.message)})},[]);
 useEffect(()=>{if(!gid||mode!=='login')return;let live=true;
  loadGis().then(()=>{if(!live||!gBtn.current)return;
   window.google.accounts.id.initialize({client_id:gid,ux_mode:'popup',auto_select:false,callback:async resp=>{setError('');setBusy(true);try{const r=await call('googleLogin',{credential:resp.credential});setSession(r);onLogin(r)}catch(x){setError(x.message)}finally{setBusy(false)}}});
   gBtn.current.innerHTML='';window.google.accounts.id.renderButton(gBtn.current,{theme:'outline',size:'large',text:'signin_with',shape:'pill',width:Math.min(360,gBtn.current.offsetWidth||320)});
  }).catch(e=>{if(live)setError(e.message)});return ()=>{live=false}},[gid,mode]);
 const set=k=>e=>setF(o=>({...o,[k]:e.target.value}));
 async function submit(e){e.preventDefault();if(busy)return;setError('');
  if(mode==='setup'&&f.password!==f.confirm){setError('Passwords do not match');return}
  setBusy(true);try{const r=await call(mode==='setup'?'setupFirstAdmin':'login',{username:f.username,password:f.password,name:f.name});setSession(r);onLogin(r)}catch(x){setError(x.message)}finally{setBusy(false)}}
 const [caps,setCaps]=useState(false);
 return <div className="login-page lg3">
  <form className="login-card" onSubmit={submit}>
   <div className="login-brand"><span className="bm logo"><img src="/logo.png" alt="Company logo"/></span><div><b>Passary Refractories</b><small></small></div></div><h1>{mode==='setup'?'Create admin account':'Welcome back'}</h1>
   <p className="login-sub">{mode==='setup'?'No users exist yet. Create the first Admin to get started.':'Log in with your username and password.'}</p>
   {error&&<div className="login-err" role="alert">{error}</div>}
   {mode==='loading'?<p className="login-sub">Loading…</p>:<>
    {mode==='setup'&&<label>Full name<input value={f.name} onChange={set('name')} autoComplete="name"/></label>}
    <label>Username<div className="login-in"><Icon name="user" size={16}/><input required autoFocus minLength={3} value={f.username} onChange={set('username')} autoComplete="username" placeholder="your.username"/></div></label>
    <label>Password<div className="login-in"><Icon name="lock" size={16}/><input required minLength={mode==='setup'?6:1} type={show?'text':'password'} value={f.password} onChange={set('password')} onKeyUp={e=>setCaps(Boolean(e.getModifierState&&e.getModifierState('CapsLock')))} autoComplete={mode==='setup'?'new-password':'current-password'}/><button type="button" className="login-eye" onClick={()=>setShow(s=>!s)}>{show?'Hide':'Show'}</button></div>{caps&&<small className="lg2-caps">Caps Lock is on</small>}</label>
    {mode==='setup'&&<label>Confirm password<div className="login-in"><Icon name="lock" size={16}/><input required minLength={6} type={show?'text':'password'} value={f.confirm} onChange={set('confirm')} autoComplete="new-password"/></div></label>}
    <button className="login-btn" disabled={busy}>{busy?'Please wait…':mode==='setup'?'Create admin & log in':'Log in'}</button>
    {mode==='login'&&gid&&<><div className="login-or"><span>ya</span></div><div className="login-google" ref={gBtn}/></>}
    {mode==='login'&&<p className="login-foot">You stay logged in on this device until you log out.</p>}
   </>}
  </form>
 </div>
}
