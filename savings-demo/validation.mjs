import {generate,projects} from './data.mjs';
import {assess,portfolio,reconcile} from './engine.mjs';
import {sum} from './model.mjs';
import {review} from './review.mjs';

export function validate() {
  const checks=[], measured=[];
  const add=(title,pass,detail)=>checks.push({title,pass:Boolean(pass),detail:String(detail)});
  const near=(a,b)=>Math.abs(a-b)<0.00001;
  for(const p of projects){
    for(const scenario of ['standard','quiet','growth','rebound','missing','boundary']){
      const data=generate(p,scenario),r=assess(p,data.before,data.after);
      const tag=p.name+' · ';
      if(['missing','boundary'].includes(scenario)){
        add(tag+(scenario==='missing'?'缺测拦截':'边界变更拦截'),!r.eligible && !r.total,r.issue);
        const backup=generate(p,'standard').after;
        const fixed=reconcile(p,data.after,backup),replay=assess(p,data.before,fixed.after);
        add(tag+'核对原分表补证 · '+scenario,fixed.replaced>0 && replay.eligible && fixed.after.every((r,i)=>r.kwh===backup[i].kwh),
          '替换 '+fixed.replaced+' 条，按原边界重算');
        continue;
      }
      if(!r.eligible){add(tag+scenario,false,r.issue);continue;}
      const truth=sum(data.truth),err=truth ? Math.abs((r.total.net-truth)/truth) : null;
      if(err!==null)add(tag+scenario+' 注入真值误差 ≤10%',err<=0.10,(100*err).toFixed(2)+'%');
      if(scenario==='quiet')add(tag+'无改造对照',r.total.gross>0 && r.conclusion==='成效未能分辨',r.conclusion);
      if(scenario==='growth')add(tag+'增耗仍可节能',r.total.gross<0 && r.total.net>0,'同比差额为负，净归因为正');
      if(scenario==='rebound')add(tag+'保留负节能量',r.conclusion==='用能增加',Math.round(r.total.net)+' kWh');
      if(scenario==='standard'){
        measured.push(r);
        add(tag+'日归因恒等式',r.rows.every(x=>near(x.gross-x.passenger-x.weather-x.ops,x.net)),'365 个日时段');
        add(tag+'月年汇总一致',r.months.length===12 && near(sum(r.months.map(m=>m.net)),r.total.net),'12 个月');
        add(tag+'训练与留出按时间隔离',r.model.trainDays===300 && r.model.testDays===65 && r.model.testEnd<r.rows[0].date,r.model.testEnd);
      }
    }
  }
  const p=projects[0],d=generate(p);
  for(const [title,mutate] of [
    ['日期重复',a=>{a[1].date=a[0].date;}],['工况超范围',a=>{a[10].temp=80;}],
    ['负电量',a=>{a[12].kwh=-1;}],['报告日缺失',a=>a.pop()]
  ]){
    const a=d.after.map(row=>({...row}));mutate(a);
    const r=assess(p,d.before,a);add(title,!r.eligible,r.issue);
  }
  const singular=assess(p,d.before.map(r=>({...r,trains:400})),d.after);
  add('因素共线拦截',!singular.eligible,singular.issue);
  const noisy=assess(p,d.before.map((r,i)=>i<300?r:{...r,kwh:r.kwh*1.5}),d.after);
  add('留出误差超标',!noisy.eligible,noisy.issue);
  const a=measured[0];
  if(measured.length===2){
    const all=portfolio(measured);
    add('项目组合按总量加权',near(all.rate,all.total.net/all.total.adjusted) && near(all.total.net,measured[0].total.net+measured[1].total.net),'两个独立电表');
  }
  function rejects(title,fn){
    try{fn();add(title,false,'未拦截');}catch(e){add(title,true,e.message);}
  }
  if(a){
    rejects('重复电表不可汇总',()=>portfolio([a,a]));
    rejects('空核查意见被拦截',()=>review(a,'standard','核算已复核',' '));
    const snapshot=review(a,'standard','核算已复核','已校验计量边界及归因桥');
    add('复核快照可复算',near(snapshot.totals.net,a.total.net) && snapshot.months.length===12,snapshot.decision);
    const changed=assess(p,d.before,d.after.map(r=>({...r,kwh:r.kwh+20})));
    add('报告期不参与训练',changed.eligible && a.model.beta.every((b,i)=>b===changed.model.beta[i]),'改变实测只改变成效');
  }
  const invalid=assess(p,d.before,[]);
  rejects('阻止资料不足的报告归档',()=>review(invalid,'missing','核算已复核','通过'));
  add('全被拦截时无合计',portfolio([invalid]).total===null,'无可核算项目');
  return checks;
}
