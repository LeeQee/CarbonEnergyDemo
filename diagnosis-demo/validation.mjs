import {cases, makeHistory, makeReplay} from './data.mjs';
import {analyze, inspect, median, rules, retest, names} from './engine.mjs';
import {advance} from './workflow.mjs';

export function validate() {
  const history = makeHistory(), reports = [];
  function check(title,expected,test) {
    let actual;
    try { actual=test(); } catch (error) { actual=error.message; }
    reports.push({title,expected,actual,pass:Object.is(expected,actual)});
  }
  const fixtures = [
    ['chiller','设备能效劣化',1], ['weather','外部条件变化',0], ['strategy','运行策略不当',1],
    ['manual','用能行为',1], ['severe','设备能效劣化',1], ['meter','计量链路异常',1],
    ['permit','已批准用能',0], ['missing','可比数据不足',1], ['unknown','原因待核实',1], ['spike','正常',0]
  ];
  for (const [id,want,count] of fixtures) {
    check(cases.find(c=>c.id===id).title,want+' / '+count+' 个事件',()=>{
      const {points,events} = analyze(history,makeReplay(id));
      return names[points.at(-1).code]+' / '+events.length+' 个事件';
    });
  }
  const rows = makeReplay('chiller'), row = rows[5];
  check('偶数个历史值取中间两数平均',140,()=>median([145,135,138,142]));
  check('坏表、检修、不同对象和未来数据不污染基准',true,()=>{
    const before = inspect(history,row).ref;
    const bad = [{quality:'故障'},{maintenance:true},{asset:'其他'},{stamp:'2027-01-01T10:15'}]
      .map(fields=>({...before.samples[0],kw:9900,...fields}));
    const after = inspect([...history,...bad],row).ref;
    return after.adjusted === before.adjusted && after.pool.length === before.pool.length;
  });
  check('仅四条可比历史时拒绝归因','missing',()=>inspect(inspect(history,row).ref.samples.slice(0,4),row).code);
  check('过零基准拒绝计算百分比','missing',()=>inspect(history.map(h=>({...h,kw:0})),row).code);
  check('第三个连续越限时段打开事件',5,()=>analyze(history,rows).events[0].opened);
  check('缺一个15分钟时段打断计数',0,()=>analyze(history,[rows[3],rows[4],rows[6]]).events.length);
  check('计量报警打断能耗判定',0,()=>analyze(history,[rows[3],{...rows[4],quality:'故障'},rows[5]]).events.length);
  check('相对偏差高但绝对差不足',0,()=>analyze(history,rows,{...rules,minKw:999}).events.length);
  check('正常连续三段才恢复',8,()=>{
    const later = makeReplay('chiller','restored').slice(6,9).map((r,i)=>({...r,stamp:rows[i+6].stamp}));
    return analyze(history,[...rows.slice(0,6),...later]).events[0].recovered;
  });
  check('去掉操作日志后原因降级','unknown',()=>{
    const m=makeReplay('manual')[6];
    return inspect(history,{...m,source:null}).code;
  });
  check('测点质量优先于自动策略证据','meter',()=>inspect(history,{...makeReplay('strategy')[6],quality:'故障'}).code);
  check('缺少有效复测数据不能关闭',false,()=>retest(history,makeReplay('missing','unchanged')).passed);
  check('复测样本不连续不能关闭',false,()=>{
    const test = makeReplay('chiller','restored');
    return retest(history,[test[1],test[3],test[4]]).passed;
  });
  check('越过核查直接关闭被拒绝','请先完成上一步',()=>advance(null,'verify',{}));
  check('失败退回、再次处置、复测关闭并保留五条日志','待处置 / 已关闭 / 5',()=>{
    let r=advance(null,'review',{note:'已比对冷量表',finding:'设备能效劣化'});
    r=advance(r,'treat',{note:'第一次现场处理'});
    r=advance(r,'verify',{history,rows:makeReplay('chiller','unchanged'),note:'复测'});
    const first=r.status;
    r=advance(r,'treat',{note:'第二次现场处理'});
    r=advance(r,'verify',{history,rows:makeReplay('chiller','restored',2),note:'复测'});
    return [first,r.status,r.log.length].join(' / ');
  });
  check('再次复测使用后续日期的新测点',true,()=>{
    const original=makeReplay('chiller','unchanged',1), followup=makeReplay('chiller','restored',2);
    return original.at(-1).stamp < followup[0].stamp && retest(history,followup).passed;
  });
  return reports;
}
