import {histories,fleet,liveRows,followup,types,lines} from './data.mjs';
import {train,predict,benchmark,releasable,publish,retest} from './model.mjs';
import {advance} from './workflow.mjs';
export function validate(){
  const checks=[];
  function check(title,test){
    try{const [pass,detail]=test();checks.push({title,pass:Boolean(pass),detail:String(detail)});}
    catch(e){checks.push({title,pass:false,detail:e.message});}
  }
  function rejects(fn){try{fn();return [false,'未拦截'];}catch(e){return [true,e.message];}}
  const first=histories(),second=histories('train',2),test=histories('test');
  const one=train(first),two=train(second,'H2'),report=benchmark(two,test);
  check('三线四类台账无重复',()=>[new Set(fleet.map(d=>d.id)).size===12,'12 台独立设备']);
  check('训练与回测设备及时间隔离',()=>[second.every(u=>test.every(t=>u.asset.id!==t.asset.id&&u.rows.at(-1).date<t.rows[0].date)),'72 台训练，60 台留出']);
  check('在役未到终点样本保留健康数据',()=>[one.models.drive.units===12&&one.models.drive.ends===9&&one.models.drive.healthy===300,'12 台，9 条有终点，300 条健康日样本']);
  for(const type of Object.keys(types)){
    const asset=fleet.find(d=>d.type===type);
    for(const [scene,risk] of [['wear','预警'],['load','正常'],['spike','待核查'],['missing','待核查']]){
      check(types[type].name+' · '+{wear:'持续劣化',load:'高负载',spike:'单点尖峰',missing:'缺测'}[scene],()=>{
        const p=predict(two,liveRows(asset,scene));
        return [p.risk===risk&&(scene==='wear'?p.rul>0&&p.rul<=30:p.rul===null),p.risk+' / '+(p.rul??'暂不估计')];
      });
    }
  }
  const asset=fleet[0],rows=liveRows(asset,'wear'),base=predict(one,rows);
  check('工况相同时基线可从系数复算',()=>{
    const b=one.models[asset.type].channels[0].beta,r=rows.at(-1);
    return [Math.abs(base.evidence.refs[0]-(b[0]+b[1]*r.load+b[2]*r.ambient))<1e-8,'点表与公式一致'];
  });
  check('给推理程序短历史时不估寿命',()=>[predict(one,rows.slice(-5)).rul===null,'需 21 天有效趋势']);
  check('缺日打断趋势',()=>[predict(one,rows.filter(r=>r.day!==349)).rul===null,'窗口含日期缺口']);
  check('前缀计算不读未来日',()=>{
    const r=predict(one,rows.slice(0,320)),again=predict(one,liveRows(asset,'wear',320));
    return [r.score===again.score && r.rul===again.rul,'第 320 天结果一致'];
  });
  check('工况混淆的训练集拒绝拟合',()=>rejects(()=>train(first.map(u=>({...u,rows:u.rows.map(r=>({...r,load:50}))})))));
  check('缺终点训练集不可标定',()=>rejects(()=>train(first.map(u=>({...u,endpointDay:null})))));
  check('零终点设备不计入寿命误差',()=>[report.known===144&&report.windows===156,'12 个未到终点的窗口只参与 30 天事件评价']);
  check('回测公开误差与覆盖',()=>[releasable(report),report.paired+'/'+report.known+' 可估，平均误差 '+report.mae.toFixed(2)+' 天']);
  check('未达标模型禁止发布',()=>rejects(()=>publish({},lines[0],two,{...report,mae:20})));
  check('发布只更新指定线路',()=>{
    const s=publish({[lines[1]]:one},lines[0],two,report);
    return [s[lines[0]].version==='H2'&&s[lines[1]].version==='H1','模拟一线 H2，模拟二线 H1'];
  });
  check('工单禁止越级与空依据',()=>rejects(()=>advance(null,'repeat','测试',{})));
  check('核查需要说明',()=>rejects(()=>advance(null,'inspect','',{})));
  check('复测缺数不可通过',()=>{
    const r=followup(asset,365,1,true);r[1].b=null;return [!retest(one,r).pass,'保留待处置'];
  });
  check('复测失败、再次处置、关闭归档',()=>{
    let rec=advance(null,'inspect','核对趋势');rec=advance(rec,'service','第一次检查');
    const ctx={asset,bundle:one,lastDay:365};
    rec=advance(rec,'repeat','问题仍在',{...ctx,rows:followup(asset,365,1,false)});
    if(rec.state!=='待处置')return [false,'未退回'];
    rec=advance(rec,'service','第二次检查');
    const stale=rejects(()=>advance(rec,'repeat','重复旧数据',{...ctx,rows:followup(asset,365,1,true)}))[0];
    rec=advance(rec,'repeat','复测恢复',{...ctx,rows:followup(asset,365,2,true)});
    return [stale&&rec.state==='已关闭'&&rec.log.length===5,'5 条日志，2 组独立复测'];
  });
  return checks;
}
