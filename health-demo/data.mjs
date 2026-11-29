export const types = {
  transformer:{name:'变压器',code:'TR',signals:['绕组温度 °C','振动速度 mm/s'],advice:'核对温度、振动测点和冷却系统巡检记录。',setup:[[13,.32,.92,30],[.25,.009,.002,2.2]]},
  drive:{name:'变频器',code:'VF',signals:['散热器温度 °C','母线纹波 %'],advice:'核对散热器温度、母线纹波和近期维护记录。',setup:[[11,.26,.91,26],[.5,.012,.004,3.5]]},
  protector:{name:'马保',code:'MP',signals:['端子温度 °C','自检响应 ms'],advice:'核对保护器端子测温和最近一次自检报告。',setup:[[5,.12,.96,22],[18,.016,.045,18]]},
  starter:{name:'软启',code:'SS',signals:['旁路接点温度 °C','启动时长 s'],advice:'核对旁路接点测温、启动工况和历史启动记录。',setup:[[6,.19,.94,24],[2.2,.035,.012,5]]}
};
export const lines=['模拟一线','模拟二线','模拟三线'];
export const scenarios={fleet:'台账实况',wear:'持续劣化',load:'高负载稳定',spike:'单日异常',missing:'关键测点缺失'};
const profiles=['wear','slow','stable','slow','stable','wear','slow','stable','slow','stable','wear','stable'];
export const fleet=lines.flatMap((line,l)=>Object.entries(types).map(([type,meta],t)=>({
  id:'L'+(l+1)+'-'+meta.code,line,type,seed:800+l*10+t,profile:profiles[l*4+t]
})));
const DAY=86400000;
export const dateFor=(start,day)=>new Date(Date.parse(start+'T00:00:00Z')+(day-1)*DAY).toISOString().slice(0,10);
function random(seed){
  let state=seed>>>0;
  return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
}
function readings(asset,day,damage,start,hot=false){
  const rnd=random(asset.seed*1847+day*3701);
  const ambient=23+6*Math.sin(day/47)+4*(rnd()-.5);
  const load=hot?86+rnd()*4:39+rnd()*52;
  const signals=types[asset.type].setup.map(([base,loadCoef,weatherCoef,span])=>
    Number((base+loadCoef*load+weatherCoef*ambient+span*(damage+(rnd()-.5)*.033)).toFixed(3)));
  return {asset:asset.id,type:asset.type,line:asset.line,day,date:dateFor(start,day),
    load:+load.toFixed(3),ambient:+ambient.toFixed(3),a:signals[0],b:signals[1],quality:'有效'};
}
// Training labels are maintenance records. Inference receives only observations.
export function histories(split='train',edition=1){
  const records=[];
  for(const [t,type] of Object.keys(types).entries())for(let l=0;l<3;l++){
    const count=split==='test'?5:edition===2?6:4;
    for(let u=0;u<count;u++){
      const seed=(split==='test'?4000:1000)+l*101+t*23+u;
      const asset={type,line:lines[l],seed,id:[split,l,type,u].join('-')};
      const end=100+(seed%51),onset=29+seed%12,censored=u===0;
      const length=censored?end-36:end;
      const start=split==='test'?'2025-05-01':'2024-06-01';
      const rows=Array.from({length},(_,i)=>{
        const damage=Math.max(0,(i+1-onset)/(end-onset))**(1+(seed%5)*.035);
        return readings(asset,i+1,damage,start);
      });
      records.push({asset,rows,healthyThrough:25,endpointDay:censored?null:end});
    }
  }
  return records;
}
export function liveRows(asset,scenario='fleet',day=365){
  const profile=scenario==='fleet'?asset.profile:scenario;
  return Array.from({length:day},(_,i)=>{
    const d=i+1;
    const damage=profile==='wear'?Math.max(0,(d-252)/129):profile==='slow'?Math.max(0,(d-285)/178):.015;
    const row=readings(asset,d,damage,'2025-11-01',profile==='load'&&d>=340);
    if(profile==='spike'&&d===365)row.a+=types[asset.type].setup[0][3]*.85;
    if(profile==='missing'&&d>=363){row.b=null;row.quality='缺测';}
    return row;
  });
}
export function followup(asset,lastDay,attempt,recovered){
  return Array.from({length:3},(_,i)=>readings(asset,lastDay+(attempt-1)*3+i+1,recovered?.04:.94,'2025-11-01'));
}
