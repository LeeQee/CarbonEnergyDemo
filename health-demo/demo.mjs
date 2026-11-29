import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {types,fleet,histories,liveRows,scenarios} from './data.mjs';
import {train,benchmark,predict,releasable} from './model.mjs';

const [type='transformer',scenario='wear',output]=process.argv.slice(2);
if(!Object.hasOwn(types,type)||!Object.hasOwn(scenarios,scenario)){
  console.error('node demo.mjs ['+Object.keys(types).join('|')+'] ['+Object.keys(scenarios).join('|')+'] [输出目录]');
  process.exitCode=2;
}else{
  const training=histories('train',2),model=train(training,'H2');
  const report=benchmark(model,histories('test'));
  const asset=fleet.find(d=>d.type===type),rows=liveRows(asset,scenario);
  const prediction=predict(model,rows);
  console.log('中心训练 H2，'+model.unitCount+' 台设备，'+model.lineCount+' 条线路。');
  console.log('回测 '+report.windows+' 个窗口，平均寿命误差 '+report.mae.toFixed(2)+' 天；发布门槛'+(releasable(report)?'通过':'未通过')+'。');
  console.log(asset.id,scenarios[scenario],JSON.stringify(prediction,null,2));
  if(output){
    mkdirSync(output,{recursive:true});
    for(const [file,value] of Object.entries({'history.json':training,'H2.json':model,'backtest.json':report,
      [asset.id+'-'+scenario+'.json']:{asset,scenario,rows,prediction}}))
      writeFileSync(join(output,file),JSON.stringify(value,null,2));
  }
}
