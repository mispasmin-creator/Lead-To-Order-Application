import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {transformSync} from 'esbuild';

function compile(name){
 const src=readFileSync(new URL('../src/'+name+'.jsx',import.meta.url),'utf8');
 return transformSync(src,{loader:'jsx',format:'cjs'}).code;
}
function render(state){
 const module={},buttons=[],fields=[];
 const React={createElement:(tag,props,...children)=>{
  if(tag==='button')buttons.push(props);
  if(tag==='select'||tag==='input')fields.push(props['aria-label']);
  return children.flat().filter(x=>x!=null&&x!==false).join('');
 }};
 runInNewContext(compile('components/DailyPlan'),{
  module,require:()=>({React,useEffect:()=>{},useState:x=>[x===0?0:state,()=>{}]})
 });
 return {...module.exports,buttons,fields};
}
test('workflow navigation preserves identity and team read-only flag',()=>{
 for(const viewOnly of [true,false]){
  const {PlanRows,buttons}=render({});
  const row={firm:'RKL',module:'Lead',id:'L1',stageIndex:1,reason:'Overdue by one day'};
  let opened;
  assert.match(PlanRows({rows:[row],viewOnly,onOpen:(...args)=>opened=args}),/Overdue by one day/);
  buttons[0].onClick();
  assert.deepEqual(opened,[row,viewOnly]);
 }
 compile('OriginalSheets');
 compile('components/OriginalStage');
});
test('loading and failure hide metrics, verified personal view exposes five filters and warnings',()=>{
 const props={isAdmin:false,filters:{}};
 for(const state of [{},{error:'Unavailable'}])assert.doesNotMatch(render(state).DailyPlan(props),/Active hot leads/);
 const {DailyPlan,fields}=render({plan:{options:{firms:[],people:[],modules:[]},warnings:['Crr unavailable'],kpis:{today:2},top:[],groups:{},total:0}});
 const html=DailyPlan(props);
 assert.deepEqual(fields,['Due date','Firm','Salesperson','Module','Priority']);
 assert.match(html,/Due today2/);
 assert.match(html,/Crr unavailable/);
 assert.doesNotMatch(html,/Team workload/);
});
