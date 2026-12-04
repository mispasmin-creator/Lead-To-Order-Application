// Offer Mail Collector - paste this in a NEW Apps Script project (script.google.com) while logged in to a sales-coordinator mail ID.
// Do it once in EACH of the two mail IDs. It reads only the Sent mail of that account and sends date, recipient, subject and
// attachment names to the Sales Growth app. The mail text and the attached files are never sent.
//
// Setup: 1) In the main Sales Growth script run setupOfferMail once; it prints the KEY.
//        2) Paste the web app /exec URL and the KEY below. 3) Select install > Run, and allow the permissions.
const API_URL='';   // https://script.google.com/macros/s/..../exec
const KEY='';       // secret key printed by setupOfferMail
const SEARCH='in:sent subject:(offer OR quotation) has:attachment';
const SUBJECT=/offer|quotation/i;
const OWN_DOMAIN='pasmin.com'; // a mail only to our own people is not an offer to a party
const FIRST_DAYS=90;           // how far back the first run goes

/** Run once: collects now and then every hour. */
function install(){ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='collectOfferMails').forEach(t=>ScriptApp.deleteTrigger(t));
 ScriptApp.newTrigger('collectOfferMails').timeBased().everyHours(1).create();return collectOfferMails();}

function collectOfferMails(){
 if(!API_URL||!KEY)throw Error('Fill API_URL and KEY at the top of the script');
 const me=Session.getEffectiveUser().getEmail().toLowerCase(),pr=PropertiesService.getUserProperties(),started=Date.now();
 const since=Number(pr.getProperty('SINCE'))||started-FIRST_DAYS*86400000;
 let start=Number(pr.getProperty('START'))||0,total=0,added=0,batch=[];
 const send=()=>{if(!batch.length)return;added+=post_({key:KEY,mailbox:me,mails:batch}).added;batch=[];};
 const query=SEARCH+' after:'+Math.floor(since/1000);
 while(true){
  const threads=GmailApp.search(query,start,50);
  threads.forEach(th=>th.getMessages().forEach(m=>{
   if(m.isDraft()||m.getDate().getTime()<since||m.getFrom().toLowerCase().indexOf(me)<0||!SUBJECT.test(m.getSubject()))return;
   const files=m.getAttachments({includeInlineImages:false,includeAttachments:true}).map(a=>a.getName());if(!files.length)return;
   const to=m.getTo(),all=(to+','+m.getCc()).toLowerCase().match(/[a-z0-9._%+-]+@[a-z0-9.-]+/g)||[];
   if(!all.some(a=>a.split('@')[1]!==OWN_DOMAIN))return;
   batch.push({id:m.getId(),at:m.getDate().getTime(),to:to,subject:m.getSubject(),files:files.join(', ')});total++;
   if(batch.length>=100)send();
  }));
  send();
  if(threads.length<50)break;
  start+=50;
  if(Date.now()-started>270000){pr.setProperties({SINCE:String(since),START:String(start)});console.log('Time limit: continues in the next run');return;}
 }
 // next run looks again at the last 2 days, so nothing is missed (the app skips mails it already has)
 pr.setProperties({SINCE:String(started-2*86400000),START:'0'});
 if(!total)post_({key:KEY,mailbox:me,mails:[]}); // tells the app that the check ran
 const msg=me+': offer mails found '+total+', newly added '+added;console.log(msg);return msg;}

function post_(payload){
 const r=UrlFetchApp.fetch(API_URL,{method:'post',contentType:'text/plain;charset=utf-8',payload:JSON.stringify({action:'offerMailPush',payload:payload}),muteHttpExceptions:true});
 let body;try{body=JSON.parse(r.getContentText());}catch(e){throw Error('The app did not answer correctly (HTTP '+r.getResponseCode()+'). Check API_URL and that web app access is "Anyone".');}
 if(!body.ok)throw Error(body.error||'The app rejected the data');return body.data;}
