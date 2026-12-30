import {React,useState,useEffect,useRef} from '../runtime.js';
import {call,setSession} from '../services/api.js';
import {Icon} from './Icon.jsx';
import './Login.css';

// Google Identity Services script, loaded only when Google sign-in is set up (GOOGLE_CLIENT_ID in Script Properties)
let gisLoad=null;
function loadGis(){if(window.google?.accounts?.id)return Promise.resolve();if(!gisLoad)gisLoad=new Promise((ok,fail)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.onload=ok;s.onerror=()=>{gisLoad=null;fail(Error('Google sign-in could not load. Check the internet connection.'))};document.head.appendChild(s)});return gisLoad;}

// Login screen. If the "Login" sheet has no users yet, it offers to create the first Admin account.
// The login stays saved on this device (see SESSION_DAYS in Code.gs) until Log out.
export function Login({onLogin,message}){
 const [mode,setMode]=useState('loading'),[f,setF]=useState({username:'',password:'',name:'',confirm:''}),[busy,setBusy]=useState(false),[error,setError]=useState(message||''),[show,setShow]=useState(false),[gid,setGid]=useState('');
 const gBtn=useRef(null),sending=useRef(false); // sending: blocks a second submit before the screen has re-drawn
 useEffect(()=>{call('authStatus').then(r=>{setMode(r.hasUsers?'login':'setup');setGid(r.googleClientId||'')}).catch(e=>{setMode('login');setError(e.message)})},[]);
 useEffect(()=>{if(!gid||mode!=='login')return;let live=true;
  loadGis().then(()=>{if(!live||!gBtn.current)return;
   window.google.accounts.id.initialize({client_id:gid,ux_mode:'popup',auto_select:false,callback:resp=>signIn('googleLogin',{credential:resp.credential})});
   gBtn.current.innerHTML='';window.google.accounts.id.renderButton(gBtn.current,{theme:'outline',size:'large',text:'signin_with',shape:'pill',width:Math.min(360,gBtn.current.offsetWidth||320)});
  }).catch(e=>{if(live)setError(e.message)});return ()=>{live=false}},[gid,mode]);
 const set=k=>e=>setF(o=>({...o,[k]:e.target.value}));
 async function signIn(action,payload){if(sending.current)return;sending.current=true;setError('');setBusy(true);
  try{const r=await call(action,payload);setSession(r);onLogin(r)}catch(x){setError(x.message)}finally{sending.current=false;setBusy(false)}}
 function submit(e){e.preventDefault();if(sending.current)return;
  if(mode==='setup'&&f.password!==f.confirm){setError('Passwords do not match');return}
  signIn(mode==='setup'?'setupFirstAdmin':'login',{username:f.username,password:f.password,name:f.name});}
 const [caps,setCaps]=useState(false);
 const checkCaps=e=>setCaps(Boolean(e.getModifierState&&e.getModifierState('CapsLock')));
 const setup=mode==='setup';
 // one labelled input with an icon (and, for passwords, the show / hide button)
 const field=(name,label,icon,props,extra)=><div className="pl-field">
  <label htmlFor={'pl-'+name}>{label}</label>
  <div className="pl-input"><Icon name={icon} size={18}/><input id={'pl-'+name} value={f[name]} onChange={set(name)} {...props}/>{extra}</div>
 </div>;
 const eye=<button type="button" className="pl-eye" onClick={()=>setShow(s=>!s)} aria-label={show?'Hide password':'Show password'} aria-pressed={show}><Icon name={show?'eyeOff':'eye'} size={18}/></button>;
 return <div className="pl-page">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"/>
  <main className="pl-main">
   <form className="pl-card" onSubmit={submit} aria-busy={busy}>
    <header className="pl-brand"><span className="pl-logo"><img src="/logo.png" alt="Passary Refractories logo"/></span><b>Passary Refractories</b><small>SALES GROWTH</small></header>
    <h1>{setup?'Create admin account':'Welcome back'}</h1>
    <p className="pl-sub">{setup?'No users exist yet. Create the first Admin to get started.':'Sign in with your username and password.'}</p>
    {error&&<div className="pl-error" role="alert"><Icon name="alert" size={16}/><span>{error}</span></div>}
    {mode==='loading'?<div className="pl-loading" role="status"><span className="pl-spin"/>Loading…</div>:<>
     {setup&&field('name','Full name','id',{autoComplete:'name',placeholder:'Your full name'})}
     {field('username','Username','user',{required:true,autoFocus:true,minLength:3,autoComplete:'username',placeholder:'your.username',autoCapitalize:'none',spellCheck:false})}
     {field('password','Password','lock',{required:true,minLength:setup?6:1,type:show?'text':'password',placeholder:setup?'At least 6 characters':'Enter your password',autoComplete:setup?'new-password':'current-password',onKeyUp:checkCaps,onKeyDown:checkCaps},eye)}
     {caps&&<p className="pl-caps" role="status"><Icon name="alert" size={14}/>Caps Lock is on</p>}
     {setup&&field('confirm','Confirm password','lock',{required:true,minLength:6,type:show?'text':'password',placeholder:'Type the password again',autoComplete:'new-password'})}
     <button className="pl-btn" type="submit" disabled={busy}>{busy&&<span className="pl-spin"/>}{busy?(setup?'Creating account…':'Signing in…'):setup?'Create admin & sign in':'Sign in'}</button>
     {mode==='login'&&gid&&<><div className="pl-or"><span>or</span></div><div className="pl-google" ref={gBtn}/></>}
     <p className="pl-secure"><Icon name="lock" size={13}/>Authorized users only</p>
     {mode==='login'&&<p className="pl-note">You stay signed in on this device until you log out.</p>}
    </>}
   </form>
  </main>
  <footer className="pl-foot">© {new Date().getFullYear()} Passary Refractories</footer>
 </div>
}
