// Two independent submeter boundaries. Each year contains 365 daily intervals.
export const projects = [
  {id:'cooling', name:'冷站群控优化', area:'模拟 A 站 · 冷站进线', meter:'A-CH-01', target:155000},
  {id:'fan', name:'通风机变频改造', area:'模拟 B 站 · 通风动力', meter:'B-FAN-02', target:62000}
];
export const scenarios = {
  standard:'改造后正常运行', quiet:'客流减少，未实施改造', growth:'运营增量掩盖节能',
  rebound:'改造后能耗反弹', missing:'报告期缺表', boundary:'计量边界变更'
};
export const days = 365;
const rand = seed => {
  let state=seed;
  return () => {state=(1664525*state+1013904223)>>>0;return state/4294967296;};
};
const round = n=>Math.round(n*100)/100;
export function dateAt(year,index) {
  return new Date(Date.UTC(year,10,1+index)).toISOString().slice(0,10);
}
export function generate(project, scenario='standard') {
  if (!Object.hasOwn(scenarios,scenario)) throw Error('未知回放情景');
  const cooling=project.id==='cooling', random=rand(cooling?88417:32917);
  const gain=cooling?[2520,148,0.021,3.8]:[1440,34,0.016,2.8];
  const normal=r=>gain[0]+gain[1]*Math.max(0,r.temp-20)+gain[2]*r.passengers+gain[3]*r.trains;
  const before=[],after=[],truth=[];
  for(let i=0;i<days;i++) {
    const weather=23+7*Math.sin(2*Math.PI*(i-170)/365);
    const make=(year,tempShift,passShift,trainShift)=>{
      const d=dateAt(year,i), weekend=[0,6].includes(new Date(d+'T00:00:00Z').getUTCDay());
      return {date:d,meter:project.meter,temp:round(weather+6*(random()-.5)+tempShift),
        passengers:Math.round(44000+(weekend?-8000:0)+18000*(random()-.5)+passShift),
        trains:Math.round(410+(weekend?-24:0)+64*(random()-.5)+trainShift),quality:'有效'};
    };
    const a=make(2024,0,0,0);
    const increases=scenario==='growth',quiet=scenario==='quiet';
    const b=make(2025,increases?1.7:-0.9,increases?11000:quiet?-11200:-3200,increases?42:-12);
    a.kwh=round(normal(a)+45*(random()-.5));
    const rate=increases?.035:quiet?0:scenario==='rebound'?-.045:cooling?.105:.075;
    const savings=normal(b)*rate;
    b.kwh=round(normal(b)-savings+45*(random()-.5));
    if(scenario==='missing' && i%29===0){b.kwh=null;b.quality='缺测';}
    if(scenario==='boundary' && i>=180){
      b.meter=project.meter+'+新增回路';
      b.kwh+=420;
    }
    before.push(a);after.push(b);truth.push(savings);
  }
  // Truth is reserved for synthetic acceptance. Only before and after enter the estimator.
  return {before,after,truth};
}
