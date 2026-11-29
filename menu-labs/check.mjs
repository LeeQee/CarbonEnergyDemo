import {cases} from './common/rules.mjs'
const [key, mode]=process.argv.slice(2)
if(!/^[a-z-]+$/.test(key||''))throw Error('提供菜单标识')
const model=await import('./modules/'+key+'.mjs')
const checks=cases(model)
for(const c of checks){
  if (!c.passed) console.error(c.name, c.actual, '预期', c.status, c.facts)
  else if (mode !== '--json') console.log('PASS', c.name, c.actual)
}
if(!checks.every(c=>c.passed))process.exitCode=1
const report={question:model.spec.question,checks:checks.length}
if(mode==='--json'){report.spec=model.spec;report.examples=checks}
console.log(JSON.stringify(report))
