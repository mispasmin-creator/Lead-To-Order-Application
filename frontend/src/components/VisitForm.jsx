import {React,useState,useEffect} from '../runtime.js';
import {call} from '../services/api.js';

// Visit report web form (no login). Opened from WhatsApp: /?visit=VIS-012&c=<check code>. Backend: visitFormGet / visitFormSubmit in Code.gs.
// A draft is kept on the phone (localStorage) until the report is saved, so nothing is lost if the network drops.
const POTS=[['HIGH','High'],['MEDIUM','Medium'],['LOW','Low']];
// Next Visit Date = Visit Date + KYC Frequency (days); never before today
const addDays=(iso,n,min)=>{if(!iso||!(n>0))return '';const t=new Date(iso+'T00:00:00Z');t.setUTCDate(t.getUTCDate()+n);const r=t.toISOString().slice(0,10);return min&&r<min?min:r};
const blank={met:'',desig:'',date:'',pot:'',req:'',factory:'',vendor:'',next:'',mobile:'',remarks:''};

export function VisitForm({visit,code}){
 const KEY='vf-draft-'+visit;
 const [info,setInfo]=useState(null),[err,setErr]=useState(''),[f,setF]=useState(blank),[busy,setBusy]=useState(false),[result,setResult]=useState(null),[formErr,setFormErr]=useState(''),[autoNext,setAutoNext]=useState(true);
 useEffect(()=>{document.title='Visit Report '+visit;
  call('visitFormGet',{visit,c:code}).then(r=>{setInfo(r);let d={};try{d=JSON.parse(localStorage.getItem(KEY)||'{}')}catch{}
   const l=r.last||{};if(d.next)setAutoNext(false);setF({...blank,date:r.today,next:addDays(r.today,r.freq,r.today),met:l.met||'',desig:l.desig||'',vendor:l.vendor||'',mobile:String(l.mobile||''),...d});})
  .catch(e=>setErr(e.message))},[]);
 const set=k=>e=>{const v=e&&e.target?e.target.value:e;if(k==='next')setAutoNext(false);setF(o=>{const n={...o,[k]:v};if(k==='date'&&autoNext&&info&&info.freq)n.next=addDays(v,info.freq,info.today);try{localStorage.setItem(KEY,JSON.stringify(n))}catch{}return n})};
 async function submit(e){e.preventDefault();if(busy)return;setFormErr('');if(!f.pot){setFormErr('Sales Potential chuniye (High / Medium / Low).');return}
  setBusy(true);try{const r=await call('visitFormSubmit',{visit,c:code,f});try{localStorage.removeItem(KEY)}catch{}setResult(r);window.scrollTo(0,0)}catch(x){setFormErr(x.message)}finally{setBusy(false)}}
 const head=<div className="vf-brand"><img src="/logo.png" alt=""/><div><b>Visit Report</b><small>Passary Refractories</small></div></div>;
 if(err)return <div className="vf-page"><div className="vf-card">{head}<div className="vf-msg bad"><b>Form nahi khula</b><p>{err}</p></div></div></div>;
 if(!info)return <div className="vf-page"><div className="vf-card">{head}<p className="vf-muted">Loading…</p></div></div>;
 const top=<div className="vf-visit"><div><span>Party</span><b>{info.party||'—'}</b></div><div><span>Visit No.</span><b>{info.visit}</b></div><div><span>Sales person</span><b>{info.person||'—'}</b></div><div><span>Planned</span><b>{info.planned||'—'}</b></div></div>;
 if(info.completed&&!result)return <div className="vf-page"><div className="vf-card">{head}{top}<div className="vf-msg ok"><b>Ye visit pehle hi complete ho chuka hai</b><p>{info.done&&info.done.met?'Person met: '+info.done.met+(info.done.date?' · '+info.done.date:''):''}</p></div></div></div>;
 if(result)return <div className="vf-page"><div className="vf-card">{head}{top}
  {result.done?<div className="vf-msg ok"><b>Visit complete ho gaya ✓</b><p>Report save ho gayi.{result.next?' Next visit: '+result.next+(result.nextId?' ('+result.nextId+')':'')+' - us din reminder aayega.':''}{result.thanked?' Customer ko thank-you message chala gaya.':''}</p><p>Ab ye page band kar sakte hain.</p></div>
   :<div className="vf-msg warn"><b>Form save ho gaya, visit abhi pending hai</b><p>Visit complete karne ke liye WhatsApp par {result.missing.join(' aur ')} bhejiye. Bhejte hi visit apne aap complete ho jaayega.</p></div>}</div></div>;
 const missing=[!info.hasLocation&&'Location',!info.hasPhoto&&'Gate Pass photo'].filter(Boolean);
 return <div className="vf-page"><form className="vf-card" onSubmit={submit}>{head}{top}
  <div className="vf-checks"><span className={info.hasLocation?'ok':'no'}>{info.hasLocation?'✓':'!'} Location</span><span className={info.hasPhoto?'ok':'no'}>{info.hasPhoto?'✓':'!'} Gate Pass photo</span></div>
  {missing.length>0&&<div className="vf-msg warn small"><p>{missing.join(' aur ')} abhi WhatsApp par nahi aaye. Form bhar dijiye - save ho jaayega, aur {missing.join(' / ')} bhejte hi visit complete ho jaayega.</p></div>}
  {info.pending&&<div className="vf-msg warn small"><p>Is visit ka form pehle bhi bhara gaya tha. Dobara bhejne par naya wala save hoga.</p></div>}
  {info.last&&<p className="vf-hint">Kuch details pichhli visit ({info.last.visit}{info.last.date?', '+info.last.date:''}) se bhari hain - zaroorat ho to badal dijiye.</p>}
  <label>Person Met *<input required maxLength={100} value={f.met} onChange={set('met')} autoComplete="off"/></label>
  <label>Designation / Post *<input required maxLength={100} value={f.desig} onChange={set('desig')}/></label>
  <div className="vf-row"><label>Visit Date *<input required type="date" max={info.today} value={f.date} onChange={set('date')}/></label>
   <label>Next Visit Date{info.freq?<small className="vf-muted"> (auto: Visit Date + {info.freq} din)</small>:null}<input type="date" min={info.today} value={f.next} onChange={set('next')}/></label></div>
  <fieldset className="vf-pot"><legend>Sales Potential *</legend><div>{POTS.map(([k,l])=><button type="button" key={k} className={'p-'+k.toLowerCase()+(f.pot===k?' on':'')} aria-pressed={f.pot===k} onClick={()=>set('pot')(k)}>{l}</button>)}</div></fieldset>
  <label>Upcoming Requirements<textarea rows={3} maxLength={2000} value={f.req} onChange={set('req')}/></label>
  <label>Factory Condition<textarea rows={3} maxLength={2000} value={f.factory} onChange={set('factory')}/></label>
  <label>Existing Refractory Vendor<input maxLength={300} value={f.vendor} onChange={set('vendor')}/></label>
  <label>Customer Mobile<input type="tel" inputMode="tel" maxLength={15} value={f.mobile} onChange={set('mobile')}/></label>
  <label>Remarks / Additional Information<textarea rows={3} maxLength={2000} value={f.remarks} onChange={set('remarks')}/></label>
  {formErr&&<div className="vf-msg bad small" role="alert"><p>{formErr}</p></div>}
  <button className="vf-submit" disabled={busy}>{busy?'Saving…':'Submit visit report'}</button>
  <p className="vf-muted">Form bharte waqt draft is phone par save rehta hai.</p>
 </form></div>
}
