import {React,useState,useEffect} from '../runtime.js';
import {call,setSession} from '../services/api.js';
import {Icon} from './Icon.jsx';

// Login screen. If the "Login" sheet has no users yet, it offers to create the first Admin account.
export function Login({onLogin,message}){
 const [mode,setMode]=useState('loading'),[f,setF]=useState({username:'',password:'',name:'',confirm:''}),[busy,setBusy]=useState(false),[error,setError]=useState(message||''),[show,setShow]=useState(false);
 useEffect(()=>{call('authStatus').then(r=>setMode(r.hasUsers?'login':'setup')).catch(e=>{setMode('login');setError(e.message)})},[]);
 const set=k=>e=>setF(o=>({...o,[k]:e.target.value}));
 async function submit(e){e.preventDefault();if(busy)return;setError('');
  if(mode==='setup'&&f.password!==f.confirm){setError('Passwords do not match');return}
  setBusy(true);try{const r=await call(mode==='setup'?'setupFirstAdmin':'login',{username:f.username,password:f.password,name:f.name});setSession(r);onLogin(r)}catch(x){setError(x.message)}finally{setBusy(false)}}
 return <div className="login-page">
  <form className="login-card" onSubmit={submit}>
   <div className="login-brand"><span className="bm logo"><img src="/logo.png" alt="Company logo"/></span><div><b>Sales Growth</b><small></small></div></div><h1>{mode==='setup'?'Create admin account':'Welcome back'}</h1>
   <p className="login-sub">{mode==='setup'?'No users exist yet. Create the first Admin to get started.':'Log in with your username and password.'}</p>
   {error&&<div className="login-err" role="alert">{error}</div>}
   {mode==='loading'?<p className="login-sub">Loading…</p>:<>
    {mode==='setup'&&<label>Full name<input value={f.name} onChange={set('name')} autoComplete="name"/></label>}
    <label>Username<div className="login-in"><Icon name="user" size={16}/><input required autoFocus minLength={3} value={f.username} onChange={set('username')} autoComplete="username" placeholder="your.username"/></div></label>
    <label>Password<div className="login-in"><Icon name="lock" size={16}/><input required minLength={mode==='setup'?6:1} type={show?'text':'password'} value={f.password} onChange={set('password')} autoComplete={mode==='setup'?'new-password':'current-password'}/><button type="button" className="login-eye" onClick={()=>setShow(s=>!s)}>{show?'Hide':'Show'}</button></div></label>
    {mode==='setup'&&<label>Confirm password<div className="login-in"><Icon name="lock" size={16}/><input required minLength={6} type={show?'text':'password'} value={f.confirm} onChange={set('confirm')} autoComplete="new-password"/></div></label>}
    <button className="login-btn" disabled={busy}>{busy?'Please wait…':mode==='setup'?'Create admin & log in':'Log in'}</button>
    {mode==='login'&&<p className="login-foot"></p>}
   </>}
  </form>
 </div>
}
