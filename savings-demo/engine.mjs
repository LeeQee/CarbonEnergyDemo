import {features,fit,sum,valid} from './model.mjs';
import {dateAt,days} from './data.mjs';
export const version='MV-1.0';
export function reconcile(project,records,backup){
  const byDate=new Map(backup.map(r=>[r.date,r]));
  let replaced=0;
  const after=records.map(r=>{
    if(valid(r) && r.meter===project.meter)return r;
    const alternative=byDate.get(r.date);
    if(!valid(alternative) || alternative.meter!==project.meter)return r;
    replaced++;
    return {...alternative};
  });
  return {after,replaced};
}
export function assess(project,before,after) {
  const fail=issue=>({project,eligible:false,issue,rows:[],months:[]});
  if(before.length!==days || after.length!==days) return fail('年度日期缺失或重复，请补齐两个完整比较期');
  for(let i=0;i<days;i++){
    if(before[i]?.date!==dateAt(2024,i) || after[i]?.date!==dateAt(2025,i)) return fail('同期日期未对齐或含重复日');
    for(const r of [before[i],after[i]]){
      if(r.meter!==project.meter)return fail(r.date+' 计量边界变化，需拆分回路并重新核对');
      if(!valid(r))return fail(r.date+' 日读数或质量无效，请补齐有效原始记录');
    }
  }
  let model;
  try{model=fit(before);}catch(e){return fail(e.message);}
  if(model.wape>0.05)return fail('基准期留出误差超过演示门槛 5%，请复核模型');
  const training=before.slice(0,model.trainDays).map(features);
  const bounds=[0,1,2].map(k=>{
    const values=training.map(x=>x[k]),lo=Math.min(...values),hi=Math.max(...values);
    return [lo-(hi-lo)/2,hi+(hi-lo)/2];
  });
  const outside=after.find(r=>features(r).some((v,k)=>v<bounds[k][0] || v>bounds[k][1]));
  if(outside)return fail(outside.date+' 工况明显超出训练范围，请重新论证基线');
  const rows=after.map((r,i)=>{
    const a=before[i], xa=features(a), xb=features(r);
    const effects=xa.map((value,k)=>model.beta[k+1]*(value-xb[k]));
    const adjusted=a.kwh-sum(effects);
    return {date:r.date,referenceDate:a.date,reference:a.kwh,actual:r.kwh,adjusted,
      weather:effects[0],passenger:effects[1],ops:effects[2],gross:a.kwh-r.kwh,net:adjusted-r.kwh};
  });
  if(rows.some(r=>r.adjusted<=0))return fail('校正基线非正，请复核工况与模型');
  const months=[...new Set(rows.map(r=>r.date.slice(0,7)))].map(month=>({
    month,...totals(rows.filter(r=>r.date.startsWith(month)))
  }));
  const total=totals(rows), floor=2*model.mae*rows.length;
  const conclusion=Math.abs(total.net)<=floor?'成效未能分辨':total.net<0?'用能增加':'有节能成效';
  return {project,model,rows,months,total,eligible:true,conclusion,floor,
    rate:total.net/total.adjusted, attainment:project.target>0?total.net/project.target:null};
}
const fields=['reference','actual','adjusted','weather','passenger','ops','gross','net'];
export function totals(rows){return Object.fromEntries(fields.map(k=>[k,sum(rows.map(r=>r[k]))]));}
export function portfolio(reports){
  if(new Set(reports.map(r=>r.project.meter)).size!==reports.length)throw Error('计量边界重复，不可相加');
  const ok=reports.filter(r=>r.eligible);
  if(!ok.length)return {count:0,total:null,rate:null,attainment:null};
  const total=totals(ok.map(r=>r.total)),target=sum(ok.map(r=>r.project.target));
  return {count:ok.length,total,rate:total.net/total.adjusted,attainment:target>0?total.net/target:null};
}
