export const rules = { percent: 20, minKw: 20, windows: 3, recoverPercent: 10, samples: 5 };
export const names = {
  normal:'正常', watch:'持续时间不足', equipment:'设备能效劣化', weather:'外部条件变化',
  strategy:'运行策略不当', manual:'用能行为', meter:'计量链路异常', permit:'已批准用能',
  missing:'可比数据不足', unknown:'原因待核实', paused:'检修期间'
};
export const actions = {
  equipment:'设备班核实冷量表、电表和换热情况，记录现场发现后复测单位制冷量的耗电。',
  weather:'核对气象和客流记录，保留工况解释。', strategy:'自控班核对群控版本、批准的台数与实际反馈，记录核查结果。',
  manual:'值班员核对手动操作记录和夜间作业单，登记实际使用原因。',
  meter:'计量人员核对倍率、通信和校验记录，恢复可信读数后重新比较。',
  unknown:'补充控制指令来源及作业审批记录，再由值班员核实原因。',
  missing:'补齐有效冷量测点或积累同工况历史，重新计算基准。',
  normal:'继续观察。', watch:'等待连续三个有效时段。', permit:'留存施工审批记录。', paused:'等待恢复正常运行。'
};
export function median(numbers) {
  if (!numbers.length) return null;
  const sorted = [...numbers].sort((a,b) => a-b);
  const mid = Math.floor(sorted.length/2);
  return (sorted[mid] + sorted[Math.floor((sorted.length-1)/2)]) / 2;
}
const validPower = x => x.quality === '正常' && Number.isFinite(x.kw) && x.kw >= 0;
const delta = (value,base) => Number.isFinite(value) && base > 0 ? 100 * (value-base)/base : null;
export function baseline(history, row) {
  const pool = history.filter(h => h.stamp < row.stamp && h.stamp.slice(0,10) < row.stamp.slice(0,10)
    && h.asset === row.asset && h.mode === row.mode && h.time === row.time && h.dayType === row.dayType
    && !h.maintenance && validPower(h));
  const samples = pool.filter(h => {
    if (row.asset === 'L-01') return true;
    return [h.temp,row.temp,h.passengers,row.passengers,h.cooling,row.cooling].every(Number.isFinite)
      && Math.abs(h.temp-row.temp) <= 2 && Math.abs(h.passengers-row.passengers) <= 200
      && Math.abs(h.cooling-row.cooling) <= 50;
  });
  const center = values => values.length >= rules.samples ? median(values.map(h => h.kw)) : null;
  return {pool, samples, same:center(pool), adjusted:center(samples)};
}
export function inspect(history,row,config=rules) {
  const ref = baseline(history,row);
  const adjusted = delta(row.kw,ref.adjusted), longitudinal = delta(row.kw,ref.same);
  const out = {row,ref,adjusted,longitudinal,cop:null,refCop:null};
  const result = (code,kind,evidence) => ({...out,code,kind,evidence});
  if (!validPower(row)) return result('meter','quality','功率读数或质量标记无效（'+row.quality+'），请核查表计和采集记录。');
  if (row.maintenance) return result('paused','skip','检修窗口已排除。');
  if (ref.adjusted === null || ref.adjusted <= 0) return result('missing','data',
    '有效同工况样本 '+ref.samples.length+' 条，需要至少 '+rules.samples+' 条及正基准。请检查工况测点。');
  const plant = row.asset === 'C-01';
  if (plant && row.kw > 0) {
    out.cop = row.cooling / row.kw;
    out.refCop = median(ref.samples.filter(h=>h.kw>0).map(h=>h.cooling/h.kw));
  }
  const high = adjusted >= config.percent && row.kw-ref.adjusted >= config.minKw;
  if (!high) {
    const changed = plant && (row.temp-median(ref.pool.map(h=>h.temp)) > 2
      || row.passengers-median(ref.pool.map(h=>h.passengers)) > 200);
    if (changed && longitudinal >= config.percent && Math.abs(adjusted) < config.recoverPercent)
      return result('weather','explained','温度或客流超出同期典型范围，匹配当前冷量、温度和客流后，偏差已回到恢复范围。');
    return result('normal','normal','当前读数未同时达到相对和绝对偏差门槛。');
  }
  if (row.permit === true && row.source === '手动') return result('permit','explained','手动延时记录与本时段有效施工许可匹配。');
  if (row.source === '自动' && row.commanded > row.planned && row.running === row.commanded)
    return result('strategy','energy', '自动指令要求 '+row.commanded+' 台，批准计划 '+row.planned+' 台，运行反馈 '+row.running+' 台。');
  if (row.source === '手动' && row.commanded > row.planned && row.running === row.commanded && row.permit === false)
    return result('manual','energy','存在手动延时指令与运行反馈，审批台账未匹配到本时段作业。');
  if (plant && row.source === '自动' && row.running === row.planned && row.commanded === row.planned
      && out.refCop > 0 && out.cop < out.refCop * 0.85)
    return result('equipment','energy','同冷量下制冷效率 COP 从历史 '+out.refCop.toFixed(2)+' 降至 '+out.cop.toFixed(2)+'，指令与计划一致。具体部件需现场核查。');
  return result('unknown','energy','功率超出工况基准，但现有操作、审批或效率证据不足以归因。');
}
export const actionable = kind => ['energy','quality','data'].includes(kind);
const interval = 15*60000;
const epoch = stamp => Date.parse(stamp+'+08:00');
export function analyze(history, rows, config=rules) {
  const points = rows.map(r => inspect(history,r,config));
  const events = [];
  let pending = 0, recovering = 0, active = null;
  points.forEach((p,i) => {
    const prev = points[i-1];
    const contiguous = prev && epoch(p.row.stamp)-epoch(prev.row.stamp) === interval && prev.row.asset === p.row.asset;
    pending = actionable(p.kind) ? (contiguous && prev.kind===p.kind ? pending+1 : 1) : 0;
    if (active && active.kind === p.kind) {
      active.last = i;
      active.code = p.code;
    } else if (pending >= config.windows) {
      if (active) active.superseded = i;
      active = {id:p.row.asset+'/'+points[i-pending+1].row.stamp+'/'+p.kind, kind:p.kind,
        code:p.code, first:i-pending+1, opened:i,last:i};
      events.push(active);
    }
    const ok = !actionable(p.kind) && p.kind !== 'skip' && Math.abs(p.adjusted) < config.recoverPercent;
    recovering = ok ? (contiguous ? recovering+1 : 1) : 0;
    if (active && recovering >= config.windows) {
      active.recovered = i;
      active = null;
    }
  });
  return {points,events};
}
export function retest(history,rows,config=rules) {
  const points = rows.slice(-config.windows).map(row=>inspect(history,row,config));
  const passed = points.length === config.windows && points.every((p,i) =>
    p.kind === 'normal' && Number.isFinite(p.adjusted) && Math.abs(p.adjusted)<config.recoverPercent
    && (!i || (points[i-1].row.asset===p.row.asset && epoch(p.row.stamp)-epoch(points[i-1].row.stamp)===interval)));
  return {passed,points};
}
