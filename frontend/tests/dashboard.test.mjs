import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
import {runInNewContext} from 'node:vm';
import {fileURLToPath} from 'node:url';

// Bundle the real dashboard and API in memory. Only run the parent component.
function bundle(demo=false){
 return buildSync({
  absWorkingDir:fileURLToPath(new URL('..',import.meta.url)),
  entryPoints:['src/components/Dashboard.jsx'],bundle:true,write:false,format:'cjs',
  define:{'import.meta.env':JSON.stringify({DEV:true,VITE_DEMO_MODE:String(demo)})}
 }).outputFiles[0].text;
}
const source=bundle();
function dashboard(reply,only=['Lead'],code=source){
 const state=[];
 let index,refresh;
 const React={
  useEffect(){},useMemo:fn=>fn(),
  useState(initial){
   const i=index++;
   if(!(i in state))state[i]=typeof initial==='function'?initial():initial;
   return [state[i],value=>state[i]=value];
  },
  createElement(tag,props,...children){
   if(tag==='button'&&props?.disabled!==undefined)refresh=props.onClick;
   return children.flat().filter(x=>x!==false&&x!=null).join(' ');
  }
 };
 const module={};
 runInNewContext(code,{module,window:{React},localStorage:{getItem:()=>null},
  fetch:async (_,opts)=>({ok:true,json:()=>reply(JSON.parse(opts.body).payload.sheet)})});
 function render(){index=0;return module.exports.Dashboard({only}).replace(/\s+/g,' ')}
 render();
 return {render,load:()=>refresh()};
}
const success=(rows=[])=>({ok:true,data:{rows}});
const one=success([{values:['','LD-1']}]);
function offline(){throw Error('Offline')}

test('loading hides counts until a fresh response verifies connectivity',async()=>{
 const d=dashboard(()=>one);
 assert.match(d.render(),/Checking connection/);
 assert.doesNotMatch(d.render(),/Total records|Connected/);
 await d.load();
 assert.match(d.render(),/Connected.*Total records 1/);
});
test('confirmed empty list shows zero',async()=>{
 const d=dashboard(()=>success());
 await d.load();
 assert.match(d.render(),/Connected.*Total records 0/);
});
test('a firm denial evicts previously verified records instead of displaying an offline copy',async()=>{
 let permitted=true;
 const d=dashboard(()=>permitted?one:{ok:false,firmBlocked:true,error:'Firm ownership unverified'},['Customer Visit']);
 await d.load();
 assert.match(d.render(),/Total records 1/);
 permitted=false;
 await d.load();
 assert.match(d.render(),/Unavailable modules: Customer Visit/);
 assert.doesNotMatch(d.render(),/Last successful sync|Total records/);
});
test('failed, misconfigured and malformed responses never become empty lists',async()=>{
 for(const reply of [offline,()=>({ok:false,error:'Configure GAS_API_URL'}),()=>({ok:true,data:{}}),()=>success([null])]){
  const d=dashboard(reply);
  await d.load();
  assert.match(d.render(),/Connection Failed/);
  assert.doesNotMatch(d.render(),/Total records|All caught up|Demo mode/);
 }
});
test('immediate retry bypasses cache and preserves timestamped rows on failure',async()=>{
 let calls=0;
 const d=dashboard(()=>++calls===1?one:offline());
 await d.load();
 await d.load();
 assert.match(d.render(),/Connection Failed.*Last successful sync: Lead \(\d.*Total records 1/);
});
test('partial failure identifies missing module and limits totals',async()=>{
 const d=dashboard(n=>n==='Lead'?one:offline(),['Lead','Crr']);
 await d.load();
 assert.match(d.render(),/Partial connection.*Unavailable modules: Crr.*Total records 1/);
 assert.doesNotMatch(d.render(),/All caught up|Sales pipeline/);
});
test('explicit demo is labeled and never reports verified counts',()=>{
 const d=dashboard(offline,['Lead'],bundle(true));
 assert.match(d.render(),/Demo mode/);
 assert.doesNotMatch(d.render(),/Connected|Total records/);
});
