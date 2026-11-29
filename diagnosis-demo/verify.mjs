import {validate} from './validation.mjs';
const report = validate();
for (const r of report) console.log((r.pass ? 'PASS' : 'FAIL')+'  '+r.title+'  '+r.actual);
const passed = report.filter(r=>r.pass).length;
console.log(passed+' / '+report.length+' 项通过');
if (passed !== report.length) process.exitCode=1;
