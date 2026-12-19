import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {transformSync} from 'esbuild';

function compile(name){
 const src=readFileSync(new URL('../src/components/'+name+'.jsx',import.meta.url),'utf8');
 return transformSync(src,{loader:'jsx',format:'cjs'}).code;
}
const module={};
const React={createElement:(_,props,...children)=>children.flat().filter(x=>x!=null&&x!==false).join('')};
runInNewContext(compile('LeadPriority'),{module,require:()=>({React})});
const {priorityRows,LeadPriority}=module.exports;
const scored=(score,priority,eligible=true)=>({priority:{score,priority,eligible}});
const rows=[scored(50,'Warm'),{priority:null},scored(100,'Insufficient data',false),scored(93,'Hot'),{}];

test('Lead stage compiles and default view preserves history',()=>{
 assert.match(compile('OriginalStage'),/PriorityFilters/);
 assert.equal(priorityRows(rows,'',''),rows);
 assert.equal(priorityRows(rows,'active','').length,3);
 assert.deepEqual(priorityRows(rows,'Warm',''),[rows[0]]);
 assert.deepEqual(priorityRows(rows,'Insufficient data',''),[rows[2]]);
});
test('sorting excludes inactive rows and keeps provisional leads last',()=>{
 assert.deepEqual(priorityRows(rows,'active','desc'),[rows[3],rows[0],rows[2]]);
 assert.deepEqual(priorityRows(rows,'active','asc'),[rows[0],rows[3],rows[2]]);
 assert.equal(rows[0].priority.score,50);
});
test('priority cell exposes coverage, action and contributing factors',()=>{
 const text=LeadPriority({value:{score:73,eligible:true,priority:'High Priority',coverage:30,
  factors:[{label:'Project size',value:'350',points:70,weight:15}],next:'Schedule a call'}});
 for(const s of ['High Priority','30% coverage','Project size','350','Schedule a call','not an order probability'])assert.ok(text.includes(s));
});
