import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {generate,projects,scenarios} from './data.mjs';
import {assess} from './engine.mjs';

const [projectId='cooling',scenario='standard',output]=process.argv.slice(2);
const project=projects.find(p=>p.id===projectId);
if(!project || !Object.hasOwn(scenarios,scenario)){
  console.error('node demo.mjs ['+projects.map(p=>p.id).join('|')+'] ['+Object.keys(scenarios).join('|')+'] [输出目录]');
  process.exitCode=2;
}else{
  const {before,after}=generate(project,scenario),report=assess(project,before,after);
  console.log(project.name,scenarios[scenario]);
  if(report.eligible)console.log(JSON.stringify({基线系数:report.model.beta,留出WAPE:report.model.wape,
    全年归因:report.total,净节能率:report.rate,目标达成率:report.attainment,结论:report.conclusion},null,2));
  else console.log('暂缓核算',report.issue);
  if(output){
    mkdirSync(output,{recursive:true});
    const tag=projectId+'-'+scenario;
    writeFileSync(join(output,tag+'-inputs.json'),JSON.stringify({before,after},null,2));
    writeFileSync(join(output,tag+'-result.json'),JSON.stringify(report,null,2));
  }
}
