import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {transformSync} from 'esbuild';

function compile(name){
 const src=readFileSync(new URL('../src/'+name+'.jsx',import.meta.url),'utf8');
 return transformSync(src,{loader:'jsx',format:'cjs'}).code;
}
const module={},buttons=[];
const React={createElement:(tag,props,...children)=>{
 if(tag==='button')buttons.push(props);
 return children.flat().filter(x=>x!=null&&x!==false).join('');
}};
runInNewContext(compile('components/NextActions'),{
 module,require:()=>({React,useState:x=>[x,()=>{}]})
});
const {NextActions,actionView}=module.exports;
const one={id:'E1',firm:'RKL',module:'Crr',stageIndex:3,stage:'Get Order',priority:'Urgent',salesperson:'Sam',action:'Confirm decision',due:'2026-01-05',reason:'5 days overdue'};
const two={...one,firm:'PURAB',salesperson:'Jo',priority:'Normal',due:null};
const batches=[{module:'Crr',items:[two,one]},{module:'Lead',items:[{...one,id:'LE-1',module:'Lead',due:'2026-01-03'}]}];
test('sorts by priority then earliest verified deadline and combines all four filters',()=>{
 const view=actionView(batches,[],{});
 assert.deepEqual(Array.from(view.matches,x=>x.due),['2026-01-03','2026-01-05',null]);
 const filtered=actionView(batches,[],{firm:'RKL',salesperson:'Sam',module:'Crr',priority:'Urgent'});
 assert.equal(filtered.matches.length,1);
 assert.equal(filtered.matches[0],one);
});
test('failed and excluded modules show warnings, not empty success',()=>{
 const text=NextActions({batches:[{module:'Campaign',items:[],warnings:['Firm mapping unavailable']},{module:'Crr',unavailable:true}],failed:['Lead']});
 assert.match(text,/Lead unavailable/);
 assert.match(text,/Firm mapping unavailable/);
 assert.match(text,/Crr recommendations unavailable/);
 assert.doesNotMatch(text,/No matching open recommendations/);
});
test('navigation passes the module, stage, ID and firm for read-only opening',()=>{
 compile('OriginalSheets');
 compile('components/OriginalStage');
 buttons.length=0;
 let target;
 const text=NextActions({batches:[{items:[one]}],failed:[],goTo:(...args)=>target=args});
 assert.match(text,/Confirm decision/);
 assert.match(text,/5 days overdue/);
 buttons[0].onClick();
 assert.deepEqual(JSON.parse(JSON.stringify(target)),['Crr',3,{id:'E1',firm:'RKL',view:true,action:true}]);
});
