import schema from '../originalSchema.json';
const URL=import.meta.env.VITE_API_URL||'/api';
const demoEnabled=import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE==='true';
export function isDemoMode(){return demoEnabled||getSession()?.token==='demo'}
const SESSION_ERR=/Please log in|Session expired|Account disabled/;
const demoMessage='Server not connected yet - saving is disabled.';

// ---- session (token + user) kept in localStorage ----
const KEY='sg_session';
export function getSession(){try{return JSON.parse(localStorage.getItem(KEY))||null}catch{return null}}
const accessScope=u=>JSON.stringify([u?.username,u?.role,u?.firms,u?.salesPerson,u?.modules]);
export function setSession(s){if(!s||accessScope(s.user)!==accessScope(getSession()?.user)){LAST.clear();LIST_CACHE.clear()}if(s)localStorage.setItem(KEY,JSON.stringify(s));else localStorage.removeItem(KEY)}
let onLogout=()=>{};
export function onSessionEnd(fn){onLogout=fn}

// Offline preview: lets the app render before the Google Sheet is connected.
const DEMO_USER={username:'demo',name:'Demo (offline)',role:'Admin',modules:'*'};
function demo(name){
  if(name==='authStatus')return {hasUsers:true,demo:true};
  if(name==='login'||name==='setupFirstAdmin')return {token:'demo',user:DEMO_USER};
  if(name==='originalHealth')return Object.keys(schema).map(n=>({name:n,ok:true,writesEnabled:true}));
  if(name==='originalList')return {rows:[]};
  if(name==='usersList')return {users:[]};
  if(name==='callHistory')return {calls:[]};
  if(name==='aiAsk')return {answer:'(Offline preview) The AI Assistant answers once the server is connected and the OpenAI key is added.',model:'offline'};
  if(name==='masterData')return {headers:[],lists:{}};
  throw Error(demoMessage);
}
// Lists: the same sheet asked twice at once (page load: sidebar counts + dashboard) is fetched once; a result is reused for 10 seconds. Any save clears it.
const LIST_CACHE=new Map();
// Last list received per sheet (memory only): a page shows it at once while the fresh one is loading. 'stale' marks it as not yet confirmed.
const LAST=new Map();
export function lastList(sheet){const d=LAST.get(sheet);return d?{...d,stale:true}:null}
// Google rejects some reads when many open the same spreadsheet at once: send at most 4 together, retry rejected ones twice (reads only).
const BUSY=/Service Spreadsheets (failed|timed out)|too many (times|simultaneous)/i;
let running=0;const waiting=[];
async function inTurn(fn){
  if(running<4)running++;else await new Promise(go=>waiting.push(go));
  try{return await fn()}finally{const next=waiting.shift();if(next)next();else running--}
}
async function listCall(arg){
  for(let attempt=1;;attempt++){
    try{return await inTurn(()=>rawCall('originalList',arg))}
    catch(e){if(attempt>=3||!BUSY.test(e.message))throw e;await new Promise(r=>setTimeout(r,1500*attempt))}
  }
}
export function call(name,arg,{fresh=false}={}){
  if(name==='originalSave'||name==='visitEdit'||name==='adminEdit')LIST_CACHE.clear();
  if(name!=='originalList')return rawCall(name,arg);
  const k=arg&&arg.sheet,hit=LIST_CACHE.get(k);
  if(!fresh&&hit&&Date.now()-hit.t<10000)return hit.p;
  const scope=accessScope(getSession()?.user);
  const p=listCall(arg).then(d=>{
    if(!Array.isArray(d?.rows)||d.rows.some(row=>!Array.isArray(row?.values)))throw Error('Invalid module response');
    if(accessScope(getSession()?.user)!==scope)throw Error('Access changed. Refresh to reload.');
    if(!demoEnabled)LAST.set(k,{...d,syncedAt:Date.now()});
    return d;
  });
  LIST_CACHE.set(k,{p,t:Date.now()});
  p.catch(()=>{if(LIST_CACHE.get(k)?.p===p)LIST_CACHE.delete(k)});
  return p;
}
async function rawCall(name,arg){
  if(demoEnabled)return demo(name);
  const token=getSession()?.token;
  const res=await fetch(URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:name,payload:arg,token})});
  const result=await res.json();
  if(!res.ok||result.ok!==true){
    if(result.firmBlocked){
      LAST.delete(arg?.sheet);
      LIST_CACHE.delete(arg?.sheet);
      throw Object.assign(Error(result.error),{firmBlocked:true});
    }
    if(SESSION_ERR.test(result.error||'')&&name!=='login'){setSession(null);onLogout(result.error);}
    throw Error(result.error||'API request failed');
  }
  if(result.token){const s=getSession();if(s&&s.token===token)setSession({...s,token:result.token});} // renewed login (one-time login)
  return result.data;
}
// Which modules (Dashboard + sheet names) the user may open.
export function allowed(user,module){if(!user)return false;if(user.role==='Admin'||user.modules==='*')return true;const list=String(user.modules||'').split(',').map(x=>x.trim());const parent=schema[module]&&schema[module].parent;return list.includes(module)||Boolean(parent&&list.includes(parent))}
export function readFile(file){return new Promise((ok,fail)=>{if(file.size>8*1024*1024)return fail(Error('File too large (max 8 MB)'));const r=new FileReader();r.onload=()=>ok({name:file.name,mimeType:file.type,data:String(r.result).split(',')[1]});r.onerror=()=>fail(Error('Could not read file'));r.readAsDataURL(file)})}
export const uuid=()=>globalThis.crypto.randomUUID();
