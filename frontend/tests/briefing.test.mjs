import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {transformSync} from 'esbuild';

test('only Admin sees the preview and its button invokes only the dry-run API',async()=>{
 const source=readFileSync(new URL('../src/components/DailyPlan.jsx',import.meta.url),'utf8');
 const module={},calls=[],buttons=[];
 const React={createElement:(tag,props,...children)=>{
  if(typeof tag==='function')return tag.name;
  if(tag==='button')buttons.push(props);
  return children.flat().join('');
 }};
 const mock={React,useEffect:()=>{},useState:x=>[x,()=>{}],isDemoMode:()=>false,
  call:async(name,args)=>{calls.push([name,Object.keys(args)]);return {results:[]}}};
 runInNewContext(transformSync(source,{loader:'jsx',format:'cjs'}).code,{module,require:()=>mock});
 const {DailyPlan,BriefingPreview}=module.exports;
 assert.doesNotMatch(DailyPlan({isAdmin:false,filters:{}}),/BriefingPreview/);
 assert.match(DailyPlan({isAdmin:true,filters:{}}),/BriefingPreview/);
 assert.match(BriefingPreview(),/Dry run only/);
 assert.equal(calls.length,0);
 await buttons.at(-1).onClick();
 assert.deepEqual(calls,[['briefingPreview',[]]]);
});
