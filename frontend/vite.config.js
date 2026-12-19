import {defineConfig,loadEnv} from 'vite';
const ACTIONS=['authStatus','me','login','googleLogin','visitFormGet','visitFormSubmit','setupFirstAdmin','originalHealth','originalList','originalSave','visitEdit','adminEdit','uploadFile','masterData','usersList','userSave','callHistory','aiAsk','waVisit','waFieldVisit','checklistData','masterAdd','o2cWeekly','offerMails','dailyPlan','briefingPreview'];
export default defineConfig(({mode})=>{
 const envDir=process.cwd()+'/src'; // .env / .env.local live in src/
 const env=loadEnv(mode,envDir,'');
 const gasUrl=env.GAS_API_URL || loadEnv(mode,process.cwd()+'/..','GAS_API_URL').GAS_API_URL;
 return {envDir,server:{host:true,port:5173,strictPort:true},plugins:[{name:'gas-proxy',configureServer(server){
  server.middlewares.use('/api',async(req,res)=>{
   res.setHeader('Content-Type','application/json');
   try{
    if(req.method!=='POST')throw Error('POST only');
    if(!gasUrl)throw Error('Configure GAS_API_URL in .env.local');
    let body='';for await(const c of req){body+=c;if(body.length>16000000)throw Error('Request too large');}
    const p=JSON.parse(body);
    if(!ACTIONS.includes(p.action))throw Error('Unknown action');
    const r=await fetch(gasUrl,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({action:p.action,payload:p.payload,token:p.token}),redirect:'follow'});
    const text=await r.text();let result;
    try{result=JSON.parse(text)}catch{throw Error('Apps Script did not return JSON. Check the /exec URL and that access is set to Anyone.')}
    res.end(JSON.stringify(result));
   }catch(e){res.statusCode=400;res.end(JSON.stringify({ok:false,error:e.message}));}
  });
 }}]};
});
