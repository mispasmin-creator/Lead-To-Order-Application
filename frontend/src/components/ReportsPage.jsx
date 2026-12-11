import {React,useState} from '../runtime.js';
import {WeeklyReport} from './WeeklyReport.jsx';
import {PendingEnquiriesReport} from './PendingEnquiriesReport.jsx';

export function ReportsPage({user}){
 const [tab,setTab]=useState('pending');
 return <div className="reports-page"><nav className="report-tabs" aria-label="Reports"><button className={tab==='pending'?'active':''} onClick={()=>setTab('pending')}>Pending Enquiries</button><button className={tab==='weekly'?'active':''} onClick={()=>setTab('weekly')}>Weekly Sales Report</button></nav>{tab==='pending'?<PendingEnquiriesReport/>:<WeeklyReport user={user}/>}</div>;
}
