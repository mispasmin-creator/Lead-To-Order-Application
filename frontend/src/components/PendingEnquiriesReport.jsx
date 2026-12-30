import {React,useEffect,useMemo,useState} from '../runtime.js';
import writeExcelFile from 'write-excel-file/browser';
import schema from '../originalSchema.json';
import {call} from '../services/api.js';
import {Icon} from './Icon.jsx';

const SOURCES=['Crr','Nbd Enquiry','Offer Fms'];
const DAY=864e5;
const txt=v=>String(v==null?'':v).trim();
const lc=v=>txt(v).toLowerCase();
const num=v=>{const n=parseFloat(txt(v).replace(/[^0-9.-]/g,''));return Number.isFinite(n)?n:0};
const normId=v=>lc(v).replace(/\s+/g,'');
const splitNums=v=>txt(v).split(/,\s+|;\s*|\n/).map(num).filter(n=>Number.isFinite(n));
const offerValue=(qty,rate)=>{const q=splitNums(qty),r=splitNums(rate);if(!r.length)return 0;if(r.length===1)return r[0]*(q.reduce((a,b)=>a+b,0)||1);return r.slice(0,q.length).reduce((t,x,i)=>t+x*(q[i]||0),0)};

function parseDate(v){
 const s=txt(v);if(!s)return null;
 const m=s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
 if(m){let a=+m[1],b=+m[2];const dayFirst=a>12,mo=dayFirst?b:a,dy=dayFirst?a:b;if(mo<1||mo>12||dy<1||dy>31)return null;const d=new Date(+m[3],mo-1,dy,+(m[4]||0),+(m[5]||0),+(m[6]||0));return Number.isNaN(d.getTime())?null:d}
 const d=new Date(s);return Number.isNaN(d.getTime())?null:d;
}
const dateKey=v=>{const d=v instanceof Date?v:parseDate(v);return d?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`:''};
const fmtDate=v=>{const d=v instanceof Date?v:parseDate(v);return d?`${String(d.getDate()).padStart(2,'0')}-${String(d.getMonth()+1).padStart(2,'0')}-${d.getFullYear()}`:''};
const ageDays=v=>{const d=parseDate(v);if(!d)return '';const today=new Date();today.setHours(0,0,0,0);d.setHours(0,0,0,0);return Math.max(0,Math.floor((today-d)/DAY))};
const newest=(values,indexes)=>indexes.map(i=>({value:values[i],date:parseDate(values[i])})).filter(x=>x.date).sort((a,b)=>b.date-a.date)[0]?.value||'';
const isTerminal=v=>/^(order received|order not received|won|lost|cancelled|canceled|closed)$/i.test(txt(v));
const isOverdue=v=>Boolean(dateKey(v)&&dateKey(v)<dateKey(new Date()));
const chooseRemarks=(...items)=>items.map(txt).find(Boolean)||'';

function latestOffers(rows){
 const map=new Map();
 rows.forEach(r=>{const v=r.values||[],id=normId(v[1]);if(!id)return;const rank=parseDate(v[27])?.getTime()||parseDate(v[0])?.getTime()||Number(r.row)||0;const old=map.get(id);if(!old||rank>=old.rank)map.set(id,{row:r,rank});});
 return map;
}

function offerInfo(hit,qty){
 if(!hit)return {number:'',date:'',amount:0,status:'Not Available',copy:'',values:[]};
 const v=hit.row.values||[],sent=Boolean(v[27]),copy=txt(v[29])||txt(v[10]);
 const status=sent?'Sent':txt(v[24])||txt(v[19])||txt(v[14])||txt(v[4])||'In Process';
 return {number:txt(v[5]),date:txt(v[27])||txt(v[0]),amount:offerValue(txt(v[34])||qty,v[6]),status,copy,values:v};
}

function makeRecords(data){
 const offers=latestOffers(data['Offer Fms']||[]),out=[];
 (data.Crr||[]).forEach(r=>{const v=r.values||[],id=txt(v[1]);if(!id)return;
  if(lc(v[9])==='yes'||[v[13],v[27],v[31]].some(isTerminal))return;
  const next=[[14,15],[20,21],[24,25],[28,29]].find(([p,a])=>txt(v[p])&&!txt(v[a]))?.[0];
  const last=newest(v,[15,21,25,29]),offer=offerInfo(offers.get(normId(id)),v[5]);
  const copy=offer.copy||txt(v[32]),amount=offer.amount||num(v[5])*num(v[18]);
  out.push({source:'CRR',id,enquiryDate:txt(v[0]),firm:txt(v[2]),party:txt(v[3]),person:txt(v[8]),contact:'',mobile:'',email:'',location:'',department:txt(v[6]),priority:'',enquiryType:'CRR',product:txt(v[4]),quantity:txt(v[5]),uom:'',expectedDate:txt(v[7]),expectedValue:amount,status:txt(v[13])||txt(v[27])||'Open',stage:next===14?'Give Rates':next===20?'Send Offer':next===24?'Get Order':next===28?'Order Follow-up':'Open',nextFollowUp:next!=null?txt(v[next]):'',lastFollowUp:last,lastRemarks:chooseRemarks(v[31],v[27],v[23],v[19],v[17]),followUpBy:txt(v[8]),followUpCount:[v[15],v[21],v[25],v[29]].filter(txt).length,offerNumber:offer.number,offerDate:offer.date||txt(v[21]),offerAmount:amount,offerStatus:offer.status,offerCopy:copy,pendingDays:ageDays(v[0]),overdue:next!=null&&isOverdue(v[next]),sourceValues:v,offerValues:offer.values,sourceRow:r.row});
 });
 (data['Nbd Enquiry']||[]).forEach(r=>{const v=r.values||[],id=txt(v[1]);if(!id)return;
  if(lc(v[35])==='no'||[v[31],v[35],v[36],v[40],v[44]].some(isTerminal)||r.follow?.closed)return;
  const offer=offerInfo(offers.get(normId(id)),v[22]),next=txt(r.follow?.next)||txt(v[32]),last=txt(r.follow?.last)||txt(v[33]);
  out.push({source:'NBD',id,enquiryDate:txt(v[0]),firm:txt(v[3]),party:txt(v[8]),person:txt(v[7]),contact:txt(v[15]),mobile:txt(v[16]),email:txt(v[17])||txt(v[30]),location:txt(v[6]),department:txt(v[9]),priority:txt(v[4]),enquiryType:txt(v[5])||'NBD',product:txt(v[21]),quantity:txt(v[22])||txt(v[10]),uom:txt(v[23]),expectedDate:txt(v[12]),expectedValue:offer.amount||num(v[24])||num(v[26])||num(v[28]),status:txt(r.follow?.status)||txt(v[35])||txt(v[31])||'Pending',stage:txt(v[36])||'Follow Up With Customer',nextFollowUp:next,lastFollowUp:last,lastRemarks:chooseRemarks(r.follow?.remarks,r.follow?.say,v[29],v[27],v[25]),followUpBy:txt(v[7]),followUpCount:(Number(r.follow?.calls)||Boolean(v[33]))?(Number(r.follow?.calls)||1):0,offerNumber:offer.number||txt(v[20]),offerDate:offer.date,offerAmount:offer.amount||num(v[24])||num(v[26])||num(v[28]),offerStatus:offer.status,offerCopy:offer.copy||txt(v[14]),pendingDays:ageDays(v[0]),overdue:isOverdue(next),sourceValues:v,offerValues:offer.values,sourceRow:r.row});
 });
 const dedup=new Map();out.forEach(x=>{const k=x.source+'|'+normId(x.id),old=dedup.get(k);if(!old||(parseDate(x.enquiryDate)?.getTime()||x.sourceRow)>(parseDate(old.enquiryDate)?.getTime()||old.sourceRow))dedup.set(k,x)});
 return [...dedup.values()].sort((a,b)=>(b.overdue-a.overdue)||(Number(b.pendingDays)-Number(a.pendingDays))||a.party.localeCompare(b.party));
}

const MAIN_COLUMNS=[
 ['Enquiry Type','source'],['Enquiry Number','id'],['Enquiry Date','enquiryDate'],['Firm Name','firm'],['Customer / Party Name','party'],['Sales Person','person'],['Contact Person','contact'],['Mobile Number','mobile'],['Email ID','email'],['Location','location'],['Department','department'],['Priority','priority'],['Type of Enquiry','enquiryType'],['Product(s)','product'],['Quantity','quantity'],['UOM','uom'],['Expected / Required Date','expectedDate'],['Expected Enquiry Value','expectedValue'],['Enquiry Status','status'],['Current Stage','stage'],['Next Follow-up Date','nextFollowUp'],['Last Follow-up Date','lastFollowUp'],['Last Follow-up Remarks','lastRemarks'],['Follow-up Done By','followUpBy'],['Total Follow-up Count','followUpCount'],['Offer Number','offerNumber'],['Offer Date','offerDate'],['Offer Amount','offerAmount'],['Offer Status','offerStatus'],['Offer Copy','offerCopy'],['Pending Since (Days)','pendingDays'],['Overdue Follow-up','overdue']
];
const SOURCE_COLUMNS=[...schema.Crr.headers.map((h,i)=>['CRR - '+h,r=>r.source==='CRR'?r.sourceValues[i]:'']),...schema['Nbd Enquiry'].headers.map((h,i)=>['NBD - '+h,r=>r.source==='NBD'?r.sourceValues[i]:'']),...schema['Offer Fms'].headers.map((h,i)=>['Offer FMS - '+h,r=>r.offerValues[i]||''])];

async function downloadExcel(rows,filterText){
 const columns=[['S. No.',(_,i)=>i+1],...MAIN_COLUMNS.map(([h,k])=>[h,typeof k==='function'?k:r=>r[k]]),...SOURCE_COLUMNS];
 const empty=()=>Array(columns.length).fill(null),sheet=[];
 const title=empty();title[0]={value:'PENDING ENQUIRIES REPORT',columnSpan:columns.length,fontWeight:'bold',fontSize:16,textColor:'#FFFFFF',backgroundColor:'#14532D',align:'center',alignVertical:'center',height:28};sheet.push(title);
 const meta=empty();meta[0]={value:`Generated: ${new Date().toLocaleString('en-IN')}  |  Records: ${rows.length}${filterText?'  |  Filters: '+filterText:''}`,columnSpan:columns.length,fontStyle:'italic',textColor:'#365A48'};sheet.push(meta,empty());
 sheet.push(columns.map(([h])=>({value:h,fontWeight:'bold',textColor:'#FFFFFF',backgroundColor:'#23845B',align:'center',alignVertical:'center',wrap:true,height:34,bottomBorderColor:'#14532D',bottomBorderStyle:'thin'})));
 rows.forEach((r,ri)=>sheet.push(columns.map(([header,get])=>{let value=get(r,ri);const cell={value:value==null?'':value,alignVertical:'top',backgroundColor:ri%2?'#F6FBF8':undefined};
  if(header==='Offer Copy'){if(/^https?:\/\//i.test(txt(value)))return {...cell,value:`=HYPERLINK("${txt(value).replace(/"/g,'""')}","View Offer Copy")`,type:'Formula',textColor:'#0563C1',textDecoration:{underline:true}};return {...cell,value:'Not Available'}}
  if(header==='Overdue Follow-up')cell.value=value?'Yes':'No';
  if(header==='Next Follow-up Date'&&r.overdue){cell.backgroundColor='#FFC7CE';cell.textColor='#9C0006';cell.fontWeight='bold'}
  if(header==='Expected Enquiry Value'||header==='Offer Amount'){cell.type=Number;cell.value=Number(value)||0;cell.format='₹#,##0.00'}
  if(header==='Mobile Number'||header==='Enquiry Number'){
   cell.type=String;
   cell.value=txt(value);
   cell.format='@';
  }
  return cell;
 })));
 sheet.push(empty());const summary=empty();summary[0]={value:'Total Pending Enquiries',fontWeight:'bold',backgroundColor:'#D9EAD3'};summary[1]={value:rows.length,type:Number,fontWeight:'bold',backgroundColor:'#D9EAD3'};summary[3]={value:'Total Expected Value',fontWeight:'bold',backgroundColor:'#D9EAD3'};summary[4]={value:rows.reduce((t,r)=>t+(Number(r.expectedValue)||0),0),type:Number,format:'₹#,##0.00',fontWeight:'bold',backgroundColor:'#D9EAD3'};sheet.push(summary);
 const excelColumn=n=>{let out='';for(;n;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out};
 const filterRef=`A4:${excelColumn(columns.length)}${Math.max(4,rows.length+4)}`;
 const autoFilterFeature={files:{transform:{'xl/worksheets/sheet{id}.xml':{transform:xml=>xml.replace('</sheetData>',`</sheetData><autoFilter ref="${filterRef}"/>`)}}}};
 const widths=columns.map(([h])=>({width:Math.min(42,Math.max(/Remarks|Product|Customer|Party|Copy|Upload|Attachment|Proposal/i.test(h)?24:/Date|Timestamp|Planned|Actual/i.test(h)?14:11,h.length+2))}));
 const now=new Date(),filename=`Pending_Enquiries_${String(now.getDate()).padStart(2,'0')}-${String(now.getMonth()+1).padStart(2,'0')}-${now.getFullYear()}_${String(now.getHours()).padStart(2,'0')}-${String(now.getMinutes()).padStart(2,'0')}.xlsx`;
 await writeExcelFile(sheet,{sheet:'Pending Enquiries',columns:widths,stickyRowsCount:4,stickyColumnsCount:3,showGridLines:false,orientation:'landscape'},{fontFamily:'Calibri',fontSize:11,features:[autoFilterFeature]}).toFile(filename);
}

export function PendingEnquiriesReport(){
 const [data,setData]=useState({}),[loading,setLoading]=useState(true),[exporting,setExporting]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [filters,setFilters]=useState({from:'',to:'',source:'',person:'',party:'',priority:'',overdue:'',offer:''});
 async function load(){setLoading(true);setError('');setNotice('');const res=await Promise.allSettled(SOURCES.map(sheet=>call('originalList',{sheet},{fresh:true})));const next={},bad=[];res.forEach((x,i)=>{if(x.status==='fulfilled')next[SOURCES[i]]=x.value?.rows||[];else bad.push(SOURCES[i])});setData(next);if(bad.length)setError('Could not load: '+bad.join(', ')+'. Report may be incomplete because of access or server error.');setLoading(false)}
 useEffect(()=>{load()},[]);
 const records=useMemo(()=>makeRecords(data),[data]);
 const options=useMemo(()=>({person:[...new Set(records.map(x=>x.person).filter(Boolean))].sort(),party:[...new Set(records.map(x=>x.party).filter(Boolean))].sort(),priority:[...new Set(records.map(x=>x.priority).filter(Boolean))].sort()}),[records]);
 const filtered=useMemo(()=>records.filter(r=>(!filters.from||dateKey(r.enquiryDate)>=filters.from)&&(!filters.to||dateKey(r.enquiryDate)<=filters.to)&&(!filters.source||r.source===filters.source)&&(!filters.person||r.person===filters.person)&&(!filters.party||r.party===filters.party)&&(!filters.priority||r.priority===filters.priority)&&(!filters.overdue||(filters.overdue==='yes')===r.overdue)&&(!filters.offer||(filters.offer==='yes')===Boolean(r.offerCopy))),[records,filters]);
 const total=filtered.reduce((t,r)=>t+(Number(r.expectedValue)||0),0),set=(key,value)=>setFilters(f=>({...f,[key]:value})),active=Object.values(filters).filter(Boolean).length;
 async function exportNow(){if(!filtered.length){setNotice('No pending enquiries found for the selected filters.');return}setExporting(true);setNotice('');try{const labels=Object.entries(filters).filter(([,v])=>v).map(([k,v])=>`${k}: ${v}`).join(', ');await downloadExcel(filtered,labels);setNotice(`Excel report downloaded successfully (${filtered.length} enquiries).`)}catch(e){setError('Excel export failed: '+(e.message||e))}finally{setExporting(false)}}
 return <section className="per dash dash2">
  <div className="pagehead"><div><h1>Pending Enquiries</h1><span className="d-sub">CRR + NBD · latest follow-up · latest offer · complete Excel data</span></div><div className="headact"><button onClick={load} disabled={loading}><Icon name="refresh" size={14}/>{loading?'Loading…':'Refresh'}</button><button className="primary" onClick={exportNow} disabled={loading||exporting||!filtered.length}><Icon name="doc" size={14}/>{exporting?'Preparing Excel…':'Export to Excel'}</button></div></div>
  {error&&<div className="error" role="alert">{error}</div>}{notice&&<div className={notice.startsWith('No ')?'info':'success'} role="status">{notice}</div>}
  <div className="d-kpis per-kpis"><article className="k-a"><span>Total Pending</span><strong>{filtered.length}</strong><small>{active?`${active} filter(s) applied`:'All accessible enquiries'}</small></article><article className="k-r"><span>Overdue Follow-ups</span><strong>{filtered.filter(x=>x.overdue).length}</strong><small>Next date has passed</small></article><article className="k-b"><span>Offer Copy Available</span><strong>{filtered.filter(x=>x.offerCopy).length}</strong><small>Clickable in Excel</small></article><article className="k-g"><span>Expected Value</span><strong>₹ {Math.round(total).toLocaleString('en-IN')}</strong><small>Available proposal / offer values</small></article></div>
  <div className="toolbar per-filters"><label>From<input type="date" value={filters.from} onChange={e=>set('from',e.target.value)}/></label><label>To<input type="date" value={filters.to} onChange={e=>set('to',e.target.value)}/></label><select value={filters.source} onChange={e=>set('source',e.target.value)}><option value="">All enquiry types</option><option>CRR</option><option>NBD</option></select><select value={filters.person} onChange={e=>set('person',e.target.value)}><option value="">All sales persons</option>{options.person.map(x=><option key={x}>{x}</option>)}</select><select className="partysel" value={filters.party} onChange={e=>set('party',e.target.value)}><option value="">All customers</option>{options.party.map(x=><option key={x}>{x}</option>)}</select><select value={filters.priority} onChange={e=>set('priority',e.target.value)}><option value="">All priorities</option>{options.priority.map(x=><option key={x}>{x}</option>)}</select><select value={filters.overdue} onChange={e=>set('overdue',e.target.value)}><option value="">All follow-ups</option><option value="yes">Overdue only</option><option value="no">Not overdue</option></select><select value={filters.offer} onChange={e=>set('offer',e.target.value)}><option value="">Offer copy: All</option><option value="yes">Available</option><option value="no">Not available</option></select>{active>0&&<button className="clearf" onClick={()=>setFilters({from:'',to:'',source:'',person:'',party:'',priority:'',overdue:'',offer:''})}>Clear filters</button>}<span className="fcount">{filtered.length} of {records.length}</span></div>
  {loading?<p className="empty">Loading pending enquiries…</p>:!filtered.length?<p className="empty">No pending enquiries found for the selected filters.</p>:<div className="table per-table"><table><thead><tr><th>S. No.</th><th>Type</th><th>Enquiry No.</th><th>Date</th><th>Customer</th><th>Sales Person</th><th>Product</th><th>Next Follow-up</th><th>Last Follow-up Remarks</th><th>Offer</th><th>Pending</th></tr></thead><tbody>{filtered.map((r,i)=><tr key={r.source+'-'+r.id}><td>{i+1}</td><td><span className={'pill '+(r.source==='NBD'?'b':'n')}>{r.source}</span></td><td><b>{r.id}</b></td><td>{fmtDate(r.enquiryDate)}</td><td>{r.party}</td><td>{r.person}</td><td className="per-wrap">{r.product}</td><td className={r.overdue?'per-overdue':''}>{fmtDate(r.nextFollowUp)||'—'}</td><td className="per-wrap per-remarks">{r.lastRemarks||'—'}</td><td>{r.offerCopy?<a href={r.offerCopy} target="_blank" rel="noreferrer">{r.offerNumber||'View copy'}</a>:r.offerNumber||'Not Available'}</td><td>{r.pendingDays===''?'—':r.pendingDays+' days'}</td></tr>)}</tbody></table></div>}
  <p className="per-note">Excel export includes every CRR and NBD source column in addition to the summary columns shown here. Access is restricted to the firms and sales-person records allowed for the logged-in user.</p>
 </section>;
}
