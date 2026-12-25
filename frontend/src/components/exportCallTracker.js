import writeExcelFile from 'write-excel-file/browser';

const txt=v=>String(v==null?'':v).trim();

// Table columns that are not plain cell values are written as several Excel columns.
function expand(key,label){
 if(key==='fvisit')return [
  ['Field Visit No.',r=>r.visit?.no],['Visit Date',r=>r.visit?.date],['Visit Person',r=>r.visit?.person],['Visit Purpose',r=>r.visit?.purpose]];
 if(key==='calls')return [
  ['No. Of Calls',r=>r.calls?.length||''],['Last Call Date',r=>r.calls?.[0]?.at],['Last Call Status',r=>r.calls?.[0]?.status],['Last Call Remarks',r=>r.calls?.[0]?r.calls[0].say:r.values[22]]];
 return [[label,r=>r.values[key-1]]];
}

export function callTrackerTable(rows,columns,colLabel){
 const cols=[
  ['Priority Score',r=>r.priority?.eligible?r.priority.score:''],
  ['Sales Priority',r=>r.priority?r.priority.priority:r.priority===null?'Inactive':'Unavailable'],
  ['Suggested Next Step',r=>r.priority?.next],
  ...columns.flatMap(k=>expand(k,colLabel(k)))];
 return [cols.map(([h])=>h),...rows.map(r=>cols.map(([,get])=>txt(get(r))))];
}

export async function exportCallTracker(rows,columns,colLabel,tab){
 const [head,...body]=callTrackerTable(rows,columns,colLabel);
 const sheet=[head.map(h=>({value:h,fontWeight:'bold',textColor:'#FFFFFF',backgroundColor:'#23845B',wrap:true,alignVertical:'center'})),
  ...body.map(line=>line.map(value=>({value,type:String,alignVertical:'top'})))];
 const widths=head.map(h=>({width:/Remarks|Company|Next Step|Purpose/i.test(h)?36:Math.max(14,h.length+2)}));
 const d=new Date(),day=`${String(d.getDate()).padStart(2,'0')}-${String(d.getMonth()+1).padStart(2,'0')}-${d.getFullYear()}`;
 await writeExcelFile(sheet,{sheet:'Call Tracker',columns:widths,stickyRowsCount:1}).toFile(`Call_Tracker_${tab}_${day}.xlsx`);
}
