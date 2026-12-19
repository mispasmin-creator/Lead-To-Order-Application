import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {transformSync} from 'esbuild';

const src=readFileSync(new URL('../src/components/FlowCharts.jsx',import.meta.url),'utf8');
const module={};
runInNewContext(transformSync(src,{loader:'jsx',format:'cjs'}).code,{module,require:()=>({})});
const {flowData}=module.exports;
const row=fields=>({values:Object.assign(Array(40).fill(''),{0:'2026-01-02'},fields)});
test('dashboard deduplicates within each firm and module without inferring origins',()=>{
 const lead=row({1:'L1',2:'RKL',20:'Yes'}),crr=row({1:'E',2:'RKL',9:'Yes'});
 const data={Lead:[lead,lead],Crr:[crr,crr,row({1:'E',2:'PURAB'})],
  'Nbd Enquiry':[row({1:'E',3:'RKL',35:'Order Received'})],
  'Offer Fms':[row({2:'RKL',5:'O1'}),row({2:'RKL',5:'O1',27:'sent'})]};
 const f=flowData(n=>data[n]||[]);
 assert.equal(f.lead,1);
 assert.equal(f.converted,1);
 assert.equal(f.crr,2);
 assert.equal(f.crrWon,1);
 assert.equal(f.nbdWon,1);
 assert.equal(f.offers,1);
 assert.equal(f.offersSent,1);
 assert.equal(f.crrDirect,undefined);
});
test('dashboard applies creation date after grouping and excludes contradictory outcomes',()=>{
 const data=[row({1:'E1',2:'A',0:'2025-12-01'}),row({1:'E1',2:'A'}),row({1:'E2',2:'A',9:'Yes',27:'Order Not Received'})];
 const f=flowData(n=>n==='Crr'?data:[],(_,r)=>r.values[0]>='2026-01-01');
 assert.equal(f.excluded,1);
 assert.equal(f.crr,0);
});
