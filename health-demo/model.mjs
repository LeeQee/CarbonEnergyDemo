import {types,lines} from './data.mjs';
export const mean=xs=>xs.reduce((s,v)=>s+v,0)/xs.length;
export function median(xs){const sorted=[...xs].sort((a,b)=>a-b);return (sorted[Math.floor((xs.length-1)/2)]+sorted[Math.floor(xs.length/2)])/2;}
const square=n=>n*n;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export const valid=r=>r?.quality==='有效'&&['load','ambient','a','b'].every(k=>Number.isFinite(r[k]))&&r.load>=0&&r.load<=100;
const expected=(coeff,r)=>coeff[0]+coeff[1]*r.load+coeff[2]*r.ambient;
function regress(rows,signal){
  const x=mean(rows.map(r=>r.load)),y=mean(rows.map(r=>r.ambient)),z=mean(rows.map(r=>r[signal]));
  let xx=0,xy=0,yy=0,xz=0,yz=0;
  for(const row of rows){
    const dx=row.load-x,dy=row.ambient-y,dz=row[signal]-z;
    xx+=square(dx);xy+=dx*dy;yy+=square(dy);xz+=dx*dz;yz+=dy*dz;
  }
  const det=xx*yy-xy*xy;
  if(det<1e-8)throw Error('训练工况缺少独立变化');
  const load=(xz*yy-yz*xy)/det,ambient=(xx*yz-xy*xz)/det;
  return [z-load*x-ambient*y,load,ambient];
}
export function train(records,version='H1'){
  const models={};
  for(const type of Object.keys(types)){
    const units=records.filter(r=>r.asset.type===type);
    const healthy=units.flatMap(u=>u.rows.filter(r=>r.day<=u.healthyThrough&&valid(r)));
    const ends=units.filter(u=>u.endpointDay!==null).map(u=>u.rows.find(r=>r.day===u.endpointDay)).filter(valid);
    if(healthy.length<30||ends.length<3)throw Error('有效健康样本或终点样本不足');
    const channels=['a','b'].map(k=>{
      const beta=regress(healthy,k),span=median(ends.map(r=>r[k]-expected(beta,r)));
      if(span<=0)throw Error('终点与健康基线无法分开');
      return {beta,span};
    });
    models[type]={channels,units:units.length,healthy:healthy.length,ends:ends.length};
  }
  const bundle={version,models,unitCount:records.length,lineCount:new Set(records.map(u=>u.asset.line)).size};
  for(const type of Object.keys(models)){
    const errors=[];
    for(const u of records.filter(r=>r.asset.type===type&&r.endpointDay!==null)){
      for(const remaining of [20,30,40]){
        const p=predict(bundle,u.rows.filter(r=>r.day<=u.endpointDay-remaining));
        if(p.rul!==null)errors.push(p.rul-remaining);
      }
    }
    models[type].biasDays=errors.length?Math.round(median(errors)):0;
  }
  return bundle;
}
function point(model,r){
  if(!valid(r))return {ok:false,reason:'测点缺失或质量码无效'};
  const refs=model.channels.map(c=>expected(c.beta,r));
  const levels=[r.a,r.b].map((v,k)=>(v-refs[k])/model.channels[k].span);
  if(Math.abs(levels[0]-levels[1])>.35)return {ok:false,reason:'两个测点变化不一致，先核查单点异常',refs,levels};
  const damage=mean(levels);
  return {ok:true,refs,levels,damage,score:clamp(100-50*damage,0,100)};
}
function continuous(rows){
  return rows.every((r,i)=>!i || (r.day===rows[i-1].day+1 && r.asset===rows[i-1].asset && r.type===rows[i-1].type));
}
export function predict(bundle,rows){
  const last=rows.at(-1);
  const unknown=reason=>({risk:'待核查',score:null,rul:null,reason,slope:null});
  if(!last||rows.length<3)return unknown('需要至少三个连续日读数');
  const model=bundle.models[last.type];
  if(!model)return unknown('未找到该类型的模型');
  const recent=rows.slice(-3),points=recent.map(r=>point(model,r));
  if(!continuous(recent))return unknown('日期或设备边界不连续');
  if(points.some(p=>!p.ok))return {...unknown(points.find(p=>!p.ok).reason),evidence:points.at(-1)};
  const score=median(points.map(p=>p.score));
  const risk=points.every(p=>p.score<60)?'预警':score<80?'关注':'正常';
  const result={score,risk,rul:null,slope:null,reason:'需要连续 21 天有效趋势',evidence:points.at(-1)};
  const window=rows.slice(-21),trend=window.map(r=>point(model,r));
  if(window.length!==21||!continuous(window)||trend.some(p=>!p.ok))return result;
  const center=mean(trend.map(p=>p.damage));
  const slope=trend.reduce((s,p,i)=>s+(i-10)*(p.damage-center),0)/770;
  const fitted=center+10*slope;
  result.slope=slope;
  if(fitted>=1){result.rul=0;result.reason='趋势已触及模拟失效边界';return result;}
  if(slope<.001||fitted<.12){result.reason='持续劣化证据不足';return result;}
  const days=Math.max(1,Math.ceil((1-fitted)/slope)-(model.biasDays??0));
  if(days>180){result.reason='预计超过 180 天演示预测范围';return result;}
  result.rul=days;result.reason='按最近 21 天的劣化速度外推';return result;
}
export function benchmark(bundle,units){
  const metrics=[];
  for(const unit of units){
    const end=unit.endpointDay;
    // A censored trajectory can only give a known negative with 30 observed subsequent days.
    const cuts=end===null?[unit.rows.length-30]:[end-50,end-(27+unit.asset.seed%8),end-15];
    for(const day of cuts){
      const estimate=predict(bundle,unit.rows.filter(r=>r.day<=day));
      const truth=end===null?null:end-day;
      metrics.push({asset:unit.asset.id,type:unit.asset.type,line:unit.asset.line,day,
        truth,predicted:estimate.rul,positive:truth!==null&&truth<=30,alert:estimate.rul!==null&&estimate.rul<=30});
    }
  }
  const known=metrics.filter(m=>m.truth!==null),paired=known.filter(m=>m.predicted!==null);
  const tp=metrics.filter(m=>m.positive&&m.alert).length,fp=metrics.filter(m=>!m.positive&&m.alert).length;
  const positives=metrics.filter(m=>m.positive).length;
  return {metrics,windows:metrics.length,known:known.length,paired:paired.length,
    mae:paired.length?mean(paired.map(m=>Math.abs(m.predicted-m.truth))):null,
    coverage:known.length?paired.length/known.length:0,tp,fp,fn:positives-tp,
    recall:positives?tp/positives:null,negative:metrics.length-positives};
}
export function releasable(report){
  return report.mae!==null&&report.mae<=10&&report.coverage>=.85&&report.recall>=.85
    &&report.negative>0&&report.fp/report.negative<=.15;
}
export function publish(state,line,bundle,report){
  if(!lines.includes(line)||!releasable(report))throw Error('线路无效或回测未达到发布门槛');
  return {...state,[line]:bundle};
}
export function retest(bundle,rows){
  const result=predict(bundle,rows);
  const pass=rows.length===3&&continuous(rows)&&rows.every(r=>point(bundle.models[r.type],r).score>=80);
  return {pass,result};
}
