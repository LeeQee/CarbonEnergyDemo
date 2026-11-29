import {validate} from './validation.mjs';
const results=validate();
for(const r of results) console.log((r.pass?'PASS':'FAIL')+'  '+r.title+'  '+r.detail);
console.log(results.filter(r=>r.pass).length+' / '+results.length+' 项通过');
if(results.some(r=>!r.pass))process.exitCode=1;
