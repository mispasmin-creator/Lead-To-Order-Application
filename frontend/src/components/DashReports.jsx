
// ---------------------------------------------------------------------------
// Dashboard helpers: date-range + sales-person filters.
// ---------------------------------------------------------------------------
const DAY=86400000;
const dayStart=t=>{const d=new Date(t);d.setHours(0,0,0,0);return d.getTime()};

// Column helpers (1-based, found by header name so they keep working if sheets grow)
const findCol=(cfg,re)=>{const i=cfg.headers.findIndex(h=>re.test(h||''));return i<0?null:i+1};
export const personCol=cfg=>findCol(cfg,/sales? person|sale person/i);

// ---- date range on each record's Timestamp column
export const RANGES=[['all','All time'],['today','Today'],['week','This week'],['month','This month'],['30','Last 30 days'],['year','This year']];
export function rangeStart(key){const now=new Date(),t0=dayStart(now);
 if(key==='today')return t0;
 if(key==='week'){const dow=(now.getDay()+6)%7;return t0-dow*DAY}           // week starts Monday
 if(key==='month')return new Date(now.getFullYear(),now.getMonth(),1).getTime();
 if(key==='30')return t0-29*DAY;
 if(key==='year')return new Date(now.getFullYear(),0,1).getTime();
 return null;}
export function inRange(cfg,r,start){if(start===null||!cfg.timestamp)return true;const t=Date.parse(r.values[cfg.timestamp-1]);return !isNaN(t)&&t>=start}
